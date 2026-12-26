import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { crc32 } from "node:zlib";
import path from "node:path";
import yauzl from "yauzl";
import { images, newName, verify } from "./files.ts";
import { Problem } from "./state.ts";
import { natural } from "../shared.ts";
function wanted(s: string) {
  if (/(^[\\/]|^[a-z]:|(^|[\\/])\.\.([\\/]|$))/i.test(s))
    throw new Problem("Unsafe archive path");
  return (
    images.test(s) &&
    !s.split(/[\\/]/).some((x) => x.startsWith(".") || x === "__MACOSX")
  );
}
async function unzip(file: string, tmp: string) {
  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) =>
    yauzl.open(file, { lazyEntries: true }, (e, z) =>
      e ? reject(e) : resolve(z),
    ),
  );
  const names: string[] = [];
  let bytes = 0;
  try {
    if (zip.entryCount > 5000) throw new Problem("Over 5,000 entries");
    await new Promise<void>((resolve, reject) => {
      zip
        .on("error", reject)
        .on("end", resolve)
        .on("entry", (entry: yauzl.Entry) => {
          try {
            if (!wanted(entry.fileName)) return zip.readEntry();
            if (
              entry.uncompressedSize > 134217728 ||
              (bytes += entry.uncompressedSize) > 2147483648
            )
              throw new Problem("Archive too large");
            const dest = tmp + "/part" + names.length;
            names.push(entry.fileName);
            zip.openReadStream(entry, (error, stream) => {
              if (error) return reject(error);
              let crc = 0;
              stream.on("data", (chunk) => {
                crc = crc32(chunk, crc);
              });
              pipeline(stream, createWriteStream(dest))
                .then(() =>
                  crc === entry.crc32
                    ? zip.readEntry()
                    : reject(new Error("Checksum")),
                )
                .catch(reject);
            });
          } catch (e) {
            reject(e);
          }
        });
      zip.readEntry();
    });
    return names;
  } finally {
    zip.close();
  }
}
export async function extract(book: string, file: Express.Multer.File) {
  const name = newName(path.parse(file.originalname).name);
  if (!/\.(zip|rar|cbz)$/i.test(file.originalname))
    throw new Problem("Choose ZIP, CBZ or RAR");
  const target = path.join(book, name);
  const check = async () => {
    if (
      await fs.lstat(target).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      })
    )
      throw new Problem("Chapter already exists", 409);
  };
  await check();
  const tmp = file.path + "-parts",
    stage = tmp + "/ready";
  await fs.mkdir(stage, { recursive: true });
  let names: string[];
  try {
    if (/\.rar$/i.test(file.originalname)) {
      await promisify(execFile)(
        process.execPath,
        ["server/rar.mjs", file.path, tmp],
        { timeout: 180000 },
      );
      names = JSON.parse(await fs.readFile(tmp + "/index", "utf8"));
    } else names = await unzip(file.path, tmp);
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(
      "Cannot extract this archive. Check for corruption, encryption or size limits.",
    );
  }
  const files = names
    .map((name, i) => ({ name, i }))
    .filter((x) => wanted(x.name))
    .sort((a, b) => natural(a.name, b.name));
  if (!files.length) throw new Problem("No supported images found");
  let n = 0;
  for (const { name, i } of files) {
    const source = tmp + "/part" + i;
    const ext = await verify(source, name);
    await fs.rename(
      source,
      stage + "/" + String(++n).padStart(4, "0") + "." + ext,
    );
  }
  await check();
  await fs.rename(stage, target);
  return name;
}

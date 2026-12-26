import fs from "node:fs/promises";
import path from "node:path";
import { imageSize } from "image-size";
import { natural, type Page } from "../shared.ts";
import { Problem } from "./state.ts";
export const root = path.resolve(process.env.MANGA_LIBRARY || "library");
export const images = /\.(jpe?g|png|webp|gif|bmp)$/i;
export function segment(s: unknown): string {
  if (
    typeof s !== "string" ||
    !s.trim() ||
    s.startsWith(".") ||
    /[\\/\0]/.test(s) ||
    (process.platform === "win32" && /[:. ]$|:/.test(s))
  )
    throw new Problem("Invalid file or folder name");
  return s;
}
export function newName(s: unknown) {
  const name = segment(s).trim();
  if (
    /[<>:"|?*\x00-\x1f]|\.$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ||
    Buffer.byteLength(name) > 245 ||
    name.startsWith(".")
  )
    throw new Problem("Use a shorter folder name without reserved characters.");
  return name;
}
export async function child(base: string, name: unknown, folder = true) {
  const p = path.join(base, segment(name));
  const st = await fs.lstat(p);
  if (!(folder ? st.isDirectory() : st.isFile()))
    throw new Problem("Item unavailable", 404);
  return p;
}
export const entries = async (p: string) =>
  (await fs.readdir(p, { withFileTypes: true })).filter(
    (e) => !e.name.startsWith(".") && e.name !== "__MACOSX",
  );
export async function folders(p: string) {
  return (await entries(p))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(natural);
}
export async function covers(p: string) {
  return (await entries(p))
    .filter(
      (e) => e.isFile() && /^cover\.(jpg|jpeg|webp|png|bmp|gif)$/i.test(e.name),
    )
    .map((e) => e.name)
    .sort(natural);
}
export async function metadata(p: string) {
  const fd = await fs.open(p, "r");
  try {
    const bytes = Buffer.alloc(65536);
    const result = await fd.read(bytes);
    return imageSize(bytes.subarray(0, result.bytesRead));
  } finally {
    await fd.close();
  }
}
export async function verify(p: string, name: string) {
  const ext = path.extname(name).slice(1).toLowerCase().replace("jpeg", "jpg");
  const m = await metadata(p).catch(() => null);
  if (
    !images.test(name) ||
    !m?.width ||
    !m.height ||
    m.type?.replace("jpeg", "jpg") !== ext
  )
    throw new Problem("Invalid or unsupported image: " + name);
  return ext;
}
export async function setCover(p: string, file: Express.Multer.File) {
  const ext = await verify(file.path, file.originalname);
  const previous = await covers(p);
  const target = "cover." + ext;
  await fs.rename(file.path, path.join(p, target));
  // On a case-insensitive volume COVER.JPG may refer to the new file itself.
  const current = await fs.stat(path.join(p, target));
  for (const old of previous) {
    if (old === target) continue;
    const prior = await fs.stat(path.join(p, old));
    if (prior.ino !== current.ino || prior.dev !== current.dev)
      await fs.rename(
        path.join(p, old),
        path.join(p, ".previous-" + Date.now() + "-" + old),
      );
  }
}
export async function pages(dir: string) {
  const names: string[] = [];
  async function walk(base: string, prefix: string) {
    for (const e of await entries(base)) {
      if (e.isDirectory())
        await walk(path.join(base, e.name), prefix + e.name + "/");
      if (e.isFile() && images.test(e.name)) names.push(prefix + e.name);
    }
  }
  await walk(dir, "");
  names.sort(natural);
  const result: Page[] = [];
  for (let i = 0; i < names.length; i += 16)
    result.push(
      ...(await Promise.all(
        names.slice(i, i + 16).map(async (file) => {
          try {
            const { width, height } = await metadata(path.join(dir, file));
            return { file, width, height };
          } catch {
            return { file };
          }
        }),
      )),
    );
  return result;
}

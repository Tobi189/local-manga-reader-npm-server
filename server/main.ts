import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import multer from "multer";
import fs from "node:fs/promises";
import path from "node:path";
import { secure } from "./auth.ts";
import { loadState, Problem } from "./state.ts";
import {
  root,
  folders,
  child,
  covers,
  images,
  pages,
  setCover,
  newName,
} from "./files.ts";
import { extract } from "./archive.ts";
const app = express(),
  share = process.argv.includes("--share");
const data = path.resolve(process.env.KOMA_DATA || "data");
await Promise.all([root, data].map((d) => fs.mkdir(d, { recursive: true })));
const { state, update } = loadState(path.join(data, "state.json"));
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
const urls = secure(app, share);
app.get("/api/prefs", (_, res) => res.json(state));
app.post("/api/prefs", async (r, res) => {
  const { settings = {}, manga, chapter } = r.body || {};
  if (
    !r.body ||
    Object.keys(r.body).some(
      (k) => !["settings", "manga", "chapter"].includes(k),
    )
  )
    throw new Problem("Send a settings patch or a manga and chapter");
  if (manga !== undefined || chapter !== undefined)
    await child(await child(root, manga), chapter);
  update(settings, manga, chapter);
  res.json(state.settings);
});
app.get("/api/manga", async (_, res) => {
  const names = await folders(root);
  const books = [];
  for (let offset = 0; offset < names.length; offset += 24) {
    books.push(
      ...(await Promise.all(
        names.slice(offset, offset + 24).map(async (name) => {
          const base = path.join(root, name),
            last = state.lastChapterByManga[name];
          const cover = (await covers(base).catch(() => []))[0];
          const st =
            cover && (await fs.stat(path.join(base, cover)).catch(() => null));
          const resume =
            last &&
            (await child(base, last).then(
              () => last,
              () => undefined,
            ));
          return {
            name,
            cover: st ? cover + st.mtimeMs : undefined,
            resume,
            at: resume ? state.openedAt[name] : undefined,
          };
        }),
      )),
    );
  }
  res.json(books);
});
app.get("/api/chapters", async (r, res) =>
  res.json(await folders(await child(root, r.query.manga))),
);
app.get("/api/pages", async (r, res) =>
  res.json(
    await pages(await child(await child(root, r.query.manga), r.query.chapter)),
  ),
);
app.get(["/cover", "/img"], async (r, res) => {
  let base = await child(root, r.query.manga);
  let file: string;
  if (r.path === "/cover") {
    file = (await covers(base))[0];
    if (!file) throw new Problem("No cover", 404);
  } else {
    base = await child(base, r.query.chapter);
    const parts = String(r.query.file).split("/");
    file = parts.pop()!;
    if (!images.test(file)) throw new Problem("Unsupported file");
    for (const p of parts) base = await child(base, p);
  }
  const source = await child(base, file, false);
  res.set(
    "Cache-Control",
    process.env.MANGA_PASSWORD ? "no-store" : "private, no-cache",
  );
  res.sendFile(source, { dotfiles: "allow" });
});
// Serialize writes so simultaneous imports cannot replace one another.
let writes: Promise<unknown> = Promise.resolve();
function upload(
  archives: boolean,
  work: (body: any, files: Express.Multer.File[]) => Promise<unknown>,
): RequestHandler {
  return async (r, res) => {
    const tmp = await fs.mkdtemp(path.join(root, ".koma-"));
    try {
      const parser = multer({
        dest: tmp,
        limits: {
          files: archives ? 20 : 1,
          fileSize: (archives ? 512 : 24) * 1048576,
          fields: 4,
          fieldSize: 2048,
        },
      }).array(archives ? "archives" : "cover");
      await new Promise<void>((ok, fail) =>
        parser(r, res, (e) => (e ? fail(e) : ok())),
      );
      const files = (r.files as Express.Multer.File[]) || [];
      for (const f of files) {
        const decoded = Buffer.from(f.originalname, "latin1").toString();
        if (!decoded.includes("�")) f.originalname = decoded;
      }
      const result = writes.then(() => work(r.body, files));
      writes = result.catch(() => {});
      res.json(await result);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  };
}
app.post(
  "/api/manga/create",
  upload(false, async ({ name }, [file]) => {
    name = newName(name);
    const dir = path.join(root, name);
    await fs.mkdir(dir);
    try {
      if (file) await setCover(dir, file);
    } catch (e) {
      await fs.rmdir(dir).catch(() => {});
      throw e;
    }
    return { name };
  }),
);
app.post(
  "/api/cover",
  upload(false, async ({ manga }, [file]) => {
    if (!file) throw new Problem("Choose an image");
    await setCover(await child(root, manga), file);
    return true;
  }),
);
app.post(
  "/api/chapters/upload",
  upload(true, async ({ manga }, files) => {
    const base = await child(root, manga);
    if (!files.length) throw new Problem("Select archives");
    const results = [];
    for (const f of files) {
      try {
        results.push({ name: await extract(base, f) });
      } catch (e) {
        results.push({ name: f.originalname, error: message(e) });
      }
    }
    return results;
  }),
);
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  app.use(
    (
      await createServer({
        server: {
          middlewareMode: true,
          fs: {
            allow: [
              path.resolve("client"),
              path.resolve("node_modules"),
              path.resolve("shared.ts"),
            ],
          },
        },
      })
    ).middlewares,
  );
} else app.use(express.static("dist"));
function message(e: any) {
  if (e instanceof Problem || e instanceof multer.MulterError) return e.message;
  return (
    (
      {
        ENOENT: "Folder or file no longer available.",
        EEXIST: "That name is already in use.",
        EACCES: "Permission denied.",
        ENOSPC: "Disk is full.",
      } as Record<string, string>
    )[e.code] || "Could not process request. Check file permissions and format."
  );
}
const errors: ErrorRequestHandler = (e, r, res, next) => {
  if (res.headersSent) return next(e);
  res
    .status(
      e instanceof Problem
        ? e.status
        : e.code === "ENOENT"
          ? 404
          : e.code === "EEXIST"
            ? 409
            : 400,
    )
    .json({ error: message(e) });
};
app.use(errors);
const port = Number(process.env.PORT || 5173);
app.listen(port, share ? "0.0.0.0" : "127.0.0.1", () => {
  const url = "http://localhost:" + port;
  console.log("Koma ready", url, ...urls);
  if (process.argv.includes("--open") && process.platform === "win32")
    import("node:child_process").then(({ spawn }) =>
      spawn("cmd", ["/c", "start", "", url]),
    );
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { crc32 } from "node:zlib";

// Tiny stored RAR4 fixture. Build the headers here to avoid a platform-specific archiver.
function rar(data: Buffer) {
  function u16(n: number) {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(n);
    return b;
  }
  function u32(n: number) {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
  }
  function header(type: number, flags: number, bytes: Buffer) {
    const block = Buffer.concat([
      Buffer.from([type]),
      u16(flags),
      u16(bytes.length + 7),
      bytes,
    ]);
    return Buffer.concat([u16(crc32(block) & 65535), block]);
  }
  const name = Buffer.from("nested/page.png");
  return Buffer.concat([
    Buffer.from("526172211a0700", "hex"),
    header(115, 0, Buffer.alloc(6)),
    header(
      116,
      32768,
      Buffer.concat([
        u32(data.length),
        u32(data.length),
        Buffer.from([2]),
        u32(crc32(data)),
        u32(0),
        Buffer.from([20, 48]),
        u16(name.length),
        u32(32),
        name,
      ]),
    ),
    data,
    header(123, 0, Buffer.alloc(0)),
  ]);
}
test(
  "Authenticated imports, error isolation, progress, restart and logout",
  { timeout: 30000 },
  async (t) => {
    const dir = await fs.mkdtemp(".http-");
    const socket = createServer().listen(0, "127.0.0.1");
    await once(socket, "listening");
    const port = (socket.address() as { port: number }).port;
    socket.close();
    const base = "http://127.0.0.1:" + port;
    async function start() {
      const server = spawn(
        process.execPath,
        ["--import", "tsx", "server/main.ts", "--share"],
        {
          env: {
            ...process.env,
            PORT: String(port),
            MANGA_PASSWORD: "test-only",
            MANGA_LIBRARY: dir + "/library",
            KOMA_DATA: dir + "/data",
          },
          stdio: ["ignore", "pipe", "inherit"],
        },
      );
      await Promise.race([
        once(server.stdout, "data"),
        once(server, "exit").then(() => {
          throw Error("Startup failed");
        }),
      ]);
      return server;
    }
    let server = await start();
    async function stop() {
      if (server.exitCode === null && server.signalCode === null) {
        server.kill();
        await once(server, "exit");
      }
    }
    t.after(async () => {
      await stop();
      await fs.rm(dir, { recursive: true, force: true });
    });
    let cookie = "";
    const request = (route: string, data?: object) =>
      fetch(base + route, {
        redirect: "manual",
        method: data ? "POST" : "GET",
        headers: {
          cookie,
          ...(data instanceof FormData
            ? {}
            : { "content-type": "application/json" }),
        },
        body: data instanceof FormData ? data : JSON.stringify(data),
      });
    async function login() {
      const res = await request("/login", { password: "test-only" });
      assert.match(res.headers.get("set-cookie")!, /HttpOnly/i);
      cookie = res.headers.get("set-cookie")!.split(";")[0];
    }
    for (const route of ["/img", "/cover", "/api/manga"])
      assert.equal((await request(route)).status, 401);
    assert.equal((await request("/login", { password: "bad" })).status, 401);
    await login();
    assert.equal(
      (await (await request("/api/server-info")).json()).share,
      true,
    );
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    for (const name of ["A", "B"]) {
      const body = new FormData();
      body.set("name", name);
      body.set("cover", new Blob([png]), "cover.png");
      assert.equal((await request("/api/manga/create", body)).status, 200);
      assert.equal((await request("/api/manga/create", body)).status, 409);
      const upload = new FormData();
      upload.set("manga", name);
      upload.append("archives", new Blob(["bad"]), "broken.zip");
      upload.append(
        "archives",
        new Blob([new Uint8Array(rar(png))]),
        "Chapter 10.rar",
      );
      const results = await (
        await request("/api/chapters/upload", upload)
      ).json();
      assert.ok(results[0].error);
      assert.deepEqual(results[1], { name: "Chapter 10" });
      assert.ok(
        (await (await request("/api/chapters/upload", upload)).json())[1].error,
      );
      assert.equal(
        (await request("/api/prefs", { manga: name, chapter: "Chapter 10" }))
          .status,
        200,
      );
    }
    assert.equal(
      (await request("/img?manga=A&chapter=Chapter+10&file=0001.png")).status,
      200,
    );
    assert.equal(
      (await request("/img?manga=A&chapter=Chapter+10&file=..%2Fcover.png"))
        .status,
      400,
    );
    assert.equal(
      (await request("/api/prefs", { settings: { verticalPageGap: 20 } }))
        .status,
      400,
    );
    await Promise.all(
      [
        { mode: "horizontal" },
        { verticalPageGap: 3 },
        { downloadFormat: "jpg" },
      ].map((settings) => request("/api/prefs", { settings })),
    );
    await stop();
    server = await start();
    assert.equal((await request("/api/prefs")).status, 401);
    await login();
    const prefs = await (await request("/api/prefs")).json();
    assert.deepEqual(prefs.lastChapterByManga, {
      A: "Chapter 10",
      B: "Chapter 10",
    });
    assert.equal(prefs.lastOpened.manga, "B");
    assert.equal(prefs.settings.mode, "horizontal");
    assert.equal(prefs.settings.downloadFormat, "jpg");
    assert.equal(prefs.settings.verticalPageGap, 3);
    await request("/logout");
    assert.equal((await request("/cover?manga=A")).status, 401);
  },
);

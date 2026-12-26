import type { Express, Request } from "express";
import { networkInterfaces } from "node:os";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { isIPv4 } from "node:net";
const local = (ip: string) =>
  isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export function secure(app: Express, share: boolean) {
  let addresses: string[] = [];
  try {
    addresses = Object.values(networkInterfaces()).flatMap(
      (a) => a?.map((x) => x.address).filter(local) ?? [],
    );
  } catch {}
  const password = process.env.MANGA_PASSWORD;
  const sessions = new Map<string, number>(),
    attempts = new Map<string, number[]>();
  const token = (r: Request) =>
    r.headers.cookie?.match(/(?:^|; *)koma=([a-f0-9]+)/)?.[1] || "";
  const digest = (s: string) => createHash("sha256").update(s).digest();
  app.use((r, res, next) => {
    const ip = r.socket.remoteAddress || "";
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    if (
      (ip !== "127.0.0.1" && !(share && local(ip))) ||
      !(
        ["localhost", "127.0.0.1"].includes(r.hostname) ||
        (share && local(r.hostname))
      )
    )
      return res.sendStatus(403);
    if (
      r.headers["sec-fetch-site"] === "cross-site" ||
      (r.method === "POST" &&
        r.headers.origin &&
        r.headers.origin !== "http://" + r.headers.host)
    )
      return res.sendStatus(403);
    next();
  });
  app.get("/login", (_, res) => res.redirect("/"));
  app.post("/login", (r, res) => {
    const key = r.ip || "",
      now = Date.now();
    const failures = (attempts.get(key) || []).filter((t) => now - t < 60000);
    if (failures.length >= 10)
      return res.status(429).json({ error: "Try again in one minute." });
    if (
      password &&
      !timingSafeEqual(digest(password), digest(String(r.body?.password)))
    ) {
      attempts.set(key, [...failures, now]);
      return res.status(401).json({ error: "Incorrect password." });
    }
    attempts.delete(key);
    for (const [key, end] of sessions) if (end < now) sessions.delete(key);
    const id = randomBytes(32).toString("hex"),
      life = 7 * 86400000;
    sessions.set(id, now + life);
    res
      .cookie("koma", id, { httpOnly: true, sameSite: "strict", maxAge: life })
      .json(true);
  });
  app.get("/logout", (r, res) => {
    sessions.delete(token(r));
    res.clearCookie("koma").redirect("/");
  });
  app.use(["/api", "/img", "/cover"], (r, res, next) => {
    if (password && (sessions.get(token(r)) || 0) < Date.now())
      return res.status(401).json({ error: "Please sign in again." });
    next();
  });
  const urls = share
    ? addresses.map((ip) => "http://" + ip + ":" + (process.env.PORT || 5173))
    : [];
  app.get("/api/server-info", (_, res) =>
    res.json({ urls, share, protected: !!password }),
  );
  return urls;
}

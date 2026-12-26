import { existsSync, statSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
function newest(name) {
  if (!statSync(name).isDirectory()) return statSync(name).mtimeMs;
  return Math.max(
    ...readdirSync(name).map((file) => newest(name + "/" + file)),
  );
}
if (
  !existsSync("dist/index.html") ||
  [
    "client",
    "shared.ts",
    "vite.config.ts",
    "package.json",
    "package-lock.json",
  ].some((name) => existsSync(name) && newest(name) > newest("dist/index.html"))
) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "run", "build"],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exit(1);
}
await import("tsx/esm/api").then(({ register }) => register());
await import("./server/main.ts");

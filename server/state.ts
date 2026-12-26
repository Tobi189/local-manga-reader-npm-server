import fs from "node:fs";
import { defaults, type Settings } from "../shared.ts";
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const checks: { [K in keyof Settings]: (v: any) => boolean } = {
  mode: (v) => ["vertical", "horizontal"].includes(v),
  librarySort: (v) => ["name", "recent"].includes(v),
  verticalPageGap: (v) => Number.isInteger(v) && v >= 0 && v <= 10,
  jpgQuality: (v) => typeof v === "number" && v >= 0.1 && v <= 1,
  downloadFormat: (v) => ["jpg", "png"].includes(v),
  showDownloadSides: (v) => typeof v === "boolean",
};
function dictionary(value: unknown): Record<string, string> {
  return Object.assign(
    Object.create(null),
    Object.fromEntries(
      Object.entries(value ?? {}).filter(([, v]) => typeof v === "string"),
    ),
  );
}
export function loadState(path: string) {
  let raw: any = {};
  if (fs.existsSync(path)) {
    const source = fs.readFileSync(path, "utf8");
    try {
      raw = JSON.parse(source) ?? {};
    } catch {
      fs.copyFileSync(path, path + ".invalid-" + Date.now());
    }
  }
  const settings = { ...defaults };
  const input = { ...raw.settings, mode: raw.mode ?? raw.settings?.mode };
  for (const key of Object.keys(checks) as (keyof Settings)[])
    if (checks[key](input[key])) Object.assign(settings, { [key]: input[key] });
  const state = {
    ...raw,
    version: 1,
    settings,
    lastChapterByManga: dictionary(raw.lastChapterByManga),
    openedAt: dictionary(raw.openedAt),
    lastOpened: raw.lastOpened ?? null,
  };
  if (
    typeof state.lastOpened?.manga === "string" &&
    typeof state.lastOpened.chapter === "string"
  ) {
    const { manga, chapter, at } = state.lastOpened;
    state.lastChapterByManga[manga] ??= chapter;
    if (typeof at === "string") state.openedAt[manga] ??= at;
  }
  // One synchronous, atomic commit per small patch keeps concurrent clients serialized.
  function update(patch: Partial<Settings>, manga?: string, chapter?: string) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch))
      throw new Problem("Invalid settings");
    for (const [k, v] of Object.entries(patch))
      if (!Object.hasOwn(checks, k) || !checks[k as keyof Settings](v))
        throw new Problem("Invalid setting: " + k);
    const next = {
      ...state,
      settings: { ...state.settings, ...patch },
      mode: patch.mode ?? state.settings.mode,
    };
    if (manga && chapter) {
      const at = new Date(
        Math.max(Date.now(), (Date.parse(state.lastOpened?.at) || 0) + 1),
      ).toISOString();
      next.lastOpened = { manga, chapter, at };
      next.openedAt = Object.assign(dictionary(state.openedAt), {
        [manga]: at,
      });
      next.lastChapterByManga = Object.assign(
        dictionary(state.lastChapterByManga),
        { [manga]: chapter },
      );
    }
    fs.writeFileSync(path + ".tmp", JSON.stringify(next, null, 2));
    fs.renameSync(path + ".tmp", path);
    Object.assign(state, next);
  }
  return { state, update };
}

export const defaults = {
  librarySort: "name" as "name" | "recent",
  mode: "vertical" as "vertical" | "horizontal",
  verticalPageGap: 10,
  downloadFormat: "png" as "png" | "jpg",
  jpgQuality: 0.9,
  showDownloadSides: false,
};
export type Settings = typeof defaults;
export type Book = {
  name: string;
  cover?: string;
  resume?: string;
  at?: string;
};
export type Page = { file: string; width?: number; height?: number };
export type Info = { share: boolean; urls: string[]; protected: boolean };
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});
export function natural(a: string, b: string) {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}
export function pair(count: number, index: number) {
  const left = index * 2 + 1,
    right = index * 2;
  return [left <= count ? left : 0, right <= count ? right : 0] as const;
}
export function turn(count: number, index: number, step: number) {
  const next = index + step;
  return next < 0
    ? { chapter: -1, index: -1 }
    : next > Math.floor(count / 2)
      ? { chapter: 1, index: 0 }
      : { chapter: 0, index: next };
}

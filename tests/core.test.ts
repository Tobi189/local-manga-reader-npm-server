import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { natural, pair, turn } from "../shared.ts";
import { loadState } from "../server/state.ts";
import { segment, newName } from "../server/files.ts";

test("Natural order is shared by chapters and pages", () => {
  assert.deepEqual(["第10話", "第2話", "第1話"].sort(natural), [
    "第1話",
    "第2話",
    "第10話",
  ]);
  assert.deepEqual(
    ["page_100.jpg", "page_002.jpg", "page_011.jpg"].sort(natural),
    ["page_002.jpg", "page_011.jpg", "page_100.jpg"],
  );
});
test("All RTL pages appear exactly once, right before left", () => {
  for (let n = 1; n <= 500; n++) {
    const actual = [];
    for (let i = 0; i <= Math.floor(n / 2); i++) {
      const [left, right] = pair(n, i);
      if (right) actual.push(right);
      if (left) actual.push(left);
    }
    assert.deepEqual(
      actual,
      Array.from({ length: n }, (_, i) => i + 1),
    );
  }
  assert.deepEqual(pair(8, 4), [0, 8]);
  assert.deepEqual(pair(7, 3), [7, 6]);
  assert.deepEqual(pair(1, 0), [1, 0]);
});
test("Only boundary turns request adjacent chapters", () => {
  assert.deepEqual(turn(8, 3, 1), { index: 4, chapter: 0 });
  assert.deepEqual(turn(8, 4, 1), { index: 0, chapter: 1 });
  assert.deepEqual(turn(1, 0, -1), { index: -1, chapter: -1 });
  assert.deepEqual(turn(2, 1, -1), { index: 0, chapter: 0 });
});
test("Unsafe components cannot address parent or absolute paths", () => {
  for (const value of ["..", ".", "a/b", "a\\b", "", null, "a\0b"])
    assert.throws(() => segment(value));
  for (const value of ["NUL", "COM1.txt", "a:stream", "...", "  "])
    assert.throws(() => newName(value));
  assert.equal(newName("巻 4 + #1"), "巻 4 + #1");
});
test("Legacy settings, invalid JSON and unrelated history survive updates", (t) => {
  const dir = fs.mkdtempSync(".state-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const path = dir + "/state.json";
  fs.writeFileSync(path, "{");
  assert.equal(loadState(path).state.settings.mode, "vertical");
  assert.equal(fs.readdirSync(dir).length, 2);
  fs.writeFileSync(
    path,
    JSON.stringify({
      mode: "horizontal",
      settings: { jpgQuality: 5, verticalPageGap: 0 },
      lastChapterByManga: { A: "7" },
    }),
  );
  const { state, update } = loadState(path);
  assert.equal(state.settings.verticalPageGap, 0);
  assert.equal(state.settings.jpgQuality, 0.9);
  assert.equal(state.settings.mode, "horizontal");
  assert.throws(() => update({ verticalPageGap: 11 }));
  assert.throws(() => update({ jpgQuality: 0 }));
  update({}, "__proto__", "4");
  update({ showDownloadSides: true });
  const again = loadState(path).state;
  assert.equal(again.lastChapterByManga.A, "7");
  assert.equal(again.lastChapterByManga.__proto__, "4");
  assert.equal(again.settings.showDownloadSides, true);
});

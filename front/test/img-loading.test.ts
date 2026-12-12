// 명세 (3)-필수1 "이미지 지연 로딩": every <img> in the screens says how it loads. Pictures below the first screen or in
// lists use loading="lazy"; the few that are on the first screen (my avatar in the top bar, side card, cover) say
// loading="eager" on purpose, so a new <img> cannot be added without choosing.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(__dirname, "..", "src");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : f.endsWith(".tsx") ? [p] : [];
  });

describe("이미지 지연 로딩", () => {
  it('every <img> has loading="lazy" or loading="eager"', () => {
    const missing = files(src).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) => (line.match(/<img\b[^>]*>/g) ?? []).filter((tag) => !/\bloading=/.test(tag)).map(() => `${relative(src, file)}:${i + 1}`)),
    );
    expect(missing).toEqual([]);
  });
});

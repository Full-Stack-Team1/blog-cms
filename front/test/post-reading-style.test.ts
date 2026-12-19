// 글 보기 가독성(#580·#583): jsdom은 배치를 계산하지 않으므로 스타일 파일의 규칙을 직접 확인한다.
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const rules = (text: string, part: string) => text.split(/\r?\n/).filter((line) => line.includes(part) && line.includes("{"));

it("본문에는 글을 가리는 줄무늬 배경이 없다", () => {
  const body = rules(css("styles/page-concepts.css"), ".bl-post-body");
  expect(body.length).toBeGreaterThan(0);
  expect(body.filter((line) => line.includes("gradient"))).toEqual([]);
});

it("코드 글꼴은 code 요소에도 지정하고, 한글 글꼴이 기본 고정폭보다 먼저 온다", () => {
  expect(rules(css("styles/blog.css"), ".bl-rich-code code")[0]).toContain("var(--pe-font-mono)");
  const mono = css("ui/tokens.css").match(/--pe-font-mono:([^;]+);/)![1];
  expect(mono.indexOf("Malgun Gothic")).toBeGreaterThan(-1);
  expect(mono.indexOf("Malgun Gothic")).toBeLessThan(mono.indexOf("monospace"));
});

it("화면 글꼴은 전부 Pretendard이고 글꼴 파일을 사이트가 직접 준다 (#586)", () => {
  const tokens = css("ui/tokens.css");
  expect(tokens).toMatch(/--pe-font-ui: Pretendard,/);
  expect(tokens).toMatch(/--pe-font: var\(--pe-font-ui\);/);
  expect(css("styles/letter.css")).toMatch(/--lt-serif: var\(--pe-font-ui\);/);
  expect(css("styles/page-concepts.css")).toMatch(/--cp-hand: var\(--pe-font-ui\);/);
  const faces = [...css("styles/post-editor-fonts.css").matchAll(/font-family: "Pretendard[^"]*"; src: url\("([^"]+)"\)/g)].map((m) => m[1]);
  // 굵기 둘 × (조각 8 + 전체 1) (#611)
  expect(faces.length).toBe(18);
  for (const url of faces) expect(existsSync(new URL(`../public${url}`, import.meta.url))).toBe(true);
});

it("글꼴 조각은 겹치는 범위에서 자주 쓰는 글자가 이기고, 처음 받는 두 조각은 index.html이 미리 받는다 (#611)", () => {
  const lines = css("styles/post-editor-fonts.css").split(/\r?\n/).filter((l) => l.startsWith('@font-face { font-family: "Pretendard";'));
  const has = (line: string, ch: string) => [...line.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].some((m) => { const c = ch.codePointAt(0)!; return c >= parseInt(m[1], 16) && c <= parseInt(m[2] ?? m[1], 16); });
  // The browser takes the last rule that covers the letter.
  const pieceOf = (ch: string, weight: string) => lines.filter((l) => l.includes(`-${weight}.`) && has(l, ch)).at(-1)?.match(/\.([\w-]+)\.woff2/)?.[1];
  for (const weight of ["medium", "bold"]) {
    for (const ch of "가글블로그홈댓글이웃Az09.,▼·“”") expect(pieceOf(ch, weight)).toBe("common");
    expect(pieceOf("팬", weight)).toMatch(/^hangul-[4-7]$/);
    expect(pieceOf("휨", weight)).toBe("hangul-7");
    expect(pieceOf("é", weight)).toBe("symbols");
    expect(readFileSync(new URL("../index.html", import.meta.url), "utf8")).toContain(`rel="preload" href="/fonts/pretendard-${weight}.common.woff2"`);
  }
});

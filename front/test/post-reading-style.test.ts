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
  expect(faces.length).toBe(4);
  for (const url of faces) expect(existsSync(new URL(`../public${url}`, import.meta.url))).toBe(true);
});

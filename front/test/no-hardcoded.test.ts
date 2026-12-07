// Guards the "no hardcoded sizes/colours" rule: values live in tokens.css (and theme.ts for JS).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
// Comments are blanked (line numbers kept) so prose about sizes is not checked.
// globals.css and every stylesheet it imports (editor, post view, blog, 관리, 설정, 로그인, 온보딩).
const css = ["globals.css", "post-editor-fonts.css", "post-editor.css", "post-editor-phone.css", "post-view.css", "blog.css", "blog-manage.css", "blog-settings.css", "login.css", "onboarding.css"].map((f) => readFileSync(join(root, "src/styles", f), "utf8")).join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
  .split("\n");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
// Media/container conditions can't read variables (they repeat token sums, see layout.test.ts).
const declarations = css.map((line, i) => ({ line: i + 1, text: line })).filter((l) => !/^\s*@(media|container)/.test(l.text) && !/^\s*(\/\*|\*)/.test(l.text));

describe("globals.css uses tokens", () => {
  it("no rem/em/px sizes except 1–2px hairlines", () => {
    const bad = declarations.filter((l) => /(?<![\w-])\d*\.?\d+(rem|em)\b/.test(l.text.replace(/--[\w-]+\s*:\s*0rem/g, "")) || /(?<![\w-])([3-9]|\d{2,})px\b/.test(l.text));
    expect(bad.map((l) => `${l.line}: ${l.text.trim()}`)).toEqual([]);
  });
  it("no colour literals", () => {
    expect(declarations.filter((l) => /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(l.text)).map((l) => `${l.line}: ${l.text.trim()}`)).toEqual([]);
  });
  it("no z-index, opacity or timing numbers", () => {
    const bad = declarations.filter((l) => /z-index:\s*-?\d|opacity:\s*0?\.\d|(transition|animation)[\w-]*:[^;]*\b\d*\.?\d+m?s\b/.test(l.text));
    expect(bad.map((l) => `${l.line}: ${l.text.trim()}`)).toEqual([]);
  });
});

describe("components use tokens", () => {
  // theme.ts is where the JS colour values live (like tokens.css for CSS).
  const allowed = ["src/ui/theme.ts"];
  it("no colour or px literals in components", () => {
    const bad = files(join(root, "src"))
      .filter((f) => !allowed.some((a) => f.replace(/\\/g, "/").endsWith(a)))
      .flatMap((f) => readFileSync(f, "utf8").split("\n").map((t, i) => ({ f, i: i + 1, t })))
      .filter(({ t }) => /["'`]#[0-9a-fA-F]{3,8}["'`]|\b\d+px\b/.test(t) && !/^\s*(\/\/|\*)/.test(t));
    expect(bad.map(({ f, i, t }) => `${f}:${i}: ${t.trim()}`)).toEqual([]);
  });
});

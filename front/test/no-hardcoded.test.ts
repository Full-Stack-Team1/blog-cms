// Guards the "no hardcoded sizes/colours" rule: values live in tokens.css (and theme.ts for JS).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
// Comments are blanked (line numbers kept) so prose about sizes is not checked.
// globals.css and every stylesheet it imports (editor, post view, blog, 관리, 설정, 로그인, 온보딩, Tailwind).
const css = ["globals.css", "post-editor-fonts.css", "post-editor.css", "post-editor-phone.css", "post-view.css", "blog.css", "blog-manage.css", "blog-settings.css", "login.css", "onboarding.css", "tailwind.css"].map((f) => readFileSync(join(root, "src/styles", f), "utf8")).join("\n")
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

// Tailwind + shadcn/ui (team rule 1, #128): no arbitrary values with literal sizes or colours in class names
// (w-[123px], bg-[#fff], top-[3rem]). Brackets that only name tokens or keywords are fine: h-[calc(100%-var(--op-hair-1))],
// grid-cols-[auto_1fr], data-[size=sm]:… . New sizes and colours go into tokens.css and the @theme block of tailwind.css.
describe("Tailwind classes use tokens", () => {
  it("no arbitrary px/rem/em/vh/vw sizes or colour literals inside [...]", () => {
    const bad = files(join(root, "src"))
      .filter((f) => f.endsWith(".tsx"))
      .flatMap((f) => readFileSync(f, "utf8").split("\n").map((t, i) => ({ f, i: i + 1, t })))
      .filter(({ t }) => !/^\s*(\/\/|\*)/.test(t))
      .filter(({ t }) => (t.match(/[\w-]+-\[[^\]\s"'`]*\]/g) ?? []).some((c) => /\d*\.?\d+(px|rem|em|vh|vw|dvh)\b|#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(c)));
    expect(bad.map(({ f, i, t }) => `${f}:${i}: ${t.trim()}`)).toEqual([]);
  });
});

// The TipTap extensions of the 본문 boxes and the 마크다운 window. Kept apart from rich-doc.ts so only the writing screen
// (loaded on its own, App.tsx) carries the TipTap code.
import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import Code from "@tiptap/extension-code";
import TextAlign from "@tiptap/extension-text-align";

/** Inline code that keeps other marks: the default refuses every other mark, so **`bold code`** or a coloured box would lose it (#606). */
const InlineCode = Code.extend({ excludes: "" });

/** Paragraphs, 소제목 (heading), lists, quotes, code, line breaks, links, bold·italic·underline·strike, colours, fonts, sizes, alignment. */
export const RICH_EXTENSIONS: Extensions = [
  StarterKit.configure({ code: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { class: null } } }),
  InlineCode,
  TextStyleKit,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
];

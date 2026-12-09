// The TipTap extensions of the 본문 boxes and the 마크다운 window. Kept apart from rich-doc.ts so only the writing screen
// (loaded on its own, App.tsx) carries the TipTap code.
import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";

/** Paragraphs, 소제목 (heading), lists, quotes, code, line breaks, links, bold·italic·underline·strike, colours, fonts, sizes, alignment. */
export const RICH_EXTENSIONS: Extensions = [
  StarterKit.configure({ code: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { class: null } } }),
  TextStyleKit,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
];

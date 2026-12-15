// 2행 툴바·휴대폰 문단 패널의 서식을 어디에 칠할지 (A2, 정민성 시나리오 2026-12-12).
// 본문(TipTap) 칸에서 글자를 골라 두었으면 글자색·배경색·서체·크기는 고른 글자에만(textStyle 표시), 정렬·목록은 커서가 있는
// 문단에만 건다. 고른 글자가 없거나 본문이 아닌 칸(제목·인용구)이면 전처럼 그 칸 전체(block.look)에 건다.
import type { Editor } from "@tiptap/react";
import type { PostEditorState, TextStyle } from "@/hooks/use-post-editor";
import { activeRich } from "./rich-text-editable";

/** 지금 고른 본문 칸의 편집기. 다른 칸을 마지막으로 만졌으면 null. */
function editorOf(s: PostEditorState): Editor | null {
  const ed = s.current?.type === "text" ? activeRich() : null;
  if (!ed || !s.current) return null;
  return (ed.view.dom as HTMLElement).closest(`[data-block="${CSS.escape(s.current.id)}"]`) ? ed : null;
}

const LIST_NODE = { 기호목록: "bulletList", 숫자목록: "orderedList" } as const;

/** 패치 하나를 적용한다. 본문 편집기가 받은 값은 칸 전체 모양(look)에서 뺀다. */
export function applyTextStyle(s: PostEditorState, patch: Partial<TextStyle>): void {
  const ed = editorOf(s);
  const rest: Partial<TextStyle> = { ...patch };
  if (ed) {
    const picked = !ed.state.selection.empty;
    const chain = ed.chain().focus();
    let used = false;
    if (picked && "fontColor" in patch) {
      if (patch.fontColor) chain.setColor(patch.fontColor);
      else chain.unsetColor();
      delete rest.fontColor;
      used = true;
    }
    if (picked && "bgColor" in patch) {
      if (patch.bgColor) chain.setBackgroundColor(patch.bgColor);
      else chain.unsetBackgroundColor();
      delete rest.bgColor;
      used = true;
    }
    if (picked && patch.font) {
      chain.setFontFamily(patch.font);
      delete rest.font;
      used = true;
    }
    if (picked && patch.size) {
      chain.setFontSize(`${patch.size}px`);
      delete rest.size;
      used = true;
    }
    if (patch.align) {
      chain.setTextAlign(patch.align);
      delete rest.align;
      used = true;
    }
    if (patch.list) {
      const want = LIST_NODE[patch.list as keyof typeof LIST_NODE];
      const now = ed.isActive("bulletList") ? "bulletList" : ed.isActive("orderedList") ? "orderedList" : null;
      if (want === "bulletList" && now !== "bulletList") chain.toggleBulletList();
      if (want === "orderedList" && now !== "orderedList") chain.toggleOrderedList();
      if (!want && now) chain.liftListItem("listItem");
      delete rest.list;
      used = true;
    }
    if (used) chain.run();
  }
  if (Object.keys(rest).length) s.setStyle({ ...s.style, ...rest });
}

/** 글자에 링크 걸기: 고른 글자에 건다. 고른 글자가 없으면 커서 자리에 적은 주소를 링크로 넣는다. 본문 칸이 없으면 false. */
export function applyLink(s: PostEditorState, href: string, typed: string): boolean {
  const ed = editorOf(s);
  if (!ed) return false;
  if (!ed.state.selection.empty) return ed.chain().focus().setLink({ href }).run();
  return ed.chain().focus().insertContent([{ type: "text", text: typed, marks: [{ type: "link", attrs: { href } }] }, { type: "text", text: " " }]).run();
}

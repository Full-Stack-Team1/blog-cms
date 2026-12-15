// 본문 text box on TipTap (명세 (1)-필수2): bold·italic·underline·strike, links, lists, line breaks and markdown shortcuts
// (# 소제목, - 목록, > 인용, **굵게**) are kept as the editor's JSON in block.doc; block.text keeps the plain text for the
// rest of the screen. The row 2 toolbar reaches the box being typed in through activeRich().
import { useEffect, useRef, type CSSProperties } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Placeholder } from "@tiptap/extensions";
import type { JSONContent } from "@tiptap/core";
import { plainText, textToNodes } from "@/utils/rich-doc";
import { RICH_EXTENSIONS } from "@/utils/rich-extensions";

let active: Editor | null = null;
/** The 본문 box last typed in (the toolbar's 굵게·기울임·밑줄·취소선 act on it), or null. */
export const activeRich = (): Editor | null => (active && !active.isDestroyed ? active : null);

export function RichTextEditable({ doc, value, placeholder, className, style, label, restored = 0, onChange }: {
  doc?: JSONContent; value: string; placeholder: string; className: string; style?: CSSProperties; label: string;
  /** Changes when 실행 취소 put doc back (use-post-editor.ts). */
  restored?: number;
  onChange: (doc: JSONContent, text: string) => void;
}) {
  const send = useRef(onChange);
  send.current = onChange;
  const editor = useEditor({
    extensions: [...RICH_EXTENSIONS, Placeholder.configure({ placeholder })],
    content: doc ?? { type: "doc", content: textToNodes(value) },
    editorProps: { attributes: { class: className, role: "textbox", "aria-multiline": "true", "aria-label": label } },
    onUpdate: ({ editor: e }) => { const json = e.getJSON(); send.current(json, plainText(json)); },
    onFocus: ({ editor: e }) => { active = e; },
    onDestroy: () => { if (active?.isDestroyed) active = null; },
  });
  // A post loaded for 수정하기 (or a block filled from outside) replaces the content; typing does not (it is already there).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const next = doc ?? { type: "doc", content: textToNodes(value) };
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(next) && plainText(editor.getJSON()) !== value) editor.commands.setContent(next, { emitUpdate: false });
  }, [editor, doc, value]);
  // 실행 취소·다시 실행: the content of that step, with the caret where it changed.
  const want = useRef(doc);
  want.current = doc ?? { type: "doc", content: textToNodes(value) };
  useEffect(() => {
    if (!restored || !editor || editor.isDestroyed || !want.current) return;
    const before = editor.state.doc;
    const next = editor.schema.nodeFromJSON(want.current);
    if (before.eq(next)) return;
    const focused = editor.isFocused;
    const at = next.content.findDiffEnd(before.content)?.a ?? next.content.size;
    editor.commands.setContent(want.current, { emitUpdate: false });
    if (focused) editor.commands.setTextSelection(Math.min(at, editor.state.doc.content.size));
  }, [editor, restored]);
  // The look (서체·크기·정렬·색) goes on the text box itself, as on the other boxes.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const box = editor.view.dom as HTMLElement;
    box.removeAttribute("style");
    Object.assign(box.style, style ?? {});
  }, [editor, style]);
  return <EditorContent editor={editor} className="pe-rich" />;
}

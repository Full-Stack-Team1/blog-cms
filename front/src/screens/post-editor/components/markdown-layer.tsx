// 마크다운 미리보기 (공동작업규칙 4절 (1)-선택1): markdown on the left, the post as it will look on the right (drawn by
// RichDocView, never as HTML). 본문에 넣기 adds it as a 본문 box; the post keeps it as TipTap content like any other text.
import { useMemo, useState } from "react";
import { MarkdownManager } from "@tiptap/markdown";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { cleanNode, plainText } from "@/utils/rich-doc";
import { RICH_EXTENSIONS } from "@/utils/rich-extensions";
import { EditorPopup } from "./editor-popup";

let manager: MarkdownManager | null = null;
/** Markdown → the document the server takes (unknown parts keep their text). */
export function markdownToDoc(markdown: string) {
  manager ??= new MarkdownManager({ extensions: RICH_EXTENSIONS });
  return cleanNode(manager.parse(markdown))[0] ?? { type: "doc" };
}

export function MarkdownLayer({ s }: { s: PostEditorState }) {
  const [text, setText] = useState("");
  const doc = useMemo(() => markdownToDoc(text), [text]);
  const put = () => {
    const body = plainText(doc);
    if (!body.trim()) return s.say("마크다운을 입력해 주세요.");
    s.insert("text", "default", { doc, text: body });
    s.setPopup(null);
  };
  return (
    <EditorPopup title="마크다운" size="wide" onClose={() => s.setPopup(null)}
      footer={<button type="button" className="pe-popup-confirm" onClick={put}>본문에 넣기</button>}>
      <div className="pe-md">
        <textarea className="pe-md-input" autoFocus value={text} spellCheck={false} aria-label="마크다운 입력"
          placeholder={"# 제목\n**굵게**, *기울임*, [링크](https://)\n- 목록"} onChange={(e) => setText(e.target.value)} />
        <section className="pe-md-preview" aria-label="미리보기">
          {plainText(doc).trim() ? <RichDocView doc={doc} className="bl-rich" /> : <p className="pe-md-empty">입력하면 여기에 미리 보여요.</p>}
        </section>
      </div>
    </EditorPopup>
  );
}

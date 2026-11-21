// Row 1 "링크" (link card). The measured Naver screen opened no window (NAVER-UI 3-8); here we take an address and
// keep a slot for the server-made card preview (button_action.md 2-7).
import { useState } from "react";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { EditorPopup } from "./editor-popup";

export function OglinkLayer({ s }: { s: PostEditorState }) {
  const [url, setUrl] = useState("");
  return (
    <EditorPopup title="링크" size="file" onClose={() => s.setPopup(null)}
      footer={<button type="button" className="pe-popup-confirm" onClick={() => {
        if (!/^https?:\/\/\S+$/.test(url)) return s.say("올바른 URL을 입력해 주세요.");
        s.say("링크 카드 미리보기는 아직 연결되지 않았어요 (button_action.md 2-7)");
        s.setPopup(null);
      }}>확인</button>}>
      <input className="pe-line-input" autoFocus value={url} placeholder="URL을 입력하세요." aria-label="링크 주소" onChange={(e) => setUrl(e.target.value)} />
    </EditorPopup>
  );
}

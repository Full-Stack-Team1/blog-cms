// Row 1 "링크" (link card, button_action.md 2-7). The measured Naver screen opened no window; here we take an address,
// ask the server for its card (POST /api/link-preview, #342) and put an oglink block in the post. When the page cannot be
// read (blocked address, timeout, not HTML) the card still goes in with the address only.
import { useState } from "react";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadLinkPreview } from "@/utils/server-data";
import { BAD_ADDRESS, webAddress } from "@/utils/web-address";
import { EditorPopup } from "./editor-popup";

const MAX_URL = 2048;

export function OglinkLayer({ s }: { s: PostEditorState }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const address = webAddress(url);
    if (!address) return s.say(BAD_ADDRESS);
    setBusy(true);
    const card = usesLocalAuth() ? null : await loadLinkPreview(address);
    setBusy(false);
    s.insert("oglink", undefined, { link: { url: address, ...(card ?? {}) } });
    if (!card) s.say("링크 정보를 읽지 못해 주소만 넣었어요.");
    s.setPopup(null);
  };
  return (
    <EditorPopup title="링크 카드" size="file" onClose={() => s.setPopup(null)}
      footer={<button type="button" className="pe-popup-confirm" disabled={busy} onClick={() => void add()}>{busy ? "불러오는 중…" : "확인"}</button>}>
      <input className="pe-line-input" autoFocus value={url} maxLength={MAX_URL} placeholder="예) www.naver.com" aria-label="링크 주소" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void add(); }} />
    </EditorPopup>
  );
}

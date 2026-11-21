// File window (NAVER-UI 3-18): "파일당 10MB까지 첨부 가능합니다." + [내 컴퓨터]. MYBOX was removed (2026-11-20).
import { useRef } from "react";
import { Folder } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { EditorPopup } from "./editor-popup";

const FILE_MAX_MB = 10;
const BYTES_PER_MB = 1024 * 1024;

export function FilePopup({ s }: { s: PostEditorState }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <EditorPopup title="파일 불러오기" size="file" onClose={() => s.setPopup(null)}>
      <input ref={picker} type="file" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        if (f.size > FILE_MAX_MB * BYTES_PER_MB) return s.say(`파일당 ${FILE_MAX_MB}MB까지 첨부 가능합니다.`);
        s.insert("file", "default", { sub: f.name });
        s.setPopup(null);
      }} />
      <p className="pe-file-guide">파일당 {FILE_MAX_MB}MB까지 첨부 가능합니다.</p>
      <div className="pe-file-sources">
        <button type="button" onClick={() => picker.current?.click()}><Folder size={icon.hero} className="is-folder" aria-hidden /><span>내 컴퓨터</span></button>
      </div>
    </EditorPopup>
  );
}

// The grey bar under a settings box: optional left part ([↻ 초기화]), optional [미리보기 ↗], and [변경사항 저장]
// (greyed until something changed, like Tistory). Saving is not connected yet, so it only tells the user.
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";

export const SAVE_NOTE = "이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-13)";

export function ManageSave({ dirty, onSave, left, preview }: { dirty: boolean; onSave?: () => void; left?: ReactNode; preview?: boolean }) {
  const { b } = useBlogCtx();
  return (
    <div className="bm-save">
      <div>{left}</div>
      {preview && <button type="button" className="bm-box-button" onClick={() => b.say("미리보기는 블로그 화면을 새 창으로 여는 기능이에요. 서버 연결 뒤에 돼요")}>미리보기 <ExternalLink size={icon.xs} aria-hidden /></button>}
      <button type="button" className="bm-box-button is-save" disabled={!dirty} onClick={() => { onSave?.(); b.say(SAVE_NOTE); }}>변경사항 저장</button>
    </div>
  );
}

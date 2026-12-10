// The grey bar under a settings box: optional left part ([↻ 초기화]), optional [미리보기 ↗], and [변경사항 저장]
// (greyed until something changed, like Tistory). A box with no server place yet (`local`), or any box in vite dev (no server),
// only tells the user it stays in this tab; connected boxes say the result themselves (utils/blog-settings.ts).
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";

export const SAVE_NOTE = "이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-13)";

export function ManageSave({ dirty, onSave, left, preview, local }: { dirty: boolean; onSave?: () => void; left?: ReactNode; preview?: boolean; local?: boolean }) {
  const { b } = useBlogCtx();
  return (
    <div className="bm-save">
      <div>{left}</div>
      {preview && <button type="button" className="bm-box-button" onClick={() => b.say("미리보기는 블로그 화면을 새 창으로 여는 기능이에요. 서버 연결 뒤에 돼요")}>미리보기 <ExternalLink size={icon.xs} aria-hidden /></button>}
      <button type="button" className="bm-box-button is-save" disabled={!dirty} onClick={() => { onSave?.(); if (local || usesLocalAuth()) b.say(SAVE_NOTE); }}>변경사항 저장</button>
    </div>
  );
}

// The grey bar under a settings box: optional left part ([↻ 초기화]), optional [미리보기 ↗], and [변경사항 저장]
// (greyed until something changed, like Tistory). A box with no server place yet (`local`), or any box in vite dev (no server),
// only tells the user it stays in this tab; connected boxes say the result themselves (utils/blog-settings.ts).
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { icon } from "@/ui/theme";
import { useBlogCtx } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";
import { blogHref } from "@/utils/blog-routes";
import { ME } from "@/dummy/blog";

export const SAVE_NOTE = "이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-13)";

export function ManageSave({ dirty, onSave, left, preview, local }: { dirty: boolean; onSave?: () => void; left?: ReactNode; preview?: boolean; local?: boolean }) {
  const { b } = useBlogCtx();
  return (
    <div className="bm-save">
      <div>{left}</div>
      {/* [미리보기] (유저 시나리오 C15): 저장한 모습을 내 블로그 새 창으로 본다. */}
      {preview && <button type="button" className="bm-box-button" onClick={() => window.open(blogHref.blog(ME), "_blank", "noopener")}>미리보기 <ExternalLink size={icon.xs} aria-hidden /></button>}
      <button type="button" className="bm-box-button is-save" disabled={!dirty} onClick={() => { onSave?.(); if (local || usesLocalAuth()) b.say(SAVE_NOTE); }}>변경사항 저장</button>
    </div>
  );
}

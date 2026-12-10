// [확인] under a settings page: greyed until something changed. A page with no server place yet (`local`), or any page in vite dev
// (no server), only tells the user it stays in this tab; connected pages say the result themselves.
import { useBlogCtx } from "@/contexts/blog-context";
import { usesLocalAuth } from "@/utils/local-auth";

export function SettingsSave({ dirty, onSave, local }: { dirty: boolean; onSave: () => void; local?: boolean }) {
  const { b } = useBlogCtx();
  return (
    <div className="bs-save">
      <button type="button" className="bs-button is-main" disabled={!dirty} onClick={() => { onSave(); if (local || usesLocalAuth()) b.say("이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-15)"); }}>확인</button>
    </div>
  );
}

// [확인] under a settings page: greyed until something changed; saving is not connected yet, so it only tells the user.
import { useBlogCtx } from "@/contexts/blog-context";

export function SettingsSave({ dirty, onSave }: { dirty: boolean; onSave: () => void }) {
  const { b } = useBlogCtx();
  return (
    <div className="bs-save">
      <button type="button" className="bs-button is-main" disabled={!dirty} onClick={() => { onSave(); b.say("이 탭에서만 바뀌었어요. 저장은 서버 연결 뒤에 돼요 (button_action.md 8-15)"); }}>확인</button>
    </div>
  );
}

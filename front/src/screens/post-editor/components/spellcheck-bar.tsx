// Spell check bar (NAVER-UI 3-2·3-33): a 54-high bar covers toolbar rows 1 and 2. Checking is server work, so
// until it is connected it shows 0 wrong words (button_action.md 2-3).
import { RotateCw, Check } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { SPELL_ERRORS } from "@/dummy/post-editor";

/** Mistakes found; filled by the spell-check API once it is connected. */

export function SpellcheckBar({ s }: { s: PostEditorState }) {
  return (
    <header className="pe-spell-bar" aria-label="맞춤법 검사">
      <button type="button" className="pe-spell-recheck" onClick={() => s.say("맞춤법 검사는 아직 연결되지 않았어요 (button_action.md 2-3)")}>
        <RotateCw size={icon.sm} aria-hidden /> 재검사
      </button>
      <p className="pe-spell-message">맞춤법에 어긋나는 단어가 <b>{SPELL_ERRORS}</b>개 있습니다.</p>
      <button type="button" className="pe-spell-button" disabled={!SPELL_ERRORS}>모두 수정</button>
      <div className="pe-spell-aside">
        <button type="button" className="pe-spell-button" onClick={() => s.setSpellcheck(false)}>취소</button>
        <button type="button" className="pe-spell-button is-done" onClick={() => s.setSpellcheck(false)}><Check size={icon.sm} aria-hidden /> 완료</button>
      </div>
    </header>
  );
}

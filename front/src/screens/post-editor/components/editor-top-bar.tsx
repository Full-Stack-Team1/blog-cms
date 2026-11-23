// Top bar: logo, autosave time, theme, [save|count], publish. The ⋮ menu was left out (Tistory has none).
import { Link } from "react-router-dom";
import { FileText, Moon, Sun } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { blogHref } from "@/utils/blog-routes";
import { DRAFT_COUNT } from "@/dummy/post-editor";
import { ToolbarTip } from "./toolbar-tip";

const timeLabel = (d: Date) => d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: true });
/** Saved drafts. Stays 0 until 임시저장 is connected (button_action.md 1-2). */

export function EditorTopBar({ s, dark, onDark }: { s: PostEditorState; dark: boolean; onDark: (dark: boolean) => void }) {
  return (
    <div className="pe-topbar">
      <Link className="pe-logo" to={blogHref.feed} aria-label="블로그 홈">
        <span className="pe-logo-mark" aria-hidden>b</span>
        <span className="pe-logo-word">blog</span>
      </Link>
      <div className="pe-topbar-menu">
        {s.changedAt && <span className="pe-autosave">자동저장 {timeLabel(s.changedAt)}</span>}
        {/* Not in the measured editor: the 다이어리 light/dark setting, left of 저장 (user request 2026-11-20). */}
        <button type="button" className="pe-theme-toggle" aria-pressed={dark} aria-label={dark ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기"} onClick={() => onDark(!dark)}>
          {dark ? <Sun size={icon.md} aria-hidden /> : <Moon size={icon.md} aria-hidden />}
          <ToolbarTip text={dark ? "라이트 테마" : "다크 테마"} />
        </button>
        <button type="button" className="pe-save" onClick={() => s.say("저장은 아직 서버에 연결되지 않았어요 (button_action.md 1-2)")}>저장</button>
        <button type="button" className="pe-save-count" aria-haspopup="true" aria-label={`임시저장된 글 보기, ${DRAFT_COUNT}개`}
          onClick={() => s.setPopup("temp")}>{DRAFT_COUNT}</button>
        <button type="button" className="pe-publish" aria-expanded={s.popup === "publish"}
          onClick={() => s.setPopup(s.popup === "publish" ? null : "publish")}>
          발행 <FileText size={icon.xs} aria-hidden />
        </button>
      </div>
    </div>
  );
}

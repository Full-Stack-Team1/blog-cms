// Top bar: logo, autosave time, theme, [save|count], publish. The ⋮ menu was left out (Tistory has none).
import { Link, useSearchParams } from "react-router-dom";
import { usesLocalAuth } from "@/utils/local-auth";
import { FileText, Moon, Sun } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { blogHref } from "@/utils/blog-routes";
import { useDrafts } from "@/utils/drafts";
import { ToolbarTip } from "./toolbar-tip";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

const timeLabel = (d: Date) => d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: true });

export function EditorTopBar({ s, dark, onDark }: { s: PostEditorState; dark: boolean; onDark: (dark: boolean) => void }) {
  const drafts = useDrafts().count;
  // 서식 불러오기 (A18): 새 글·임시저장 글에서만(서식을 쓰는 중이거나 발행한 글을 고칠 때는 없다).
  const [params] = useSearchParams();
  const canUseTemplate = !usesLocalAuth() && params.get("type") !== "template" && !params.get("edit");
  return (
    <div className="pe-topbar">
      <Link className="pe-logo" to={blogHref.feed} aria-label="블로그 홈">
        <BrandMark className="pe-logo-mark" />
        <span className="pe-logo-word">{LOGO_WORD}</span>
      </Link>
      <div className="pe-topbar-menu">
        {s.changedAt && <span className="pe-autosave">자동저장 {timeLabel(s.changedAt)}</span>}
        {/* Not in the measured editor: the 다이어리 light/dark setting, left of 저장 (user request 2026-11-20). */}
        <button type="button" className="pe-theme-toggle" aria-pressed={dark} aria-label={dark ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기"} onClick={() => onDark(!dark)}>
          {dark ? <Sun size={icon.md} aria-hidden /> : <Moon size={icon.md} aria-hidden />}
          <ToolbarTip text={dark ? "라이트 테마" : "다크 테마"} />
        </button>
        {canUseTemplate && <button type="button" className="pe-save pe-template-open" onClick={() => s.setPopup("template")}>서식</button>}
        <button type="button" className="pe-save" onClick={s.saveDraft}>저장</button>
        <button type="button" className="pe-save-count" aria-haspopup="true" aria-label={`임시저장된 글 보기, ${drafts}개`}
          onClick={() => s.setPopup("temp")}>{drafts}</button>
        <button type="button" className="pe-publish" aria-expanded={s.popup === "publish"}
          onClick={() => s.setPopup(s.popup === "publish" ? null : "publish")}>
          발행 <FileText size={icon.xs} aria-hidden />
        </button>
      </div>
    </div>
  );
}

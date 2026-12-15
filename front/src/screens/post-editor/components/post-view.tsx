// Post view after publishing: category, title, "author · 방금 전 · visibility", [URL 복사][통계][⋮],
// body blocks (same width and look as the editor), tags, a fixed bottom row (first comment, share). Not saved yet, so it previews this tab.
import { Link } from "react-router-dom";
import { useState } from "react";
import { EllipsisVertical, MessageCircle, Moon, Share2, Sun } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { FONT_FAMILY } from "@/utils/post-editor-config";
import { blogHref } from "@/utils/blog-routes";
import { PostViewBlock } from "./post-view-block";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

const VISIBILITY_LABEL: Record<string, string> = { public: "전체공개", neighbor: "이웃공개", mutual: "서로이웃공개", private: "비공개" };
const MINUTE_MS = 60_000;
const ago = (at: Date) => {
  const min = Math.floor((Date.now() - at.getTime()) / MINUTE_MS);
  return min < 1 ? "방금 전" : `${min}분 전`;
};

export function PostView({ s, author, dark, onDark }: { s: PostEditorState; author: string; dark: boolean; onDark: (dark: boolean) => void }) {
  const [menu, setMenu] = useState(false);
  const p = s.published;
  if (!p) return null;
  const firstImage = s.blocks.find((b) => b.type === "image")?.id;
  const copyUrl = () => {
    void navigator.clipboard?.writeText(location.href).then(() => s.say("주소를 복사했어요. 서버 연결 후에는 글 주소가 복사돼요."), () => s.say("주소를 복사하지 못했어요."));
  };
  return (
    <div className="pv">
      <header className="pv-top">
        <Link className="pe-logo" to={blogHref.feed} aria-label="블로그 홈"><BrandMark className="pe-logo-mark" /><span className="pe-logo-word">{LOGO_WORD}</span></Link>
        <span className="pe-grow" />
        <button type="button" className="pe-theme-toggle" aria-pressed={dark} aria-label={dark ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기"} onClick={() => onDark(!dark)}>
          {dark ? <Sun size={icon.md} aria-hidden /> : <Moon size={icon.md} aria-hidden />}
        </button>
        <Link className="pv-write" to={blogHref.write}>글 쓰기</Link>
      </header>
      <p className="pv-preview" role="note">
        미리보기예요. 서버에 아직 저장되지 않아 새로고침하면 사라져요 (button_action.md 1-3).
        <button type="button" onClick={s.editAgain}>수정하기</button>
      </p>
      <article className="pv-post" aria-label="발행한 글">
        <div className="pv-head">
          <span className="pv-category">{p.category}</span>
          <h1 className="pv-title" style={{ fontFamily: FONT_FAMILY[s.titleLook.font] }}>{s.title.trim() || "제목 없음"}</h1>
          <div className="pv-meta">
            <span className="pv-avatar" aria-hidden>{author.slice(0, 1)}</span>
            <span className="pv-author">{author}</span>
            <span className="pv-dot" aria-hidden>・</span><span>{ago(p.at)}</span>
            <span className="pv-dot" aria-hidden>・</span><span>{VISIBILITY_LABEL[p.visibility] ?? "비공개"}</span>
            <span className="pe-grow" />
            <button type="button" className="pv-meta-button" onClick={copyUrl}>URL 복사</button>
            <button type="button" className="pv-meta-button" onClick={() => s.say("통계는 이번 과제에서 다루지 않아요")}>통계</button>
            <div className="pv-more">
              <button type="button" className="pv-meta-button" aria-label="본문 기타 기능" aria-expanded={menu} onClick={() => setMenu(!menu)}><EllipsisVertical size={icon.md} aria-hidden /></button>
              {menu && (
                <ul className="pe-overflow-menu" role="menu">
                  <li><button type="button" role="menuitem" onClick={s.editAgain}>수정하기</button></li>
                  <li><button type="button" role="menuitem" onClick={() => { setMenu(false); s.say("삭제는 아직 서버에 연결되지 않았어요"); }}>삭제하기</button></li>
                </ul>
              )}
            </div>
          </div>
        </div>
        <div className="pv-body">
          {s.blocks.map((b) => <div key={b.id} className={`pv-block is-${b.type} align-${b.align}`}><PostViewBlock block={b} cover={b.id === firstImage} /></div>)}
        </div>
        {p.tags.length > 0 && <ul className="pv-tags" aria-label="태그">{p.tags.map((t) => <li key={t}>#{t}</li>)}</ul>}
      </article>
      <footer className="pv-bottom">
        <button type="button" className="pv-comment" onClick={() => s.say("댓글은 아직 서버에 연결되지 않았어요")}><MessageCircle size={icon.lg} aria-hidden /> 첫 댓글을 남겨보세요</button>
        <span className="pe-grow" />
        <button type="button" className="pv-share" aria-label="공유하기" onClick={copyUrl}><Share2 size={icon.lg} aria-hidden /></button>
      </footer>
    </div>
  );
}

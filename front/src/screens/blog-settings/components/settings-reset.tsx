// 블로그 초기화 (user 2026-11-21): erases everything I wrote and uploaded — posts, photos and videos — and returns the blog to its
// first state. The button works only after typing "블로그 초기화", and asks once more. Signed in to the server it runs
// POST /api/blog/reset (button_action.md 8-15) and opens my blog afresh, so no screen keeps the erased posts.
import { useState } from "react";
import { useBlogCtx } from "@/contexts/blog-context";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { BLOG_RESET_CONFIRM, resetBlog } from "@/utils/server-data";
import { ME } from "@/dummy/blog";
import { SettingsHead } from "./settings-head";

export function SettingsReset() {
  const { b } = useBlogCtx();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = typed.trim() === BLOG_RESET_CONFIRM && !busy;
  const reset = () => {
    if (!window.confirm("지금까지 작성한 글과 업로드한 사진 · 동영상이 모두 지워지고 되돌릴 수 없습니다. 정말 초기화할까요?")) return;
    if (usesLocalAuth()) { b.say("초기화는 서버에 로그인했을 때만 돼요."); return; }
    setBusy(true);
    void resetBlog().then((err) => {
      if (err) { setBusy(false); b.say(err); return; }
      // Every screen keeps loaded posts in memory: start the app again on my (now empty) blog.
      window.location.assign(blogHref.blog(ME));
    });
  };
  return (
    <section className="bs-page">
      <SettingsHead title="블로그 초기화" />
      <div className="bs-note">
        <p>블로그 초기화는 지금까지 내가 작성한 글과 업로드한 사진 · 동영상을 모두 지우고, 블로그를 처음 만든 상태로 되돌리는 기능입니다.</p>
        <p>내 글에 달린 댓글과 카테고리, 블로그 설정도 함께 지워집니다. 계정과 블로그 이름 · 소개는 남습니다.</p>
        <p>지운 글과 사진 · 동영상은 다시 되돌릴 수 없습니다.</p>
        <label className="bs-confirm">
          <span>확인을 위해 <b>{BLOG_RESET_CONFIRM}</b>을 입력해 주세요.</span>
          <input className="bs-input" value={typed} placeholder={BLOG_RESET_CONFIRM} aria-label="확인 문구" onChange={(e) => setTyped(e.target.value)} />
        </label>
      </div>
      <div className="bs-save">
        <button type="button" className="bs-button is-danger" disabled={!ready} onClick={reset}>{busy ? "초기화하는 중…" : "블로그 초기화"}</button>
      </div>
    </section>
  );
}

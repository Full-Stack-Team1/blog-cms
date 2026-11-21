// 블로그 초기화 (user 2026-11-21): erases everything I wrote and uploaded — posts, photos and videos — and returns the blog to its
// first state. Asks again before doing it. Erasing is server work, so for now it only tells the user.
import { useBlogCtx } from "@/contexts/blog-context";
import { SettingsHead } from "./settings-head";

export function SettingsReset() {
  const { b } = useBlogCtx();
  return (
    <section className="bs-page">
      <SettingsHead title="블로그 초기화" />
      <div className="bs-note">
        <p>블로그 초기화는 지금까지 내가 작성한 글과 업로드한 사진 · 동영상을 모두 지우고, 블로그를 처음 만든 상태로 되돌리는 기능입니다.</p>
        <p>지운 글과 사진 · 동영상은 다시 되돌릴 수 없습니다.</p>
      </div>
      <div className="bs-save">
        <button type="button" className="bs-button is-danger" onClick={() => { if (window.confirm("지금까지 작성한 글과 업로드한 사진 · 동영상이 모두 지워집니다. 정말 초기화할까요?")) b.say("초기화는 서버 연결 뒤에 돼요 (button_action.md 8-15)"); }}>블로그 초기화</button>
      </div>
    </section>
  );
}

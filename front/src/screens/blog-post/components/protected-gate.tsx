// 보호 글 (#254, button_action.md 8-1): someone else's protected post shows its title and a password box until the
// right password opens it (POST /api/posts/:id/unlock). Nothing is remembered, so the next visit asks again.
import { useState } from "react";
import { Lock } from "lucide-react";
import { icon } from "@/ui/theme";
import { dotDateTime } from "@/utils/blog-view";
import { unlockPost } from "@/utils/server-data";

/** A saved password is 4–30 characters (posts-schema.ts PASSWORD_MIN·PASSWORD_MAX), so a shorter one is not sent. */
export const PROTECTED_PASSWORD_MIN = 4;
export const PROTECTED_PASSWORD_MAX = 30;

export function ProtectedGate({ id, title, publishedAt }: { id: string; title: string; publishedAt: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = [...password].length < PROTECTED_PASSWORD_MIN;
  const submit = async () => {
    if (short || busy) return;
    setBusy(true);
    setError(null);
    const r = await unlockPost(id, password);
    // On success the post is in the screen's data now and this gate goes away.
    if (!r.ok) {
      setError(r.message);
      setBusy(false);
    }
  };
  return (
    <article className="bl-post bl-protected" aria-label={title}>
      <header className="bl-post-head">
        <h1>{title}</h1>
        <p className="bl-post-meta"><time dateTime={publishedAt}>{dotDateTime(publishedAt)}</time></p>
      </header>
      <form className="bl-protected-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Lock size={icon.hero} aria-hidden />
        <p>보호된 글이에요. 비밀번호를 입력해 주세요.</p>
        <div className="bl-comment-form is-protected">
          <input
            type="password" value={password} maxLength={PROTECTED_PASSWORD_MAX} autoComplete="off" aria-label="글 비밀번호"
            aria-invalid={error ? true : undefined} aria-describedby={error ? "bl-protected-error" : undefined}
            placeholder="비밀번호" onChange={(e) => { setPassword(e.target.value); setError(null); }}
          />
          <button type="submit" disabled={short || busy}>{busy ? "확인 중…" : "확인"}</button>
        </div>
        {error && <p id="bl-protected-error" className="bl-protected-error" role="alert">{error}</p>}
      </form>
    </article>
  );
}

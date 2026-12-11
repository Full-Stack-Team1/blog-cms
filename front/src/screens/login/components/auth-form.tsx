// 아이디·비밀번호 form for both modes (명세 (2)-필수1), laid out like the reference sign-up card.
// Sign-in: 아이디(또는 이메일)·비밀번호. Sign-up: 닉네임 | 아이디 · 이메일 · 비밀번호 | 비밀번호 확인, then 이용약관·개인정보
// 처리방침 agreement. In `vite` dev the form signs in on this browser only (utils/local-auth.ts) so the screens can be
// tried without the backend; with VITE_AUTH_MODE=api, or in a production build, it calls /api/auth/login and /signup.
// Sign-in goes to ?next= (same-site only); sign-up goes to the onboarding slides first, which then go to ?next=.
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";
import { forgetSession } from "@/utils/server-data";
import { localSignIn, localSignUp, usesLocalAuth } from "@/utils/local-auth";
import {
  LOGIN_FORM_ERRORS, LOGIN_ID_HELP, checkLoginForm, clipNickname, checkSignupForm, safeNext, signInWithEmail, signUpWithEmail,
  type SignInResult,
} from "@/utils/login";
import { PasswordInput } from "./password-input";

export type AuthMode = "signin" | "signup";

export function AuthForm({ mode, next }: { mode: AuthMode; next: string | null }) {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState("");
  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignUp = mode === "signup";
  const label = isSignUp ? "회원가입" : "로그인";

  async function send(): Promise<SignInResult> {
    if (usesLocalAuth()) return isSignUp ? localSignUp({ nickname, loginId, email }) : localSignIn(loginId, password);
    return isSignUp ? signUpWithEmail({ nickname, loginId, email, password }) : signInWithEmail(loginId, password);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const problem = isSignUp
      ? checkSignupForm({ nickname, loginId, email, password, confirm }) ?? (agreed ? null : LOGIN_FORM_ERRORS.agree)
      : checkLoginForm(loginId, password);
    if (problem) {
      setMessage(problem);
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await send();
    if (result.ok) {
      const target = safeNext(next);
      forgetSession();
      navigate(isSignUp ? `${blogHref.onboarding}?${new URLSearchParams({ next: target })}` : target, { replace: true });
      return;
    }
    setBusy(false);
    setMessage(result.message);
  }

  return (
    <form className="lg-form" onSubmit={submit} noValidate>
      {isSignUp ? (
        <div className="lg-grid">
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-nickname">닉네임</label>
            <input id="lg-nickname" className="lg-input" type="text" autoComplete="nickname" placeholder="예: 하나의 여행" value={nickname}
              onChange={(e) => setNickname((e.nativeEvent as InputEvent).isComposing ? e.target.value : clipNickname(e.target.value))}
              onCompositionEnd={(e) => setNickname(clipNickname(e.currentTarget.value))} />
          </div>
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-id">아이디</label>
            <input id="lg-id" className="lg-input" type="text" autoComplete="username" placeholder="예: hana-trip" aria-describedby="lg-id-help" value={loginId} onChange={(e) => setLoginId(e.target.value)} />
            <p className="lg-hint" id="lg-id-help">{LOGIN_ID_HELP}</p>
          </div>
          <div className="lg-field is-wide">
            <label className="lg-label" htmlFor="lg-email">이메일</label>
            {/* type="text" with inputMode: type="email" would add the browser's own check and message on top of ours. */}
            <input id="lg-email" className="lg-input" type="text" inputMode="email" autoComplete="email" placeholder="이메일을 입력해주세요." value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-password">비밀번호</label>
            <PasswordInput id="lg-password" autoComplete="new-password" placeholder="8자 이상 입력해주세요." value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-password-confirm">비밀번호 확인</label>
            <PasswordInput id="lg-password-confirm" autoComplete="new-password" placeholder="비밀번호를 다시 입력해주세요." value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
        </div>
      ) : (
        <>
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-id">아이디</label>
            <input id="lg-id" className="lg-input" type="text" autoComplete="username" placeholder="아이디(이메일)를 입력해주세요." value={loginId} onChange={(e) => setLoginId(e.target.value)} />
          </div>
          <div className="lg-field">
            <label className="lg-label" htmlFor="lg-password">비밀번호</label>
            <PasswordInput id="lg-password" autoComplete="current-password" placeholder="비밀번호를 입력해주세요." value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </>
      )}
      {isSignUp && (
        <label className="lg-agree">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            <Link to={blogHref.terms} target="_blank" rel="noreferrer">이용약관</Link> 및{" "}
            <Link to={blogHref.privacy} target="_blank" rel="noreferrer">개인정보 처리방침</Link>에 동의합니다.
          </span>
        </label>
      )}
      {message && <p className="lg-error" role="alert">{message}</p>}
      <button className="lg-submit" type="submit" disabled={busy}>{busy ? `${label} 중…` : label}</button>
    </form>
  );
}

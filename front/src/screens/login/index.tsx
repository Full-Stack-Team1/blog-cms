// Sign-in screen (/login): one card over a blurred copy of the blog. ?mode=signup switches the same card to sign-up,
// so a refresh or a shared link opens the same mode. What each part does: button_action.md 9.
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "@/utils/api";
import { usesLocalAuth } from "@/utils/local-auth";
import { announceSanction, sanctionFromLoginParams } from "@/utils/sanction";
import { loginError, safeNext } from "@/utils/login";
import { AuthForm, type AuthMode } from "./components/auth-form";
import { GoogleButton } from "./components/google-button";
import { LoginBackdrop } from "./components/login-backdrop";
import { LegalFooter } from "@/screens/legal/legal-footer";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD, SITE_NAME } from "@/utils/brand";

export default function LoginScreen() {
  const [params, setParams] = useSearchParams();
  const mode: AuthMode = params.get("mode") === "signup" ? "signup" : "signin";
  const isSignUp = mode === "signup";
  const next = params.get("next");
  const banned = sanctionFromLoginParams(params);
  const error = banned ? null : loginError(params.get("error"));
  // Google 로그인이 차단된 계정이면 (#477) 서버가 ?error=banned&reason=…로 보낸다: 같은 안내 창을 띄운다.
  const bannedKey = banned ? params.toString() : "";
  useEffect(() => {
    const s = sanctionFromLoginParams(new URLSearchParams(bannedKey));
    if (s) announceSanction(s);
  }, [bannedKey]);

  // 이미 로그인돼 있으면 (유저 시나리오 C1) 가입·로그인 폼을 보여 주지 않고 ?next= 또는 블로그로 보낸다.
  // 그대로 두면 로그인한 채로 가입했을 때 원래 로그인이 안내 없이 새 계정으로 바뀐다.
  const navigate = useNavigate();
  useEffect(() => {
    if (usesLocalAuth() || bannedKey) return;
    let live = true;
    void api("GET", "/api/me").then((r) => { if (live && r.ok) navigate(safeNext(next), { replace: true }); });
    return () => { live = false; };
  }, [bannedKey, next, navigate]);

  // Switching mode only changes the address (replace: no extra Back step); ?next= stays, ?error= goes with the old mode.
  function switchMode() {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("error");
    if (isSignUp) nextParams.delete("mode");
    else nextParams.set("mode", "signup");
    setParams(nextParams, { replace: true });
  }

  return (
    <main className="lg">
      <LoginBackdrop />
      <div className="lg-layer">
        <section className="lg-card" aria-labelledby="lg-title">
          <div className="lg-brand">
            <BrandMark className="lg-logo" />
            {LOGO_WORD}
          </div>
          <h1 id="lg-title" className="lg-title">{isSignUp ? `${SITE_NAME} 계정 만들기` : `${SITE_NAME} 로그인`}</h1>
          {/* The middle part takes the card's spare height above and below, so the card keeps one size in both modes. */}
          <div className="lg-body">
            {error && <p className="lg-error" role="alert">{error}</p>}
            {/* key: each mode starts with empty boxes and no old message. */}
            <AuthForm key={mode} mode={mode} next={next} />
            <p className="lg-join">
              {isSignUp ? "이미 계정이 있으신가요?" : `${SITE_NAME}가 처음이신가요?`}{" "}
              <button type="button" className="lg-join-link" onClick={switchMode}>{isSignUp ? "로그인" : "회원가입"}</button>
            </p>
          </div>
          <div className="lg-or" role="separator"><span>또는</span></div>
          <GoogleButton next={next} />
        </section>
      </div>
      <LegalFooter />
    </main>
  );
}

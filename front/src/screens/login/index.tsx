// Sign-in screen (/login): Google OAuth only (team decision 2026-11-24). Layout follows the Harugil sign-in card.
// What each part does once the backend is connected: button_action.md 9.
import { Link, useSearchParams } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";
import { loginError } from "@/utils/login";
import { GoogleButton } from "./components/google-button";

export default function LoginScreen() {
  const [params] = useSearchParams();
  const error = loginError(params.get("error"));
  return (
    <main className="lg">
      <section className="lg-card" aria-labelledby="lg-title">
        <span className="lg-eyebrow">BLOG</span>
        <h1 id="lg-title" className="lg-title">
          blog에 오신 걸
          <br />
          환영해요.
        </h1>
        <p className="lg-text">Google 계정으로 로그인하면 내 블로그에 글을 쓰고, 댓글과 공감을 남길 수 있어요.</p>
        <GoogleButton next={params.get("next")} />
        {error && <p className="lg-error" role="alert">{error}</p>}
        <p className="lg-note">처음 로그인하면 계정이 자동으로 만들어져요.</p>
        <Link className="lg-browse" to={blogHref.feed}>로그인 없이 둘러보기</Link>
      </section>
    </main>
  );
}

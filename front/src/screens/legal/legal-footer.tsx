// Footer with the 이용약관 · 개인정보 처리방침 links, on the sign-in screen and the two legal pages.
import { Link } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";

export function LegalFooter() {
  return (
    <footer className="lgl-footer">
      <nav aria-label="약관">
        <Link to={blogHref.terms}>이용약관</Link>
        <span aria-hidden>·</span>
        <Link to={blogHref.privacy}><b>개인정보 처리방침</b></Link>
      </nav>
      <p>© 2026 blog. Full-Stack Team 1.</p>
    </footer>
  );
}

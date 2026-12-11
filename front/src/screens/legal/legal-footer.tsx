// Footer with the 이용약관 · 개인정보 처리방침 links, on the sign-in screen, the two legal pages and the bottom of the blog home
// (#435, with [문의하기] there: `support`). The 소개 line, 운영 주체 and
// 문의 이메일 come from the operator's [사이트 정보] (utils/site-settings.ts).
import { Link } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";
import { useSiteSettings } from "@/utils/site-settings";

export function LegalFooter({ support = false }: { support?: boolean }) {
  const site = useSiteSettings();
  return (
    <footer className="lgl-footer">
      <nav aria-label="약관">
        <Link to={blogHref.terms}>이용약관</Link>
        <span aria-hidden>·</span>
        <Link to={blogHref.privacy}><b>개인정보 처리방침</b></Link>
        {support && <><span aria-hidden>·</span><Link to={blogHref.support()}>문의하기</Link></>}
      </nav>
      <p>{site.serviceIntro}</p>
      <p>
        © 2026 {site.operatorName}
        {site.contactEmail ? <> · 문의 <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a></> : null}
      </p>
    </footer>
  );
}

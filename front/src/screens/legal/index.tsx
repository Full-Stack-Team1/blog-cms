// 이용약관(/terms)과 개인정보 처리방침(/privacy). One plain reading page each, with the same footer as the sign-in screen.
import { Link } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";
import { LegalFooter } from "./legal-footer";
import { TERMS, privacyDoc, type LegalDoc } from "./content";
import { useSiteSettings } from "@/utils/site-settings";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <div className="lgl">
      <header className="lgl-head">
        <Link className="lg-brand lgl-brand" to={blogHref.feed}><BrandMark className="lg-logo" />{LOGO_WORD}</Link>
      </header>
      <main className="lgl-main">
        <h1 className="lgl-title">{doc.title}</h1>
        <p className="lgl-meta">시행일 {doc.effective}</p>
        <p className="lgl-intro">{doc.intro}</p>
        {doc.sections.map((s) => (
          <section key={s.heading} className="lgl-section">
            <h2>{s.heading}</h2>
            <ul>{s.items.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
      </main>
      <LegalFooter />
    </div>
  );
}

export const TermsScreen = () => <LegalPage doc={TERMS} />;
/** 머리말·9조(보호책임자·문의처)는 운영자 [사이트 정보] 값. */
export function PrivacyScreen() {
  return <LegalPage doc={privacyDoc(useSiteSettings())} />;
}

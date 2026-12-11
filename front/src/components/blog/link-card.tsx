// 링크 카드 (oglink, button_action.md 2-7, #342): the server-read title · description · picture · site of an address.
// The same card in the editor, its preview and the post page; it opens the address in a new tab.
import { Link2 } from "lucide-react";
import { icon } from "@/ui/theme";

export type LinkCardData = { url: string; title?: string | null; description?: string | null; image?: string | null; siteName?: string | null };

const host = (url: string) => { try { return new URL(url).host; } catch { return url; } };

export function LinkCard({ link, live = true }: { link: LinkCardData; live?: boolean }) {
  const body = (
    <>
      {link.image ? <img className="bl-link-card-image" src={link.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="bl-link-card-image is-empty" aria-hidden><Link2 size={icon.xl} /></span>}
      <span className="bl-link-card-text">
        <b>{link.title || host(link.url)}</b>
        {link.description && <span className="bl-link-card-desc">{link.description}</span>}
        <small>{link.siteName || host(link.url)}</small>
      </span>
    </>
  );
  return live
    ? <a className="bl-link-card" href={link.url} target="_blank" rel="noopener noreferrer nofollow">{body}</a>
    : <div className="bl-link-card">{body}</div>;
}

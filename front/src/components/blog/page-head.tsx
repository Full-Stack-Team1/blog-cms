// Top bar of phone sub-pages (photo mine 7·8): ←, centred title, a slot for buttons on the right. Wide screens show only a big title.
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME } from "@/dummy/blog";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";

export function PageHead({ title, right, back = blogHref.blog(ME) }: { title: string; right?: ReactNode; back?: string }) {
  const { phone } = useBlogCtx();
  if (!phone) return <header className="bl-wide-subhead"><h1>{title}</h1>{right}</header>;
  return (
    <header className="bl-subhead">
      <button type="button" className="bl-top-icon" aria-label="뒤로" onClick={() => history.length > 1 ? history.back() : location.assign(back)}><ChevronLeft size={icon.xl} aria-hidden /></button>
      <h1>{title}</h1>
      <span className="bl-subhead-right">{right}</span>
    </header>
  );
}

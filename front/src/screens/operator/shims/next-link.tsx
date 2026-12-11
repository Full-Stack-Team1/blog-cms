// react-router 링크
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";

// next/link on top of react-router for the copied Op screens (#128).
type Href = string | { pathname?: string; query?: Record<string, string> };

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  children?: ReactNode;
  href: Href;
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
};

const toPath = (href: Href) =>
  typeof href === "string"
    ? href
    : `${href.pathname ?? ""}${href.query ? `?${new URLSearchParams(href.query)}` : ""}`;

export default function Link({ href, prefetch: _prefetch, replace, scroll: _scroll, ...rest }: Props) {
  const to = toPath(href);
  if (/^(https?:|mailto:|tel:)/.test(to)) {
    return <a href={to} {...rest} />;
  }
  return <RouterLink replace={replace} to={to} {...rest} />;
}

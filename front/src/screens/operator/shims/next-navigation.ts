// react-router 훅
import { useMemo } from "react";
import { useLocation, useNavigate, useParams as useRouterParams } from "react-router-dom";

// next/navigation on top of react-router for the copied Op screens (#128).
export const useRouter = () => {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      back: () => navigate(-1),
      forward: () => navigate(1),
      prefetch: () => undefined,
      push: (href: string) => navigate(href),
      refresh: () => undefined,
      replace: (href: string) => navigate(href, { replace: true }),
    }),
    [navigate],
  );
};

export const usePathname = () => useLocation().pathname;

export const useSearchParams = () => {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
};

export const useParams = useRouterParams;

/** Thrown by notFound()/redirect() as in Next; components/page-boundary.tsx follows a redirect. */
export class NavigationSignal extends Error {
  constructor(readonly href?: string) {
    super(href ? `redirect ${href}` : "not found");
  }
}

export const notFound = (): never => {
  throw new NavigationSignal();
};

export const redirect = (href: string): never => {
  throw new NavigationSignal(href);
};

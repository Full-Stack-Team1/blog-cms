// 운영자 모드 (/moderator/…, #128, docs/operator-design.md): the imported operator console's screens, front only,
// in Tailwind + shadcn/ui (team rule 1) on this blog's theme tokens. There is no operator server yet, so every list
// comes back empty (shims/fake-data.ts).
// 블로그 로그인의 관리자 계정(utils/operator.ts isOperator)만 연다.
// 다른 계정은 블로그 홈으로, 로그인 안 했으면 app.tsx SignedIn이 로그인 화면으로 보낸다.
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { ModeratorShell } from "@/screens/operator/console/web/components/op/persona-nav";
import { ModProvider } from "@/screens/operator/console/web/components/op/screens/moderator-context";
import { isOperator } from "@/utils/operator";
import { blogHref } from "@/utils/blog-routes";
import { consoleRoutes } from "./console-routes";
import { OperatorHeader } from "./components/operator-header";
import { PageBoundary } from "./components/page-boundary";
import { OLD_OPERATOR_PATHS } from "./navigation";

// 옛 주소(/moderator/jobs/3/edit …)로 들어오면 새 주소(/moderator/posts/3/edit)로 보낸다(설계서 7장).
function OldPath({ to }: { to: string }) {
  const rest = useParams()["*"];
  const { search } = useLocation();
  return <Navigate replace to={`${blogHref.operator}/${to}${rest ? `/${rest}` : ""}${search}`} />;
}

export default function OperatorApp() {
  if (!isOperator()) return <Navigate replace to={blogHref.feed} />;
  return (
    <div className="op-root">
      <OperatorHeader />
      <main className="mx-auto flex w-full max-w-op-content flex-col gap-6 px-5 py-8 md:px-6">
        <PageBoundary source="app/moderator/layout.tsx" title="운영자 콘솔">
          <ModProvider>
            <ModeratorShell>
              <Routes>
                {consoleRoutes.map((route) => (
                  <Route element={route.element} key={route.path} path={route.path} />
                ))}
                {Object.entries(OLD_OPERATOR_PATHS).map(([old, to]) => (
                  <Route element={<OldPath to={to} />} key={old} path={`${old}/*`} />
                ))}
                <Route element={<Navigate replace to={blogHref.operator} />} path="*" />
              </Routes>
            </ModeratorShell>
          </ModProvider>
        </PageBoundary>
      </main>
      <Toaster />
    </div>
  );
}

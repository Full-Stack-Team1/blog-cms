// 운영자 모드 (/moderator/…, #128, docs/operator-design.md). 처음엔 가져온 운영자 콘솔 화면이었고, 지금은 모든 화면을 블로그에 맞게
// 새로 써서 서버 /api/admin/…에 붙였다(가져온 코드는 #436에서 모두 지웠다). Tailwind + shadcn/ui(팀 규칙 1), 블로그 테마 토큰.
// 블로그 로그인의 관리자 계정(utils/operator.ts isOperator)만 연다.
// 다른 계정은 블로그 홈으로, 로그인 안 했으면 app.tsx SignedIn이 로그인 화면으로 보낸다.
import "@/styles/tailwind.css";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { MANAGER_PATHS, isOperator, staffLevel } from "@/utils/operator";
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
  const { pathname } = useLocation();
  if (!isOperator()) return <Navigate replace to={blogHref.feed} />;
  // 매니저(#477)는 사용자 관리만: 다른 운영자 화면 주소로 오면 사용자 관리로 보낸다.
  if (staffLevel() === "manager" && !MANAGER_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return <Navigate replace to={MANAGER_PATHS[0]} />;
  }
  return (
    <div className="op-root">
      <OperatorHeader />
      <main className="mx-auto flex w-full max-w-op-content flex-col gap-6 px-5 py-8 md:px-6">
        <PageBoundary source="app/moderator/layout.tsx" title="운영자 콘솔">
          {/* 가져온 코드의 ModeratorShell·ModProvider(구인 검수 큐 요약·일괄 처리 막대)는 뺐다(#436). */}
          <div className="mx-auto flex min-h-0 w-full flex-1 flex-col">
              <Routes>
                {consoleRoutes.map((route) => (
                  <Route element={route.element} key={route.path} path={route.path} />
                ))}
                {Object.entries(OLD_OPERATOR_PATHS).map(([old, to]) => (
                  <Route element={<OldPath to={to} />} key={old} path={`${old}/*`} />
                ))}
                <Route element={<Navigate replace to={blogHref.operator} />} path="*" />
              </Routes>
          </div>
        </PageBoundary>
      </main>
      <Toaster />
    </div>
  );
}

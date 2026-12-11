// 운영자 콘솔 위 숫자 3칸(운영 홈·사이트 정보 말고 모든 운영자 화면): 신고 대기 · 운영자가 숨긴 글 · 오늘 새 글.
// 서버 GET /api/admin/posts/summary(utils/admin-posts.ts). 못 읽으면 "–".
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { Route } from "@/screens/operator/shims/next";
import { StatGroup } from "@/screens/operator/console/web/components/op/ds";
import { type AdminPostSummary, loadAdminPostSummary } from "@/utils/admin-posts";

export function OperatorSummary() {
  const [summary, setSummary] = useState<AdminPostSummary | null>(null);
  // 화면을 옮길 때마다(예: 글을 숨긴 뒤) 다시 센다.
  const { pathname, search } = useLocation();
  useEffect(() => {
    let on = true;
    void loadAdminPostSummary().then((s) => on && setSummary(s));
    return () => {
      on = false;
    };
  }, [pathname, search]);
  const value = (n: number | undefined) => (n === undefined ? "–" : n);

  return (
    <div className="flex flex-col gap-3.5 px-6 pt-3 pb-3">
      <h1 className="m-0 px-1 font-extrabold text-2xl text-foreground">운영자 콘솔</h1>
      <div className="px-1">
        <StatGroup
          items={[
            { href: "/moderator/reports" as Route, label: "신고 대기", value: value(summary?.openReports), tone: summary?.openReports ? "danger" : "default" },
            { href: "/moderator/posts?tab=locked" as Route, label: "운영자가 숨긴 글", value: value(summary?.lockedPosts) },
            { href: "/moderator/posts" as Route, label: "오늘 새 글", value: value(summary?.todayPosts) },
          ]}
        />
      </div>
    </div>
  );
}

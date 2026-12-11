// 블로그 홈 맨 위 한 줄 소식 (#434, button_action.md 8-10): blog's issue의 고정 글(없으면 최신 글). 소식이 없으면 그리지 않는다.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Pin } from "lucide-react";
import { icon } from "@/ui/theme";
import { blogHref } from "@/utils/blog-routes";
import { type IssueSummary, loadIssues } from "@/utils/issues";

export function PortalIssueLine() {
  const [issue, setIssue] = useState<IssueSummary | null>(null);
  useEffect(() => {
    let live = true;
    // 목록 첫 줄이 고정 글(서버가 고정 글을 먼저 준다), 없으면 최신 글.
    void loadIssues(1).then((r) => { if (live && r.ok) setIssue(r.data.items[0] ?? null); });
    return () => { live = false; };
  }, []);
  if (!issue) return null;
  return (
    <Link className="bp-issue-line" to={blogHref.issue(issue.id)}>
      <em>blog&apos;s issue</em>
      {issue.pinned && <Pin size={icon.sm} aria-label="고정" />}
      <span>{issue.title}</span>
      <ChevronRight size={icon.sm} aria-hidden />
    </Link>
  );
}

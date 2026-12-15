// 블로그 홈 맨 위 한 줄 소식 (#434, button_action.md 8-10): 레지스트로 소식의 고정 글(없으면 최신 글). 소식이 없으면 그리지 않는다.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Pin } from "lucide-react";
import { icon } from "@/ui/theme";
import { blogHref } from "@/utils/blog-routes";
import { type IssueSummary, knownHomeIssue, loadHomeIssue } from "@/utils/issues";
import { ISSUE_TITLE } from "@/utils/brand";

export function PortalIssueLine() {
  // 첫 화면 전에 받아 둔 줄로 바로 그리고(#456), 열 때마다 새로 받아 바뀐 소식을 반영한다.
  const [issue, setIssue] = useState<IssueSummary | null>(() => knownHomeIssue() ?? null);
  useEffect(() => {
    let live = true;
    // 목록 첫 줄이 고정 글(서버가 고정 글을 먼저 준다), 없으면 최신 글.
    void loadHomeIssue().then((found) => { if (live) setIssue(found); });
    return () => { live = false; };
  }, []);
  if (!issue) return null;
  return (
    <Link className="bp-issue-line" to={blogHref.issue(issue.id)}>
      <em>{ISSUE_TITLE}</em>
      {issue.pinned && <Pin size={icon.sm} aria-label="고정" />}
      <span>{issue.title}</span>
      <ChevronRight size={icon.sm} aria-hidden />
    </Link>
  );
}

// 게시물·댓글·메시지 신고를 탭으로 나눠 보는 목록.
// 탭은 전체 · 게시물 · 댓글(문장 의견 포함) · 메시지(대화방 신고 포함), 상태(처리 전·조치함·기각함)로 한 번 더 거른다. 행을 누르면 신고 상세에서
// 신고된 내용을 보고 기각하거나 조치한다. `?user=<id>`가 붙으면 그 회원이 신고당한 것만 보여 준다(사용자 상세에서 들어올 때).
// 서버 /api/admin/reports(utils/admin-reports.ts), 로컬 로그인 모드는 더미 신고.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { dotDateTime } from "@/utils/blog-view";
import { REPORT_REASON_LABELS, URGENT_REPORT_REASONS } from "@/utils/report-reasons";
import {
  REPORT_KIND_TABS,
  REPORT_STATUS_FILTERS,
  REPORT_STATUS_LABEL,
  TARGET_BADGE,
  type AdminReport,
  type ReportKindTab,
  type ReportStatusFilter,
  loadAdminReports,
} from "@/utils/admin-reports";

const isKind = (v: string | null): v is ReportKindTab => REPORT_KIND_TABS.some((t) => t.value === v);
const isStatus = (v: string | null): v is ReportStatusFilter => REPORT_STATUS_FILTERS.some((t) => t.value === v);

function ReportRow({ report }: { report: AdminReport }) {
  const urgent = report.status === "pending" && URGENT_REPORT_REASONS.has(report.reason);
  return (
    <li className="border-b last:border-b-0">
      <Link className="flex flex-col gap-1 px-4 py-3 hover:bg-muted/50 md:flex-row md:items-center md:gap-4" to={`/moderator/reports/${report.id}`}>
        <div className="flex shrink-0 items-center gap-2 md:w-36">
          <Badge variant="outline">{TARGET_BADGE[report.targetType]}</Badge>
          <Badge variant={report.status === "pending" ? (urgent ? "destructive" : "default") : "secondary"}>{REPORT_STATUS_LABEL[report.status]}</Badge>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-sm">
            {report.preview ?? (report.targetType === "dm_room" ? "대화방 전체" : "지워진 내용")}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-muted-foreground text-xs">
            <span className={urgent ? "font-semibold text-destructive" : undefined}>{REPORT_REASON_LABELS[report.reason]}</span>
            <span aria-hidden>·</span>
            <span>신고당한 회원 {report.ownerName ?? "알 수 없음"}</span>
            <span aria-hidden>·</span>
            <span>신고한 회원 {report.reporterName ?? "알 수 없음"}</span>
          </p>
        </div>
        <time className="shrink-0 text-muted-foreground text-xs" dateTime={report.createdAt}>
          {dotDateTime(report.createdAt)}
        </time>
      </Link>
    </li>
  );
}

export default function ModeratorReportsPage() {
  const [params, setParams] = useSearchParams();
  const kind: ReportKindTab = isKind(params.get("kind")) ? (params.get("kind") as ReportKindTab) : "all";
  const status: ReportStatusFilter = isStatus(params.get("status")) ? (params.get("status") as ReportStatusFilter) : "all";
  const user = params.get("user");
  const key = `${kind}|${status}|${user ?? ""}`;
  const [result, setResult] = useState<{ key: string; items: AdminReport[]; next: string | null; error: string | null } | null>(null);
  const [more, setMore] = useState(false);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let on = true;
    void loadAdminReports(kind, status, user, null).then((r) => {
      if (on) setResult({ key, items: r.ok ? r.data : [], next: r.ok ? r.nextCursor ?? null : null, error: r.ok ? null : r.error });
    });
    return () => {
      on = false;
    };
  }, [kind, status, user, key, again]);

  const go = (next: { kind?: ReportKindTab; status?: ReportStatusFilter; user?: string | null }) => {
    const k = next.kind ?? kind;
    const s = next.status ?? status;
    const u = next.user === undefined ? user : next.user;
    setParams({ ...(k === "all" ? {} : { kind: k }), ...(s === "all" ? {} : { status: s }), ...(u ? { user: u } : {}) });
  };
  const loadMore = async () => {
    if (!result?.next) return;
    setMore(true);
    const r = await loadAdminReports(kind, status, user, result.next);
    setMore(false);
    if (r.ok) setResult((cur) => (cur ? { ...cur, items: [...cur.items, ...r.data], next: r.nextCursor ?? null } : cur));
  };

  const loading = result?.key !== key;
  const items = loading ? [] : result?.items ?? [];
  const tabLabel = REPORT_KIND_TABS.find((t) => t.value === kind)?.label ?? "전체";

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">신고</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          회원이 신고한 게시물·댓글·문장 의견·메시지를 봅니다. 신고를 눌러 내용을 확인하고 기각하거나 조치하세요. 조치하면 글은 숨겨지고, 댓글과 문장
          의견은 지워지고, 메시지는 그 대화방이 막힙니다. 신고한 사람은 상대에게 알려지지 않아요.
        </p>
      </div>

      {user ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">이 회원이 신고당한 것만 보는 중</Badge>
          <Button onClick={() => go({ user: null })} size="sm" variant="ghost">
            필터 해제
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Tabs onValueChange={(v) => go({ kind: v as ReportKindTab })} value={kind}>
          <TabsList>
            {REPORT_KIND_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <select
          aria-label="처리 상태"
          className="rounded-md border bg-background px-3 py-1.5 text-sm leading-normal"
          onChange={(e) => go({ status: e.target.value as ReportStatusFilter })}
          value={status}
        >
          {REPORT_STATUS_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
      ) : result?.error ? (
        <LoadFailed error={result.error} onRetry={() => setAgain((n) => n + 1)} title="신고 목록을 불러오지 못했어요" />
      ) : items.length === 0 ? (
        <EmptyState description={`${tabLabel} 신고 중 이 상태에 해당하는 신고가 없어요.`} title="표시할 신고가 없어요" />
      ) : (
        <>
          <p className="text-muted-foreground text-xs">
            신고 {items.length}건{result?.next ? " 이상" : ""}
          </p>
          <ul aria-label="신고 목록" className="m-0 list-none rounded-xl border bg-card p-0">
            {items.map((r) => (
              <ReportRow key={r.id} report={r} />
            ))}
          </ul>
          {result?.next ? (
            <Button className="self-center" disabled={more} onClick={() => void loadMore()} size="sm" variant="outline">
              {more ? "불러오는 중…" : "더 보기"}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

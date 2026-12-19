// 예약 발행. 회원들이 예약 발행을 걸어 둔 모든 글을 예약 시각이 가까운 것부터 본다.
// 글을 누르면 상세(본문)로 가고, 앞의 체크로 여러 글을 골라 [예약 발행 취소]를 누르면 사유(필수)를 적고 운영자가 취소한다.
// 취소한 글은 작성자의 임시저장으로 남고, 사유는 기록과 작성자 쪽지로 남는다. 서버 /api/admin/posts/scheduled(utils/admin-scheduled.ts),
// 로컬 로그인 모드는 더미 예약 글.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { dotDateTime } from "@/utils/blog-view";
import { SCHEDULED_VISIBILITY_LABEL, type AdminScheduledPage, loadScheduledPosts, untilText } from "@/utils/admin-scheduled";
import { CancelScheduleDialog } from "./cancel-schedule-dialog";

export default function ModeratorScheduledPage() {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ page: number; data: AdminScheduledPage | null; error: string | null } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [canceling, setCanceling] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    void loadScheduledPosts(page).then((r) => {
      if (on) setResult({ page, data: r.ok ? r.data : null, error: r.ok ? null : r.error });
    });
    return () => {
      on = false;
    };
  }, [page, version]);

  const loading = result?.page !== page;
  const items = loading ? [] : result?.data?.items ?? [];
  const total = result?.data?.total ?? 0;
  const pages = result?.data ? Math.max(1, Math.ceil(total / result.data.pageSize)) : 1;
  const allPicked = items.length > 0 && items.every((p) => picked.has(p.id));
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(items.map((p) => p.id)));
  const chosen = items.filter((p) => picked.has(p.id));

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">예약 발행</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          회원들이 예약 발행을 걸어 둔 글이에요. 예약 시각이 가까운 것부터 보여요. 글을 눌러 내용을 확인하고, 운영정책에 맞지 않는 글은
          골라서 예약을 취소하세요. 취소할 때는 사유를 꼭 적어야 하고, 작성자에게 그 사유로 쪽지가 가요.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="secondary">예약된 글 {total}개</Badge>
        <span className="text-muted-foreground text-xs">{picked.size > 0 ? `${picked.size}개 고름` : "취소할 글을 골라 주세요"}</span>
        <Button className="ml-auto" disabled={picked.size === 0} onClick={() => setCanceling(true)} size="sm" variant="destructive">
          예약 발행 취소{picked.size > 0 ? ` (${picked.size})` : ""}
        </Button>
      </div>
      {done ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{done}</p> : null}

      {loading ? (
        <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
      ) : result?.error ? (
        <LoadFailed error={result.error} onRetry={() => setVersion((n) => n + 1)} title="예약 글을 불러오지 못했어요" />
      ) : items.length === 0 ? (
        <EmptyState description="지금 예약 발행이 걸린 글이 없어요." title="예약된 글이 없어요" />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 text-center">
                  <div className="flex justify-center">
                    <Checkbox aria-label="이 쪽 전체 선택" checked={allPicked} onCheckedChange={toggleAll} />
                  </div>
                </TableHead>
                <TableHead>글</TableHead>
                <TableHead className="hidden md:table-cell">작성자</TableHead>
                <TableHead className="hidden md:table-cell">공개 범위</TableHead>
                <TableHead>예약 시각</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((p) => (
                <TableRow data-state={picked.has(p.id) ? "selected" : undefined} key={p.id}>
                  <TableCell className="text-center">
                    <div className="flex justify-center">
                      <Checkbox aria-label={`${p.title || "제목 없음"} 선택`} checked={picked.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                    </div>
                  </TableCell>
                  <TableCell className="max-w-0 md:max-w-none">
                    <Link className="block truncate font-semibold text-sm hover:underline" to={`/moderator/scheduled/${encodeURIComponent(p.id)}`}>
                      {p.title || "제목 없음"}
                    </Link>
                    <p className="m-0 mt-0.5 truncate text-muted-foreground text-xs">
                      <span className="md:hidden">{p.authorName ?? "알 수 없는 회원"} · {SCHEDULED_VISIBILITY_LABEL[p.visibility]} · </span>
                      {p.categoryName ?? "카테고리 없음"}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Link className="text-sm hover:underline" to={`/moderator/users/${encodeURIComponent(p.authorId)}`}>
                      {p.authorName ?? "알 수 없는 회원"}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Badge variant="outline">{SCHEDULED_VISIBILITY_LABEL[p.visibility]}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <time className="block text-sm" dateTime={p.publishAt}>{dotDateTime(p.publishAt)}</time>
                    <span className="text-muted-foreground text-xs">{untilText(p.publishAt)}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <Button disabled={page <= 1} onClick={() => setPage((n) => n - 1)} size="sm" variant="outline">이전</Button>
          <span className="text-sm">{page} / {pages}</span>
          <Button disabled={page >= pages} onClick={() => setPage((n) => n + 1)} size="sm" variant="outline">다음</Button>
        </div>
      ) : null}

      {canceling ? (
        <CancelScheduleDialog
          ids={chosen.map((p) => p.id)}
          onClose={() => setCanceling(false)}
          onDone={(canceled) => {
            setCanceling(false);
            setPicked(new Set());
            setDone(`글 ${canceled.length}개의 예약 발행을 취소했어요. 작성자에게 사유를 쪽지로 보냈어요.`);
            setVersion((v) => v + 1);
          }}
          titles={chosen.map((p) => p.title)}
        />
      ) : null}
    </div>
  );
}

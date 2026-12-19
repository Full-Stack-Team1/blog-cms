// 카테고리 (button_action.md 10-15, 팀장 2026-12-16). 모든 회원의 카테고리를 이름으로 모아 보고, 사유를 적어 지운다.
// 지워도 글은 남아 카테고리 없음이 되고, 작성자는 그 글을 처음 열 때 사유를 본다. 서버 /api/admin/categories(utils/admin-categories.ts).
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { type AdminCategories, type AdminCategory, isNewCategory, loadAdminCategories } from "@/utils/admin-categories";
import { supportTime } from "@/utils/support";
import { DeleteCategoryDialog } from "./delete-category-dialog";

const VIEWS = [["all", "전체"], ["new", "새로 추가"], ["removed", "삭제 기록"]] as const;

export default function ModeratorCategoriesPage() {
  const [data, setData] = useState<AdminCategories | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("all");
  const [q, setQ] = useState("");
  const [removing, setRemoving] = useState<AdminCategory | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const read = useCallback(() => {
    void loadAdminCategories().then((r) => { setError(r.ok ? null : r.error); if (r.ok) setData(r.data); });
  }, []);
  useEffect(read, [read]);

  const has = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  const items = (data?.items ?? []).filter((c) => has(c.name) && (view !== "new" || isNewCategory(c)));
  const removals = (data?.removals ?? []).filter((r) => has(r.name));
  const counts = { all: data?.items.length ?? 0, new: (data?.items ?? []).filter((c) => isNewCategory(c)).length, removed: data?.removals.length ?? 0 };
  const row = "flex items-center gap-3 rounded-xl border bg-card px-4 py-3";

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">카테고리</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          회원들이 함께 쓰는 카테고리예요. 같은 이름은 하나로 묶어요. 지워도 글은 사라지지 않고 카테고리 없음이 되며, 작성자는 그 글을 처음 열 때 삭제 사유를 봐요.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {VIEWS.map(([v, label]) => (
          <Button aria-pressed={view === v} key={v} onClick={() => setView(v)} size="sm" variant={view === v ? "default" : "outline"}>{label} {counts[v]}</Button>
        ))}
        <Input aria-label="카테고리 이름으로 찾기" className="ml-auto w-56" onChange={(e) => setQ(e.target.value)} placeholder="카테고리 이름" type="search" value={q} />
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}
      {error ? <LoadFailed error={error} onRetry={read} title="카테고리를 불러오지 못했어요" />
        : !data ? <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
        : view === "removed" ? (
          removals.length === 0 ? <EmptyState description="지운 카테고리가 없어요." title="기록 없음" /> : (
            <ul aria-label="삭제 기록" className="m-0 flex list-none flex-col gap-2 p-0">
              {removals.map((r) => (
                <li className={row} key={r.id}>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 break-words text-sm"><b>{r.name}</b> · 사유: {r.reason}</p>
                    <p className="m-0 mt-1 text-muted-foreground text-xs">{r.removedByName ?? "알 수 없는 회원"}가 지움 · {supportTime(r.removedAt)} · 글 {r.postCount}개가 카테고리 없음이 됨</p>
                  </div>
                </li>
              ))}
            </ul>
          )
        )
        : items.length === 0 ? <EmptyState description={q.trim() ? `"${q.trim()}"에 맞는 카테고리가 없어요.` : "아직 없어요."} title="카테고리 없음" />
        : (
          <ul aria-label="카테고리 목록" className="m-0 flex list-none flex-col gap-2 p-0">
            {items.map((c) => (
              <li className={row} key={c.name}>
                <div className="min-w-0 flex-1">
                  <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
                    <b className="min-w-0 break-words">{c.name}</b>
                    {isNewCategory(c) ? <Badge variant="secondary">새로 추가</Badge> : null}
                  </p>
                  <p className="m-0 mt-1 text-muted-foreground text-xs">글 {c.postCount}개 · 블로그 {c.blogCount}곳 · {c.createdByName ?? "알 수 없는 회원"}가 처음 만듦 · {supportTime(c.createdAt)}</p>
                </div>
                <Button aria-label={`${c.name} 지우기`} onClick={() => setRemoving(c)} size="sm" variant="destructive">지우기</Button>
              </li>
            ))}
          </ul>
        )}
      {removing && (
        <DeleteCategoryDialog
          category={removing}
          key={removing.name}
          onClose={() => setRemoving(null)}
          onDone={(n) => { setStatus(`‘${removing.name}’ 카테고리를 지웠어요. 글 ${n}개가 카테고리 없음이 됐어요.`); setRemoving(null); read(); }}
        />
      )}
    </div>
  );
}

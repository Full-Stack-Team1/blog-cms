// 댓글 관리 (#436, button_action.md 10-10). 사이트 전체 댓글·방명록을 최신순으로 보고, 찾고, 운영자가 지우거나 되살린다.
// 가져온 코드의 "리뷰 관리"(구인 리뷰)를 지우고 새로 썼다. 서버 /api/admin/comments(utils/admin-moderation.ts).
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { blogHref } from "@/utils/blog-routes";
import { supportTime } from "@/utils/support";
import { type AdminCommentItem, type AdminCommentKind, type AdminCommentPage, type AdminCommentState, changeAdminComment, loadAdminComments } from "@/utils/admin-moderation";

const KINDS: [AdminCommentKind, string][] = [["comment", "댓글"], ["guestbook", "방명록"]];
const STATES: [AdminCommentState, string][] = [["live", "보이는 글"], ["deleted", "지운 글"]];

export default function ModeratorCommentsPage() {
  const [kind, setKind] = useState<AdminCommentKind>("comment");
  const [state, setState] = useState<AdminCommentState>("live");
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminCommentPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const read = useCallback(() => {
    void loadAdminComments(kind, state, q, page).then((r) => { setError(r.ok ? null : r.error); setData(r.ok ? r.data : null); });
  }, [kind, state, q, page]);
  useEffect(read, [read]);

  const search = (e: FormEvent) => { e.preventDefault(); setQ(draft.trim()); setPage(1); };
  const change = (item: AdminCommentItem, action: "delete" | "restore") => {
    void changeAdminComment(item, action).then((r) => {
      setStatus(r.ok ? (action === "delete" ? "지웠어요. 지운 글에서 되살릴 수 있어요." : "되살렸어요.") : r.error);
      read();
    });
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">댓글 관리</h2>
        <p className="mt-1 text-muted-foreground text-xs">사이트 전체의 댓글과 방명록이에요. 운영자가 지운 글은 블로그 주인의 휴지통에도 보여요.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map(([k, label]) => (
          <Button aria-pressed={kind === k} key={k} onClick={() => { setKind(k); setPage(1); }} size="sm" variant={kind === k ? "default" : "outline"}>{label}</Button>
        ))}
        <span aria-hidden className="mx-1 text-muted-foreground">|</span>
        {STATES.map(([s, label]) => (
          <Button aria-pressed={state === s} key={s} onClick={() => { setState(s); setPage(1); }} size="sm" variant={state === s ? "secondary" : "ghost"}>{label}</Button>
        ))}
        <form className="ml-auto flex gap-2" onSubmit={search} role="search">
          <Input aria-label="내용이나 작성자로 찾기" className="w-56" maxLength={50} onChange={(e) => setDraft(e.target.value)} placeholder="내용·작성자" value={draft} />
          <Button size="sm" type="submit" variant="outline">찾기</Button>
        </form>
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}
      {error ? <LoadFailed error={error} onRetry={read} title="목록을 불러오지 못했어요" />
        : !data ? <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
        : data.items.length === 0 ? <EmptyState description={q ? `"${q}"에 맞는 글이 없어요.` : "아직 없어요."} title="글 없음" />
        : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={kind === "comment" ? "댓글 목록" : "방명록 목록"}>
            {data.items.map((c) => (
              <li className="flex items-start gap-3 rounded-xl border bg-card px-4 py-3" key={c.id}>
                <div className="min-w-0 flex-1">
                  <p className="m-0 flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
                    <b className="text-foreground">{c.authorName ?? "알 수 없는 회원"}</b>
                    <span>{supportTime(c.createdAt)}</span>
                    {c.kind === "comment"
                      ? <Link className="underline" to={blogHref.post(c.targetId)}>{c.targetName || "(제목 없음)"}</Link>
                      : <Link className="underline" to={blogHref.guestbook(c.targetId)}>{c.targetName ?? "블로그"}의 방명록</Link>}
                    {c.deletedAt ? <Badge variant="secondary">{c.deletedByName ?? "누군가"}가 지움</Badge> : null}
                  </p>
                  <p className="m-0 mt-1 whitespace-pre-wrap break-words text-sm">{c.text}</p>
                </div>
                {c.deletedAt
                  ? <Button onClick={() => change(c, "restore")} size="sm" variant="outline">되살리기</Button>
                  : <Button onClick={() => change(c, "delete")} size="sm" variant="destructive">지우기</Button>}
              </li>
            ))}
          </ul>
        )}
      {pages > 1 && (
        <div className="flex justify-center gap-1">
          {Array.from({ length: pages }, (_, n) => (
            <Button aria-current={n + 1 === page ? "page" : undefined} key={n} onClick={() => setPage(n + 1)} size="sm" variant={n + 1 === page ? "default" : "ghost"}>{n + 1}</Button>
          ))}
        </div>
      )}
    </div>
  );
}

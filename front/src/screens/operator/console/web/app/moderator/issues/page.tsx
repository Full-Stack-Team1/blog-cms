// 레지스트로 소식 관리 (#433, button_action.md 10-7). 운영자만 블로그 소식을 쓰고·고치고·지운다. 글마다 댓글 허용을 정한다
// (Bambi-app 공지사항 게시판 규칙). [위에 고정]한 글은 목록 맨 위와 블로그 홈 맨 위 한 줄 소식에 나온다(#434). 서버 /api/admin/issues(utils/issues.ts). 회원 화면은 /blog/issue.
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { blogHref } from "@/utils/blog-routes";
import {
  ISSUE_BODY_MAX, ISSUE_TITLE_MAX, type IssuePage, deleteIssue, issueDate, loadAdminIssues, loadIssue, saveIssue,
} from "@/utils/issues";
import { ISSUE_TITLE } from "@/utils/brand";

const EMPTY = { title: "", body: "", commentsAllowed: true, pinned: false };

export default function ModeratorIssuesPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<IssuePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(() => {
    void loadAdminIssues(page).then((r) => {
      setError(r.ok ? null : r.error);
      setData(r.ok ? r.data : null);
    });
  }, [page]);
  useEffect(reload, [reload]);

  const startNew = () => { setEditing(null); setForm(EMPTY); setStatus(null); };
  const startEdit = (id: string) => {
    setStatus(null);
    void loadIssue(id).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setEditing(id);
      setForm({ title: r.data.title, body: r.data.body, commentsAllowed: r.data.commentsAllowed, pinned: r.data.pinned });
    });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    void saveIssue(editing, form).then((r) => {
      setSaving(false);
      if (!r.ok) { setStatus(r.error); return; }
      setStatus(editing ? "저장했어요." : "올렸어요.");
      setEditing(r.data.id);
      reload();
    });
  };
  const remove = (id: string) => {
    if (!window.confirm("이 글을 지울까요? 댓글도 함께 안 보여요.")) return;
    void deleteIssue(id).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setStatus("지웠어요.");
      if (editing === id) startNew();
      reload();
    });
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-5 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold text-xl">{ISSUE_TITLE}</h2>
          <p className="mt-1 text-muted-foreground text-xs">블로그 개선·새 서비스·업데이트 소식을 올려요. 회원은 읽기만 하고, 댓글을 허용한 글에만 댓글을 달 수 있어요.</p>
        </div>
        <Button onClick={startNew} size="sm" variant="outline">새 글</Button>
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}

      <form aria-label={editing ? "소식 고치기" : "새 소식"} className="flex flex-col gap-3 rounded-xl border bg-card p-4" onSubmit={submit}>
        <h3 className="m-0 font-bold text-sm">{editing ? "글 고치기" : "새 글"}</h3>
        <Input aria-label="제목" maxLength={ISSUE_TITLE_MAX} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="제목 (100자까지)" value={form.title} />
        <Textarea aria-label="본문" className="min-h-40" maxLength={ISSUE_BODY_MAX} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="무엇이 바뀌었는지 적어 주세요. 줄바꿈은 그대로 보여요." value={form.body} />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex shrink-0 flex-row items-center gap-2 whitespace-nowrap text-sm">
            <Switch aria-label="댓글 허용" checked={form.commentsAllowed} onCheckedChange={(on) => setForm({ ...form, commentsAllowed: on })} />
            댓글 허용
          </label>
          <span className="text-muted-foreground text-xs">끄면 회원이 댓글을 달 수 없어요(이미 달린 댓글은 남아요).</span>
          <label className="flex shrink-0 flex-row items-center gap-2 whitespace-nowrap text-sm">
            <Switch aria-label="위에 고정" checked={form.pinned} onCheckedChange={(on) => setForm({ ...form, pinned: on })} />
            위에 고정
          </label>
          <div className="ml-auto flex gap-2">
            {editing ? <Link className="self-center text-sm underline" to={blogHref.issue(editing)}>회원 화면에서 보기</Link> : null}
            <Button disabled={saving || !form.title.trim() || !form.body.trim()} size="sm" type="submit">
              {saving ? "저장하는 중…" : editing ? "고친 내용 저장" : "올리기"}
            </Button>
          </div>
        </div>
      </form>

      <section aria-label="올린 소식" className="flex flex-col gap-2">
        <h3 className="m-0 font-bold text-sm">올린 소식 {data ? data.total : ""}</h3>
        {error ? <LoadFailed error={error} onRetry={reload} title="소식을 불러오지 못했어요" />
          : !data ? <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
          : data.items.length === 0 ? <EmptyState description="위에서 첫 소식을 올려 보세요." title="아직 올린 소식이 없어요" />
          : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {data.items.map((i) => (
                <li className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 ${editing === i.id ? "border-primary" : ""}`} key={i.id}>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate font-semibold text-sm">{i.pinned ? "📌 " : ""}{i.title}</p>
                    <p className="m-0 text-muted-foreground text-xs">{issueDate(i.createdAt)} · 댓글 {i.commentCount}개</p>
                  </div>
                  <Badge variant={i.commentsAllowed ? "secondary" : "outline"}>{i.commentsAllowed ? "댓글 허용" : "댓글 막음"}</Badge>
                  <Button aria-label={`${i.title} 수정`} onClick={() => startEdit(i.id)} size="sm" variant="outline">수정</Button>
                  <Button aria-label={`${i.title} 삭제`} onClick={() => remove(i.id)} size="sm" variant="ghost">삭제</Button>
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
      </section>
    </div>
  );
}

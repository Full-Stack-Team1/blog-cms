// 레지스트로 소식 (/blog/issue, /blog/issue/:id; #433, button_action.md 8-18): blog news an operator posts (공지 게시판 규칙).
// The list shows 10 a page, pinned posts first (#434) then newest; a post shows its text as written (line breaks kept) and, when the operator allowed it,
// members' comments: anyone signed in may add one, and remove their own (operators may remove any).
import { type FormEvent, useEffect, useState } from "react";
import { usePageParam } from "@/hooks/use-page-param";
import { Link } from "react-router-dom";
import { MessageCircle, Pin } from "lucide-react";
import { icon } from "@/ui/theme";
import { blogHref } from "@/utils/blog-routes";
import { isOperator } from "@/utils/operator";
import {
  ISSUE_COMMENT_MAX, type IssueDetail, type IssuePage, addIssueComment, deleteIssueComment, issueDate, loadIssue, loadIssues,
} from "@/utils/issues";
import { PageHead } from "@/components/blog/page-head";
import { ISSUE_TITLE } from "@/utils/brand";

export { ISSUE_TITLE };
const CLOSED = "이 글은 댓글을 받지 않아요.";

export function IssuePageScreen({ id }: { id: string | null }) {
  return id ? <IssuePost id={id} /> : <IssueList />;
}

function IssueList() {
  const [page, setPage] = usePageParam();
  const [data, setData] = useState<IssuePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void loadIssues(page).then((r) => {
      if (!on) return;
      setError(r.ok ? null : r.error);
      setData(r.ok ? r.data : null);
    });
    return () => { on = false; };
  }, [page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className="bl-subpage bi-page">
      <PageHead title={ISSUE_TITLE} back={blogHref.feed} />
      <p className="bi-lead">블로그를 어떻게 고쳤는지, 무엇이 새로 생겼는지 운영자가 알려 드려요.</p>
      {error ? <p className="bl-empty">{error}</p>
        : !data ? <p className="bl-empty">불러오는 중이에요…</p>
        : data.items.length === 0 ? <p className="bl-empty">아직 올라온 소식이 없어요.</p>
        : (
          <ul className="bi-list">
            {data.items.map((i) => (
              <li key={i.id}>
                <Link to={blogHref.issue(i.id)}>
                  <b>{i.pinned && <span className="bi-pin"><Pin size={icon.sm} aria-hidden />고정</span>}{i.title}</b>
                  <small>
                    운영자 · {issueDate(i.createdAt)} ·{" "}
                    {i.commentsAllowed ? <span className="bi-count"><MessageCircle size={icon.sm} aria-label="댓글" /> {i.commentCount}</span> : "댓글 막음"}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      {pages > 1 && (
        <nav className="bp-pages" aria-label="소식 페이지">
          {Array.from({ length: pages }, (_, n) => (
            <button key={n} type="button" aria-current={n + 1 === page ? "page" : undefined} onClick={() => setPage(n + 1)}>{n + 1}</button>
          ))}
        </nav>
      )}
    </div>
  );
}

function IssuePost({ id }: { id: string }) {
  const [issue, setIssue] = useState<IssueDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const operator = isOperator();
  useEffect(() => {
    let on = true;
    setIssue(null);
    void loadIssue(id).then((r) => {
      if (!on) return;
      setError(r.ok ? null : r.status === 404 ? "글을 찾을 수 없어요." : r.error);
      setIssue(r.ok ? r.data : null);
    });
    return () => { on = false; };
  }, [id]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!issue || !text.trim()) return;
    setSending(true);
    void addIssueComment(issue.id, text).then((r) => {
      setSending(false);
      if (!r.ok) { setStatus(r.error); return; }
      setIssue({ ...issue, comments: [...issue.comments, r.data] });
      setText("");
      setStatus(null);
    });
  };
  const remove = (commentId: string) => {
    if (!issue || !window.confirm("댓글을 지울까요?")) return;
    void deleteIssueComment(issue.id, commentId).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setIssue({ ...issue, comments: issue.comments.filter((c) => c.id !== commentId) });
    });
  };

  const back = <Link className="bl-outline is-small" to={blogHref.issue()}>목록으로</Link>;
  if (error) return (
    <div className="bl-subpage bi-page">
      <PageHead title={ISSUE_TITLE} back={blogHref.issue()} />
      <p className="bl-empty">{error}</p>
      <p className="bi-back">{back}</p>
    </div>
  );
  if (!issue) return <div className="bl-subpage bi-page"><PageHead title={ISSUE_TITLE} back={blogHref.issue()} /><p className="bl-empty">불러오는 중이에요…</p></div>;
  const edited = issue.updatedAt !== issue.createdAt;
  return (
    <div className="bl-subpage bi-page">
      <PageHead title={ISSUE_TITLE} back={blogHref.issue()} />
      <article className="bi-post">
        <h2>{issue.title}</h2>
        <p className="bi-meta">운영자 · {issueDate(issue.createdAt)}{edited ? " · 수정됨" : ""}</p>
        <div className="bi-body">{issue.body}</div>
      </article>
      <section className="bi-comments" aria-label="댓글">
        <h3>댓글 {issue.comments.length}</h3>
        {issue.comments.length > 0 && (
          <ul>
            {issue.comments.map((c) => (
              <li key={c.id}>
                <p className="bi-comment-head">
                  <b>{c.authorName ?? "알 수 없는 회원"}</b> <small>{issueDate(c.createdAt)}</small>
                  {(c.mine || operator) && <button type="button" className="bi-remove" onClick={() => remove(c.id)}>삭제</button>}
                </p>
                <p className="bi-comment-body">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
        {issue.commentsAllowed ? (
          <form className="bl-comment-form bi-form" onSubmit={send}>
            <input aria-label="댓글 입력" maxLength={ISSUE_COMMENT_MAX} placeholder="댓글을 남겨 주세요." value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" disabled={sending || !text.trim()}>등록</button>
          </form>
        ) : <p className="bi-closed">{CLOSED}</p>}
        {status && <p className="bi-status" role="status">{status}</p>}
      </section>
      <p className="bi-back">{back}</p>
    </div>
  );
}

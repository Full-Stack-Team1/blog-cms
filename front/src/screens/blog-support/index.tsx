// 문의하기 (/blog/support, /blog/support/:id; #435, button_action.md 8-19): 회원이 운영자에게 1:1로 묻는 곳.
// 목록(내 문의, 새 답변 표시)과 [새 문의], 대화(내 말 오른쪽, 운영자 왼쪽)와 답장 칸. 대화를 열어 둔 동안 10초마다 새 답을 확인한다.
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHead } from "@/components/blog/page-head";
import { blogHref } from "@/utils/blog-routes";
import {
  STATUS_LABELS, SUPPORT_BODY_MAX, SUPPORT_POLL_MS, SUPPORT_SUBJECT_MAX, type SupportThread, type SupportThreadDetail,
  loadMyThread, loadMyThreads, sendMyMessage, startThread, supportTime,
} from "@/utils/support";

export const SUPPORT_TITLE = "문의하기";
const CLOSED = "닫힌 문의예요. 새 문의를 남겨 주세요.";

export function SupportPageScreen({ id }: { id: string | null }) {
  return id ? <SupportThreadView id={id} /> : <SupportList />;
}

function NewThreadForm({ onCancel }: { onCancel: () => void }) {
  const navigate = useNavigate();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    void startThread(subject, body).then((r) => {
      setSending(false);
      if (!r.ok) { setError(r.error); return; }
      navigate(blogHref.support(r.data.id));
    });
  };
  return (
    <form className="bs-new" aria-label="새 문의" onSubmit={submit}>
      <input aria-label="문의 제목" maxLength={SUPPORT_SUBJECT_MAX} placeholder="제목" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <textarea aria-label="문의 내용" rows={6} maxLength={SUPPORT_BODY_MAX} placeholder="무엇이 궁금한지 적어 주세요. 운영자가 답해 드려요." value={body} onChange={(e) => setBody(e.target.value)} />
      {error && <p className="bs-error" role="alert">{error}</p>}
      <div className="bs-actions">
        <button type="button" className="bs-ghost" onClick={onCancel}>취소</button>
        <button type="submit" disabled={sending || !subject.trim() || !body.trim()}>{sending ? "보내는 중…" : "보내기"}</button>
      </div>
    </form>
  );
}

function SupportList() {
  const [items, setItems] = useState<SupportThread[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    let on = true;
    void loadMyThreads().then((r) => { if (on) { setError(r.ok ? null : r.error); setItems(r.ok ? r.data : []); } });
    return () => { on = false; };
  }, []);
  return (
    <div className="bl-subpage bs-page">
      <PageHead title={SUPPORT_TITLE} back={blogHref.feed} />
      <div className="bs-head">
        <p className="bs-lead">궁금한 점이나 불편한 점을 운영자에게 물어보세요.</p>
        {!writing && <button type="button" className="bs-primary" onClick={() => setWriting(true)}>새 문의</button>}
      </div>
      {writing && <NewThreadForm onCancel={() => setWriting(false)} />}
      {error ? <p className="bl-empty">{error}</p> : !items ? <p className="bl-empty">불러오는 중이에요…</p>
        : items.length === 0 ? <p className="bl-empty">아직 남긴 문의가 없어요.</p> : (
          <ul className="bs-list" aria-label="내 문의">
            {items.map((t) => (
              <li key={t.id}>
                <Link to={blogHref.support(t.id)}>
                  <b>{t.subject}</b>
                  <small>
                    <span className={`bs-status is-${t.status}`}>{STATUS_LABELS[t.status]}</span> · {supportTime(t.lastMessageAt)}
                    {t.unread && <em className="bs-new-badge">새 답변</em>}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

function SupportThreadView({ id }: { id: string }) {
  const [t, setT] = useState<SupportThreadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on = true;
    const read = () => void loadMyThread(id).then((r) => { if (on) { setError(r.ok ? null : r.error); if (r.ok) setT(r.data); } });
    read();
    const timer = setInterval(() => { if (document.visibilityState === "visible") read(); }, SUPPORT_POLL_MS);
    return () => { on = false; clearInterval(timer); };
  }, [id]);
  const count = t?.messages.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView?.({ block: "nearest" }); }, [count]);
  if (error && !t) return (
    <div className="bl-subpage bs-page"><PageHead title={SUPPORT_TITLE} back={blogHref.support()} /><p className="bl-empty">{error}</p></div>
  );
  if (!t) return <div className="bl-subpage bs-page"><PageHead title={SUPPORT_TITLE} back={blogHref.support()} /><p className="bl-empty">불러오는 중이에요…</p></div>;
  const send = (e: FormEvent) => {
    e.preventDefault();
    void sendMyMessage(id, text).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setStatus(null);
      setText("");
      setT({ ...t, status: "open", messages: [...t.messages, r.data] });
    });
  };
  return (
    <div className="bl-subpage bs-page">
      <PageHead title={SUPPORT_TITLE} back={blogHref.support()} />
      <header className="bs-thread-head">
        <h2>{t.subject}</h2>
        <span className={`bs-status is-${t.status}`}>{STATUS_LABELS[t.status]}</span>
      </header>
      <ol className="bs-chat" aria-label="문의 대화">
        {t.messages.map((m) => (
          <li key={m.id} className={m.fromStaff ? "is-staff" : "is-me"}>
            {m.fromStaff && <b>운영자</b>}
            <p>{m.body}</p>
            <small>{supportTime(m.createdAt)}</small>
          </li>
        ))}
      </ol>
      <div ref={end} />
      {t.status === "closed" ? (
        <div className="bs-closed">
          <p>{CLOSED}</p>
          {writing ? <NewThreadForm onCancel={() => setWriting(false)} /> : <button type="button" className="bs-primary" onClick={() => setWriting(true)}>새 문의</button>}
        </div>
      ) : (
        <form className="bl-comment-form bi-form" aria-label="답장" onSubmit={send}>
          <input aria-label="답장 입력" maxLength={SUPPORT_BODY_MAX} placeholder="더 궁금한 점을 적어 주세요." value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={!text.trim()}>보내기</button>
        </form>
      )}
      {status && <p className="bs-error" role="alert">{status}</p>}
    </div>
  );
}

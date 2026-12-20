// Opinions on one sentence with their replies (one level), and the form both use.
import { useRef, useState, type FormEvent } from "react";
import type { Opinion, OpinionThread } from "@/utils/post-opinions";
import { dotDateTime } from "@/utils/blog-view";

export type OpinionActions = { canWrite: boolean; onReply: (id: string, text: string) => Promise<string | null>; onDelete: (id: string) => void; onReport: (id: string) => void };
const TEXT_MAX = 1000;

export function OpinionForm({ label, first = false, onSend }: { label: string; first?: boolean; onSend: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const failed = await onSend(text.trim());
    setBusy(false);
    setError(failed);
    if (!failed) setText("");
    // The button switches off and drops the focus; without this Esc would no longer reach the box.
    field.current?.focus({ preventScroll: true });
  };
  return (
    <form className="bl-op-form" onSubmit={send}>
      <textarea ref={field} rows={2} maxLength={TEXT_MAX} value={text} data-first={first ? "" : undefined} aria-label={`${label} 쓰기`} placeholder={`${label}을 남겨 보세요.`} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="bl-chip is-on" disabled={busy || !text.trim()}>{busy ? "남기는 중" : "남기기"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function OpinionLine({ o, actions }: { o: Opinion; actions: OpinionActions }) {
  if (o.deleted) return <p className="bl-op-gone">삭제된 의견이에요.</p>;
  const name = o.author?.nickname ?? "알 수 없음";
  return (
    <>
      <p className="bl-op-who"><b>{name}</b><time dateTime={o.createdAt}>{dotDateTime(o.createdAt)}</time></p>
      <p className="bl-op-text">{o.text}</p>
      {o.canDelete && <button type="button" className="bl-op-link" aria-label={`${name} 의견 삭제`} onClick={() => actions.onDelete(o.id)}>삭제</button>}
      {o.canReport && <button type="button" className="bl-op-link" aria-label={`${name} 의견 신고`} onClick={() => actions.onReport(o.id)}>신고</button>}
    </>
  );
}

export function OpinionThreads({ threads, actions }: { threads: OpinionThread[]; actions: OpinionActions }) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  if (!threads.length) return null;
  return (
    <ul className="bl-op-list">
      {threads.map((t) => (
        <li key={t.id}>
          <OpinionLine o={t} actions={actions} />
          {actions.canWrite && !t.deleted && (
            <button type="button" className="bl-op-link" aria-expanded={replyTo === t.id} onClick={() => setReplyTo(replyTo === t.id ? null : t.id)}>답글</button>
          )}
          {t.replies.length > 0 && <ul className="bl-op-list is-reply">{t.replies.map((r) => <li key={r.id}><OpinionLine o={r} actions={actions} /></li>)}</ul>}
          {replyTo === t.id && <OpinionForm label="답글" first onSend={async (text) => { const failed = await actions.onReply(t.id, text); if (!failed) setReplyTo(null); return failed; }} />}
        </li>
      ))}
    </ul>
  );
}

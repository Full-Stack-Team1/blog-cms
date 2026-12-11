// 운영자 쪽지(utils/my-notes.ts)를 메시지 목록 맨 위 "운영자" 대화로 보여 준다. 따로 쪽지함은 없다. 쪽지가 하나도 없으면 줄도
// 없다. 열면 제목·내용이 말풍선으로 보이고 모두 읽음이 된다. 운영자에게는 답장할 수 없어서 보내기 칸 대신 안내만 둔다.
import { useEffect } from "react";
import { ChevronLeft, ShieldCheck, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { badgeText } from "@/dummy/chat";
import { relTime } from "@/utils/blog-view";
import { formatChatListTime, formatChatTimeLabel } from "@/utils/chat-grouping";
import { readMyNotes, useMyNotes } from "@/utils/my-notes";

const OperatorAvatar = ({ small = false }: { small?: boolean }) => (
  <span className={`bl-avatar ${small ? "is-comment" : "is-dm"} bl-operator-avatar`} aria-hidden>
    <ShieldCheck size={small ? icon.md : icon.lg} />
  </span>
);

/** 목록 맨 위 한 줄(look은 ChatRoomList와 같다). */
export function OperatorNotesRow({ look, onOpen }: { look: "box" | "page"; onOpen: () => void }) {
  const { items, unread } = useMyNotes();
  const last = items.at(-1);
  if (!last) return null;
  const label = `운영자 쪽지${unread ? `, 안 읽은 쪽지 ${unread}개` : ""}`;
  return (
    <ul className={look === "box" ? "bl-chat-list" : "bl-dm-list"}>
      <li className={unread ? "is-unread" : undefined}>
        <button type="button" onClick={onOpen} aria-label={label}>
          <OperatorAvatar />
          {look === "box" ? (
            <>
              <span className="bl-chat-list-text"><b>운영자</b><small>{last.title}</small></span>
              <span className="bl-chat-list-side">
                <time dateTime={last.createdAt}>{formatChatListTime(last.createdAt)}</time>
                {unread > 0 && <i className="bl-chat-count-badge" aria-hidden>{badgeText(unread)}</i>}
              </span>
            </>
          ) : (
            <>
              <span><b>운영자</b><small><span>{last.title}</span>·<time dateTime={last.createdAt}>{relTime(last.createdAt)}</time></small></span>
              {unread > 0 && <i className="bl-dm-dot" aria-hidden />}
            </>
          )}
        </button>
      </li>
    </ul>
  );
}

/** 열린 "운영자" 대화: 읽기만. */
export function OperatorNotesRoom({ onBack, onClose }: { onBack: () => void; onClose?: () => void }) {
  const { items } = useMyNotes();
  useEffect(() => { void readMyNotes(); }, [items.length]);
  return (
    <section className="bl-chat-room" aria-label="운영자 쪽지">
      <header className="bl-chat-head">
        <button type="button" className="bl-icon-button" aria-label="대화 목록으로" onClick={onBack}><ChevronLeft size={icon.xl} aria-hidden /></button>
        <span className="bl-chat-who"><OperatorAvatar small /><b>운영자</b></span>
        {onClose && <button type="button" className="bl-icon-button" aria-label="대화 상자 닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>}
      </header>
      <div className="bl-chat-scroll">
        <ol className="bl-chat-lines">
          {items.map((n) => (
            <li key={n.id} className="bl-chat-item">
              <div className="bl-chat-line is-start">
                <OperatorAvatar small />
                <div className="bl-chat-stack">
                  <b className="bl-chat-name">운영자</b>
                  <div className="bl-chat-row">
                    <p className="bl-chat-bubble"><b>{n.title}</b>{"\n"}{n.body}</p>
                    <span className="bl-chat-meta"><time dateTime={n.createdAt}>{formatChatTimeLabel(n.createdAt)}</time></span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="bl-chat-blocked" role="status"><p>운영자가 보낸 쪽지예요. 답장은 할 수 없어요.</p></div>
    </section>
  );
}

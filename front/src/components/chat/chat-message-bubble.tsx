// One message: mine on the right, theirs on the left with their photo on the first line of a group, the time on the last
// (docs/dm-chat-design.md 3-2, utils/chat-grouping.ts). A post card stands alone. 상대 메시지에는 마우스를 올리거나
// 포커스하면(터치 화면은 늘) 그 메시지만 신고하는 버튼이 보인다.
import type { ChatMessage } from "@/dummy/chat";
import type { BlogUser } from "@/dummy/blog";
import { formatChatTimeLabel, type Annotated } from "@/utils/chat-grouping";
import { PostShareCard } from "./post-share-card";

export function ChatMessageBubble({ m, mine, other, read, onReport }: {
  m: Annotated<ChatMessage>; mine: boolean; other: BlogUser; read: boolean; onReport?: (messageId: string) => void;
}) {
  return (
    <div className={`bl-chat-line${mine ? " is-mine" : ""}${m.groupStart ? " is-start" : ""}`}>
      {!mine && (m.groupStart ? <img className="bl-avatar is-comment" src={other.avatar} alt="" loading="lazy" /> : <span className="bl-chat-gap" aria-hidden />)}
      <div className="bl-chat-stack">
        {!mine && m.groupStart && <b className="bl-chat-name">{other.name}</b>}
        <div className="bl-chat-row">
          {m.kind === "post" && m.postId ? <PostShareCard postId={m.postId} mine={mine} /> : <p className="bl-chat-bubble">{m.body}</p>}
          {(m.groupEnd || read) && (
            <span className="bl-chat-meta">
              {read && <span className="bl-chat-read">읽음</span>}
              {m.groupEnd && <time dateTime={m.at}>{formatChatTimeLabel(m.at)}</time>}
            </span>
          )}
          {!mine && onReport && (
            <button type="button" className="bl-chat-report" aria-label={`${other.name}님의 이 메시지 신고`} onClick={() => onReport(m.id)}>신고</button>
          )}
        </div>
      </div>
    </div>
  );
}

// One message: mine on the right, theirs on the left with their photo on the first line of a group, the time on the last
// (docs/dm-chat-design.md 3-2, utils/chat-grouping.ts). A post card stands alone.
import type { ChatMessage } from "@/dummy/chat";
import type { BlogUser } from "@/dummy/blog";
import { formatChatTimeLabel, type Annotated } from "@/utils/chat-grouping";
import { PostShareCard } from "./post-share-card";

export function ChatMessageBubble({ m, mine, other, read }: { m: Annotated<ChatMessage>; mine: boolean; other: BlogUser; read: boolean }) {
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
        </div>
      </div>
    </div>
  );
}

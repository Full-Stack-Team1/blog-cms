// 대화 목록 (docs/dm-chat-design.md R8, 3-5). Two looks of the same rows:
// box (desktop box, KakaoTalk): photo · name · last message, time at the top right, unread count in a red circle below it.
// page (phone 메시지 tab, Instagram DM): photo · name · "last message · time", bold with a green dot when unread.
import { USERS } from "@/dummy/blog";
import { badgeText } from "@/dummy/chat";
import type { ChatRoomSummary } from "@/hooks/use-chat";
import { relTime } from "@/utils/blog-view";
import { formatChatListTime } from "@/utils/chat-grouping";

export function ChatRoomList({ rooms, look, onOpen, emptyText }: {
  rooms: ChatRoomSummary[]; look: "box" | "page"; onOpen: (id: string) => void; emptyText: string;
}) {
  if (!rooms.length) return <p className="bl-empty">{emptyText}</p>;
  return (
    <ul className={look === "box" ? "bl-chat-list" : "bl-dm-list"}>
      {rooms.map((r) => {
        const u = USERS[r.userId];
        const at = r.last?.at ?? "";
        const label = `${u.name}과의 대화${r.unread ? `, 안 읽은 메시지 ${r.unread}개` : ""}`;
        return (
          <li key={r.id} className={r.unread ? "is-unread" : undefined}>
            <button type="button" onClick={() => onOpen(r.id)} aria-label={label}>
              <img className="bl-avatar is-dm" src={u.avatar} alt="" loading="lazy" />
              {look === "box" ? (
                <>
                  <span className="bl-chat-list-text"><b>{u.name}</b><small>{r.preview}</small></span>
                  <span className="bl-chat-list-side">
                    <time dateTime={at}>{formatChatListTime(at)}</time>
                    {r.unread > 0 && <i className="bl-chat-count-badge" aria-hidden>{badgeText(r.unread)}</i>}
                  </span>
                </>
              ) : (
                <>
                  <span><b>{u.name}</b><small><span>{r.preview}</span>·<time dateTime={at}>{relTime(at)}</time></small></span>
                  {r.unread > 0 && <i className="bl-dm-dot" aria-hidden />}
                </>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

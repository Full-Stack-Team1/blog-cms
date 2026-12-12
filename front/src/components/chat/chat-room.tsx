// 대화방 (docs/dm-chat-design.md 3-2): back · the other person's photo and name · ⋯ (차단 / 대화방 신고 / 나가기) · close,
// then the messages and the send box. Enter sends, Shift+Enter breaks the line, Enter while composing Korean is ignored.
// The post waiting to go (D2) sits above the send box. Blocked rooms (R1, 4-4) say why instead of the send box.
import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Ellipsis, SendHorizontal, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, POSTS, USERS } from "@/dummy/blog";
import { MESSAGE_MAX, type ChatRoomSeed } from "@/dummy/chat";
import { annotateChatMessages } from "@/utils/chat-grouping";
import { blogHref } from "@/utils/blog-routes";
import { useBlogCtx } from "@/contexts/blog-context";
import { useChatCtx } from "@/contexts/chat-context";
import { useChatMessageScroll } from "@/hooks/use-chat-message-scroll";
import { useOutsideClose } from "@/hooks/use-outside-close";
import { ReportDialog } from "@/components/blog/report-dialog";
import { ChatMessageBubble } from "./chat-message-bubble";

/** Show "n/1000" once the message is this close to the limit. */
const COUNT_FROM = MESSAGE_MAX - 100;

const SEND_FAIL = {
  blocked: "지금은 이 대화방에 메시지를 보낼 수 없어요.",
  limit: "1분에 10개까지 보낼 수 있어요. 잠시 뒤에 다시 보내 주세요.",
  long: `메시지는 ${MESSAGE_MAX}자까지 쓸 수 있어요.`,
  empty: "",
} as const;

export function ChatRoom({ onClose }: { onClose?: () => void }) {
  const chat = useChatCtx();
  const { b } = useBlogCtx();
  // A write the server refused (403 blocked, 429 …): its sentence once.
  useEffect(() => { if (chat.error) { b.say(chat.error); chat.clearError(); } }, [chat, b]);
  return chat.room ? <RoomView room={chat.room} onClose={onClose} /> : null;
}

function RoomView({ room, onClose }: { room: ChatRoomSeed; onClose?: () => void }) {
  const chat = useChatCtx();
  const { b } = useBlogCtx();
  const other = USERS[room.userId];
  const lines = annotateChatMessages(chat.roomMessages);
  const pending = chat.pendingPost ? POSTS.find((p) => p.id === chat.pendingPost) : undefined;
  const { ref, onScroll } = useChatMessageScroll(room.id, lines.length);
  const [menu, setMenu] = useState(false);
  // 신고 대상: 대화방 전체(⋯ 메뉴) 또는 상대가 보낸 메시지 하나(말풍선 옆 신고).
  const [report, setReport] = useState<{ target: "dm_room" | "dm_message"; id: string } | null>(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  const menuRef = useOutsideClose<HTMLDivElement>(menu, closeMenu);
  const draft = chat.drafts[room.id] ?? "";
  // "읽음" goes under my last message once the other person's read line passed it (D11).
  const lastMine = [...lines].reverse().find((m) => m.senderId === ME);
  const readId = lastMine && room.otherReadAt && Date.parse(room.otherReadAt) >= Date.parse(lastMine.at) ? lastMine.id : null;

  const submit = () => {
    const result = chat.send(room.id, draft);
    if (result !== "sent" && SEND_FAIL[result]) b.say(SEND_FAIL[result]);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    submit();
  };
  const pick = (fn: () => void) => () => { setMenu(false); fn(); };
  const blockedBy = room.blocked;

  return (
    <section className="bl-chat-room" aria-label={`${other.name}과의 대화`}>
      <header className="bl-chat-head">
        <button type="button" className="bl-icon-button" aria-label="대화 목록으로" onClick={chat.showList}><ChevronLeft size={icon.xl} aria-hidden /></button>
        <Link className="bl-chat-who" to={blogHref.blog(other.id)}><img loading="lazy" className="bl-avatar is-comment" src={other.avatar} alt="" /><b>{other.name}</b></Link>
        <div className="bl-chat-menu" ref={menuRef}>
          <button type="button" className="bl-icon-button" aria-label="대화방 메뉴" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((o) => !o)}>
            <Ellipsis size={icon.xl} aria-hidden />
          </button>
          {menu && (
            <ul role="menu">
              {blockedBy !== "admin" && blockedBy !== "them" && (
                <li role="none">
                  <button type="button" role="menuitem" onClick={pick(() => {
                    chat.setBlocked(room.id, blockedBy !== "me");
                    b.say(blockedBy === "me" ? `${other.name}님 차단을 풀었어요.` : `${other.name}님을 차단했어요. 서로 메시지를 보낼 수 없어요.`);
                  })}>{blockedBy === "me" ? "차단 풀기" : "차단하기"}</button>
                </li>
              )}
              <li role="none"><button type="button" role="menuitem" className="is-danger" onClick={pick(() => setReport({ target: "dm_room", id: room.id }))}>대화방 신고하기</button></li>
              <li role="none"><button type="button" role="menuitem" onClick={pick(() => { chat.hide(room.id); b.say("대화방을 나갔어요. 상대가 새 메시지를 보내면 다시 보여요."); })}>나가기</button></li>
            </ul>
          )}
        </div>
        {onClose && <button type="button" className="bl-icon-button" aria-label="대화 상자 닫기" onClick={onClose}><X size={icon.xl} aria-hidden /></button>}
      </header>

      <div className="bl-chat-scroll" ref={ref} onScroll={onScroll}>
        {lines.length === 0 && !pending && <p className="bl-chat-empty">{other.name}님과 나눈 대화가 아직 없어요. 첫 메시지를 보내 보세요.</p>}
        <ol className="bl-chat-lines">
          {lines.map((m) => (
            <li key={m.id} className="bl-chat-item">
              {m.dateLabel && <p className="bl-chat-date"><span>{m.dateLabel}</span></p>}
              <ChatMessageBubble m={m} mine={m.senderId === ME} other={other} read={m.id === readId} onReport={(id) => setReport({ target: "dm_message", id })} />
            </li>
          ))}
        </ol>
      </div>

      {blockedBy ? (
        <div className="bl-chat-blocked" role="status">
          {blockedBy === "me" && <><p>차단한 사람이에요. 차단을 풀면 다시 대화할 수 있어요.</p><button type="button" onClick={() => { chat.setBlocked(room.id, false); b.say(`${other.name}님 차단을 풀었어요.`); }}>차단 풀기</button></>}
          {blockedBy === "them" && <p>지금은 이 사람에게 메시지를 보낼 수 없어요.</p>}
          {blockedBy === "admin" && <p>운영자가 이 대화방을 막았어요. 메시지를 보낼 수 없어요.</p>}
        </div>
      ) : (
        <form className="bl-chat-send" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {pending && (
            <div className="bl-chat-pending">
              <span>보낼 글</span>
              <b>{pending.title}</b>
              <button type="button" className="bl-icon-button" aria-label="보낼 글 빼기" onClick={chat.clearPending}><X size={icon.md} aria-hidden /></button>
            </div>
          )}
          <div className="bl-chat-input">
            <textarea
              value={draft} rows={1} maxLength={MESSAGE_MAX} aria-label="메시지" placeholder="메시지 보내기…"
              onChange={(e) => chat.setDraft(room.id, e.target.value)} onKeyDown={onKey}
            />
            <button type="submit" className="bl-chat-send-button" aria-label="보내기" disabled={draft.trim() === ""}><SendHorizontal size={icon.lg} aria-hidden /></button>
          </div>
          {draft.length >= COUNT_FROM && <p className="bl-chat-count" aria-live="polite">{draft.length}/{MESSAGE_MAX}</p>}
        </form>
      )}
      {report && <ReportDialog target={report.target} targetId={report.id} onClose={() => setReport(null)} />}
    </section>
  );
}

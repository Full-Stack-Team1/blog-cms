// The desktop 대화 상자 (docs/dm-chat-design.md R6, 3-4): a tall box above the floating button that grows out of its bottom
// right corner (0.2s; none with reduced motion, see blog.css). It stays mounted so it can animate closed. Clicking outside
// does not close it (a half-written message is not lost); X, Esc and the floating button do.
import { useEffect, useState } from "react";
import { SquarePen, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { useChatCtx } from "@/contexts/chat-context";
import { ChatRoomList } from "./chat-room-list";
import { ChatRoom } from "./chat-room";
import { ChatNew } from "./chat-new";
import { OperatorNotesRoom, OperatorNotesRow } from "./operator-notes";

export function ChatPanel() {
  const chat = useChatCtx();
  const { open, close } = chat;
  // Nothing is drawn until the box is first opened; after that it stays so it can animate closed.
  const [seen, setSeen] = useState(open);
  // 메시지 목록 맨 위 "운영자" 대화(운영자 쪽지, 읽기만)를 연 상태.
  const [notes, setNotes] = useState(false);
  // 다른 대화방·새 메시지로 가면 닫는다(목록으로 돌아왔을 때 운영자 대화가 다시 뜨지 않게).
  useEffect(() => { if (chat.view !== "list") setNotes(false); }, [chat.view]);
  if (open && !seen) setSeen(true);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      // A dialog above the box (신고) closes first.
      if (e.key === "Escape" && !document.querySelector(".bl-dim")) close();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, close]);
  return (
    <div id="bl-chat-panel" className={`bl-chat-panel${open ? " is-open" : ""}`} role="dialog" aria-label="메시지" aria-hidden={!open} inert={!open}>
      {!seen ? null : notes && chat.view === "list" ? <OperatorNotesRoom onBack={() => setNotes(false)} onClose={close} /> : chat.view === "room" && chat.room ? <ChatRoom onClose={close} /> : chat.view === "new" ? <ChatNew onClose={close} /> : (
        <section className="bl-chat-home">
          <header className="bl-chat-head">
            <h2>메시지</h2>
            <button type="button" className="bl-icon-button" aria-label="새 메시지" onClick={chat.showNew}><SquarePen size={icon.xl} aria-hidden /></button>
            <button type="button" className="bl-icon-button" aria-label="대화 상자 닫기" onClick={close}><X size={icon.xl} aria-hidden /></button>
          </header>
          <div className="bl-chat-scroll">
            <OperatorNotesRow look="box" onOpen={() => setNotes(true)} />
            <ChatRoomList rooms={chat.summaries} look="box" onOpen={chat.openRoom} emptyText="아직 나눈 대화가 없어요. 글 아래 종이비행기로 대화를 시작해 보세요." />
          </div>
        </section>
      )}
    </div>
  );
}

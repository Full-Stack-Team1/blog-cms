// The phone 종이비행기 tab (docs/dm-chat-design.md 3-5): my 1:1 conversations as a full screen, laid out like an Instagram
// DM list (title + new message, search, rows). A row opens the room full screen (it slides in; the bottom tabs hide).
// On a wide screen this address shows the same list and a row opens the 대화 상자 instead.
import { useState } from "react";
import { Search, SquarePen } from "lucide-react";
import { icon } from "@/ui/theme";
import { USERS } from "@/dummy/blog";
import { useBlogCtx } from "@/contexts/blog-context";
import { useChatCtx } from "@/contexts/chat-context";
import { ChatRoomList } from "@/components/chat/chat-room-list";
import { ChatRoom } from "@/components/chat/chat-room";
import { ChatNew } from "@/components/chat/chat-new";
import { OperatorNotesRoom, OperatorNotesRow } from "@/components/chat/operator-notes";

export function MessagesPage() {
  const { phone } = useBlogCtx();
  const chat = useChatCtx();
  const [q, setQ] = useState("");
  // 맨 위 "운영자" 대화(운영자 쪽지). 대화방처럼 이 화면 안에서 연다(넓은 화면도 대화 상자가 아니라 이 자리에서).
  const [notes, setNotes] = useState(false);
  const query = q.trim();
  if (phone && chat.view === "room" && chat.room) return <div className="bl-subpage bl-dm is-room"><ChatRoom /></div>;
  if (notes) return <div className="bl-subpage bl-dm is-room"><OperatorNotesRoom onBack={() => setNotes(false)} /></div>;
  if (phone && chat.view === "new") return <div className="bl-subpage bl-dm is-room"><ChatNew /></div>;
  const rooms = chat.summaries.filter((r) => !query || USERS[r.userId]?.name.includes(query));
  return (
    <div className="bl-subpage bl-dm">
      <header className="bl-dm-head">
        <h1>메시지</h1>
        <button type="button" className="bl-top-icon" aria-label="새 메시지" onClick={chat.showNew}><SquarePen size={icon.xl} aria-hidden /></button>
      </header>
      <label className="bl-search">
        <Search size={icon.lg} aria-hidden />
        <input type="search" value={q} placeholder="검색" aria-label="대화 상대 검색" onChange={(e) => setQ(e.target.value)} />
      </label>
      {!query && <OperatorNotesRow look="page" onOpen={() => setNotes(true)} />}
      {chat.loadFailed && rooms.length === 0 ? (
        <div className="bl-empty" role="alert">
          <p>대화를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
          <button type="button" onClick={() => void chat.reload()}>다시 시도</button>
        </div>
      ) : <ChatRoomList rooms={rooms} look="page" onOpen={chat.openRoom} emptyText={query ? "찾는 대화가 없어요." : "아직 나눈 대화가 없어요."} />}
    </div>
  );
}

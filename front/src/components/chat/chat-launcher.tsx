// The desktop floating 메시지 button in the right margin (docs/dm-chat-design.md R6, R9, D9). It opens and closes the box;
// while the box is folded it carries the unread count ("9+" past 9). Phones use the bottom tab instead (R7), and the
// button only lives inside the /blog screens, so the operator, login and write screens never show it (D10).
import { Send, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { badgeText } from "@/dummy/chat";
import { useChatCtx } from "@/contexts/chat-context";

export function ChatLauncher() {
  const chat = useChatCtx();
  const n = chat.unreadTotal;
  const label = chat.open ? "대화 상자 닫기" : n ? `메시지, 안 읽은 메시지 ${n}개` : "메시지";
  return (
    <button type="button" className={`bl-chat-launcher${chat.open ? " is-open" : ""}`} aria-label={label} aria-expanded={chat.open} aria-controls="bl-chat-panel" onClick={chat.toggle}>
      {chat.open ? <X size={icon.heroLg} aria-hidden /> : <Send size={icon.heroLg} aria-hidden />}
      {!chat.open && n > 0 && <span className="bl-chat-badge" aria-hidden>{badgeText(n)}</span>}
    </button>
  );
}

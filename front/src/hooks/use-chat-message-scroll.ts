// Scroll of the message area (docs/dm-chat-design.md 3-2): opening a room starts at the newest message, a new message
// pulls the view down only when I was already near the bottom, so reading older messages is not interrupted.
import { useCallback, useLayoutEffect, useRef } from "react";

/** How close to the bottom (in CSS pixels) still counts as "at the bottom". */
const NEAR_BOTTOM = 48;

export function useChatMessageScroll(roomId: string | null, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
  }, []);
  useLayoutEffect(() => { stick.current = true; }, [roomId]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [roomId, count]);
  return { ref, onScroll };
}

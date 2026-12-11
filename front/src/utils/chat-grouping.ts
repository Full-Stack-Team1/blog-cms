// How a conversation is drawn (docs/dm-chat-design.md 3-2): messages one person sends in the same minute form one group
// (the photo on the group's first line, the time on its last), a date chip comes when the day changes, and a post card
// stands on its own (it breaks the group before and after it). Pure functions, tested in test/chat-grouping.test.ts.

export type GroupInput = { id: string; senderId: string; kind: "text" | "post"; at: string };

export type Annotated<T extends GroupInput> = T & {
  /** "2026년 12월 8일 월요일" when this message starts a new day, else null. */
  dateLabel: string | null;
  /** First line of a group: the other person's photo and name go here. */
  groupStart: boolean;
  /** Last line of a group: the time goes here. */
  groupEnd: boolean;
};

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const minuteKey = (d: Date) => `${dayKey(d)}-${d.getHours()}-${d.getMinutes()}`;

/** "2026년 12월 8일 월요일". */
export function formatChatDateLabel(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`;
}

/** "오전 9:05" / "오후 1:30". */
export function formatChatTimeLabel(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Two messages share a group when the same person sent both in the same minute and neither is a post card. */
function sameGroup(a: GroupInput, b: GroupInput): boolean {
  if (a.kind === "post" || b.kind === "post" || a.senderId !== b.senderId) return false;
  return minuteKey(new Date(a.at)) === minuteKey(new Date(b.at));
}

/** Messages must be oldest first. */
export function annotateChatMessages<T extends GroupInput>(messages: T[]): Annotated<T>[] {
  return messages.map((m, i) => {
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const newDay = !prev || dayKey(new Date(prev.at)) !== dayKey(new Date(m.at));
    return {
      ...m,
      dateLabel: newDay ? formatChatDateLabel(m.at) : null,
      groupStart: newDay || !prev || !sameGroup(prev, m),
      groupEnd: !next || dayKey(new Date(next.at)) !== dayKey(new Date(m.at)) || !sameGroup(m, next),
    };
  });
}

/** The time on a list row, like KakaoTalk: today "오전 9:40", yesterday "어제", this year "12월 6일", else "2025. 12. 6.". */
export function formatChatListTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) return formatChatTimeLabel(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return "어제";
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

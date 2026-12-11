// 예약 발행 (#428, button_action.md 1-3·1-4, 명세 (1)-선택2): the 발행 window's date·time box and the texts around it.
// The server (#328, posts-schema.ts scheduleAt) takes 5 minutes to 1 year ahead; the box works in this computer's time and
// sends UTC (toISOString), so the server stores the same moment whatever the time zone.

/** Same window as the server's SCHEDULE_MIN_MS · SCHEDULE_MAX_MS. */
export const SCHEDULE_MIN_MS = 5 * 60 * 1000;
export const SCHEDULE_MAX_MS = 365 * 24 * 60 * 60 * 1000;
/** The server's sentence for a time outside the window, so both say the same. */
export const SCHEDULE_RANGE_ERROR = "예약 시각은 5분 뒤부터 1년 안으로 정해 주세요.";

const MINUTE = 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

/** A moment as the value of <input type="datetime-local"> ("2026-12-20T18:00", this computer's time). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** What the box lets people pick: from the next whole minute after 5 minutes (plus one, for the time spent clicking) to 1 year. */
export function scheduleBounds(now = Date.now()): { min: string; max: string } {
  const first = Math.ceil((now + SCHEDULE_MIN_MS) / MINUTE) * MINUTE + MINUTE;
  return { min: toLocalInput(first), max: toLocalInput(now + SCHEDULE_MAX_MS) };
}

/** The box's first value: the post's own schedule when it is still ahead, else 1 hour from now rounded up to 10 minutes. */
export function startScheduleInput(publishAt: string | null | undefined, now = Date.now()): string {
  const at = publishAt ? Date.parse(publishAt) : NaN;
  if (Number.isFinite(at) && at >= now + SCHEDULE_MIN_MS && at <= now + SCHEDULE_MAX_MS) return toLocalInput(at);
  const step = 10 * MINUTE;
  return toLocalInput(Math.ceil((now + 60 * MINUTE) / step) * step);
}

/** The box's value as the publishAt the server takes, or the sentence to show when it is empty or outside the window. */
export function toPublishAt(value: string, now = Date.now()): { publishAt: string } | { error: string } {
  // "YYYY-MM-DDTHH:mm" without a zone is read as this computer's time.
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(at)) return { error: "예약할 날짜와 시각을 골라 주세요." };
  if (at < now + SCHEDULE_MIN_MS || at > now + SCHEDULE_MAX_MS) return { error: SCHEDULE_RANGE_ERROR };
  return { publishAt: new Date(at).toISOString() };
}

/** The 발행 window's choice: null for [현재], the box's moment for [예약], or the sentence when the box is not usable. */
export function pickPublishAt(reserve: boolean, value: string, now = Date.now()): { publishAt: string | null } | { error: string } {
  return reserve ? toPublishAt(value, now) : { publishAt: null };
}

/** "12월 20일 오후 6:00" for the notice after scheduling. */
export const scheduleText = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

/** "12.20 18:00" for the 임시저장 글 row. */
export function scheduleShort(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

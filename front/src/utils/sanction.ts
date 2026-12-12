// 차단·활동정지 안내 (#477). 서버가 403 BANNED·SUSPENDED와 함께 { reason, days, until }을 보내면 어느 화면에서 왔든
// 한 곳(components/sanction/sanction-dialog.tsx)이 "차단된 유저입니다 / 차단사유 / 차단기간"을 띄운다.
export type SanctionKind = "ban" | "suspend";
export type Sanction = { kind: SanctionKind; reason: string; days: number | null; until: string | null };

const EVENT = "blog:sanction";

/** 서버 오류 본문에서 제재를 읽는다. BANNED·SUSPENDED가 아니면 null. */
export function sanctionFromBody(body: unknown): Sanction | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { code?: unknown; reason?: unknown; days?: unknown; until?: unknown };
  if (b.code !== "BANNED" && b.code !== "SUSPENDED") return null;
  return {
    kind: b.code === "BANNED" ? "ban" : "suspend",
    reason: typeof b.reason === "string" ? b.reason : "",
    days: typeof b.days === "number" ? b.days : null,
    until: typeof b.until === "string" ? b.until : null,
  };
}

/** 안내 창을 띄운다(창은 앱에 하나, 같은 안내가 겹쳐 와도 하나만 보인다). */
export function announceSanction(s: Sanction): void {
  window.dispatchEvent(new CustomEvent<Sanction>(EVENT, { detail: s }));
}

export function onSanction(listener: (s: Sanction) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<Sanction>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

const two = (n: number) => String(n).padStart(2, "0");
/** 2026.12.19 22:05 */
export function untilText(until: string): string {
  const d = new Date(until);
  return `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** 창에 쓸 글: 제목, 사유 줄, 기간 줄. */
export function sanctionLines(s: Sanction): { title: string; reason: string; period: string } {
  const ban = s.kind === "ban";
  const period = s.days === null ? "영구" : `${s.days}일${s.until ? ` (${untilText(s.until)}까지)` : ""}`;
  return {
    title: ban ? "차단된 유저입니다." : "활동정지 유저입니다.",
    reason: `${ban ? "차단사유" : "정지사유"} : ${s.reason || "-"}`,
    period: `${ban ? "차단기간" : "정지기간"} : ${period}`,
  };
}

/** /login?error=banned&reason=&days=&until= (Google 로그인이 차단됐을 때 서버가 보내는 주소). */
export function sanctionFromLoginParams(params: URLSearchParams): Sanction | null {
  if (params.get("error") !== "banned") return null;
  const days = params.get("days");
  return { kind: "ban", reason: params.get("reason") ?? "", days: days && /^\d+$/.test(days) ? Number(days) : null, until: params.get("until") };
}

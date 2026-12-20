// 운영자 신고 (서버 api/reports.ts 관리자 부분, /api/admin/reports): 글·댓글·대화 신고를 한 목록에서 보고 기각하거나 조치한다.
// 조치: 글 → 숨김(비공개 + 운영자 잠금), 댓글·문장 의견 → 지움, 대화(대화방·메시지) → 그 대화방을 운영자 차단.
// 로컬 로그인 모드(vite dev, 서버 없음)는 더미 글·댓글·대화(dummy/blog.ts, dummy/chat.ts)에 건 더미 신고로 같은 화면을 써 볼
// 수 있게 하고, 처리 결과는 이 탭이 열려 있는 동안만 기억한다.
import { api } from "@/utils/api";
import { COMMENTS, ME, POSTS, USERS, type BlogComment } from "@/dummy/blog";
import { usesLocalAuth } from "@/utils/local-auth";
import { blockLocalRoom, isLocalRoomBlocked, localMessage, localRoomExists, localRoomUsers, setLocalReportedRooms } from "@/utils/admin-dm";
import type { ReportReason, ReportTarget } from "@/utils/report-reasons";

/** api/reports.ts와 같은 모양(프론트는 @api를 쓰지 않아 옮겨 적는다). */
export type ReportStatus = "pending" | "dismissed" | "resolved";
export type AdminReport = {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  detail: string | null;
  reporterId: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolveReason: string | null;
  reporterName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  preview: string | null;
  roomId: string | null;
};
export type AdminReportTarget =
  | { kind: "post"; postId: string; title: string; authorId: string; visibility: string; deleted: boolean }
  | { kind: "comment"; commentId: string; postId: string; postTitle: string | null; authorId: string; text: string; deleted: boolean }
  | { kind: "opinion"; opinionId: string; postId: string; postTitle: string | null; authorId: string; quote: string | null; text: string; deleted: boolean }
  | { kind: "dm_message"; messageId: string; roomId: string; authorId: string; text: string; sharedPostId: string | null; sentAt: string }
  | { kind: "dm_room"; roomId: string; users: [string, string]; blocked: boolean }
  | { kind: "missing" };
export type AdminReportDetail = { report: AdminReport; target: AdminReportTarget };

/** 목록 탭: 전체 · 게시물 · 댓글(문장 의견 포함, #622) · 메시지(대화방 신고 포함). */
export type ReportKindTab = "all" | "post" | "comment" | "dm";
export const REPORT_KIND_TABS: { value: ReportKindTab; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "post", label: "게시물" },
  { value: "comment", label: "댓글" },
  { value: "dm", label: "메시지" },
];
export type ReportStatusFilter = "all" | ReportStatus;
export const REPORT_STATUS_FILTERS: { value: ReportStatusFilter; label: string }[] = [
  { value: "all", label: "모든 상태" },
  { value: "pending", label: "처리 전" },
  { value: "resolved", label: "조치함" },
  { value: "dismissed", label: "기각함" },
];
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = { pending: "처리 전", resolved: "조치함", dismissed: "기각함" };
/** 목록 배지: 대화방 신고와 메시지 신고는 "메시지" 탭에 함께 있지만 배지로 나눈다. */
export const TARGET_BADGE: Record<ReportTarget, string> = { post: "게시물", comment: "댓글", opinion: "문장 의견", dm_room: "대화방", dm_message: "메시지" };
/** 조치 버튼 이름. */
export const ACT_LABEL: Record<ReportTarget, string> = { post: "글 숨기기", comment: "댓글 지우기", opinion: "의견 지우기", dm_room: "대화방 막기", dm_message: "대화방 막기" };

export const RESOLVE_REASON_MIN = 2;
export const RESOLVE_REASON_MAX = 500;

export type Loaded<T> = { ok: true; data: T; nextCursor?: string | null } | { ok: false; error: string };

const KIND_TYPES: Record<Exclude<ReportKindTab, "all">, ReportTarget[]> = { post: ["post"], comment: ["comment", "opinion"], dm: ["dm_room", "dm_message"] };

// ---- 로컬 로그인 모드: 더미 신고 ----
const allComments = (list: BlogComment[] = COMMENTS): BlogComment[] => list.flatMap((c) => [c, ...allComments(c.replies)]);
const localDeletedComments = new Set<string>();
const localHiddenPosts = new Set<string>();

type Seed = Pick<AdminReport, "id" | "targetType" | "targetId" | "reason" | "detail" | "reporterId" | "createdAt"> &
  Partial<Pick<AdminReport, "status" | "resolveReason" | "resolvedAt">>;
const SEEDS: Seed[] = [
  { id: "rp1", targetType: "dm_message", targetId: "d9", reason: "spam", detail: null, reporterId: ME, createdAt: "2026-12-11T09:40:00+09:00" },
  { id: "rp2", targetType: "post", targetId: "h2", reason: "spam", detail: null, reporterId: "seoyeon", createdAt: "2026-12-11T08:12:00+09:00" },
  { id: "rp3", targetType: "comment", targetId: "c2", reason: "abuse", detail: null, reporterId: ME, createdAt: "2026-12-10T22:30:00+09:00" },
  { id: "rp4", targetType: "dm_room", targetId: "hana:jiho", reason: "other", detail: "모르는 강의 광고를 계속 보내요.", reporterId: "hana", createdAt: "2026-12-10T20:10:00+09:00" },
  { id: "rp5", targetType: "post", targetId: "j1", reason: "copyright", detail: "제가 찍은 사진을 허락 없이 올렸어요.", reporterId: "hana", createdAt: "2026-12-10T15:00:00+09:00" },
  { id: "rp6", targetType: "comment", targetId: "c5", reason: "privacy", detail: null, reporterId: "minjun", createdAt: "2026-12-09T13:20:00+09:00" },
  { id: "rp7", targetType: "dm_message", targetId: "d5", reason: "abuse", detail: null, reporterId: ME, createdAt: "2026-12-09T10:00:00+09:00" },
  {
    id: "rp8", targetType: "post", targetId: "m2", reason: "other", detail: "제목과 내용이 달라요.", reporterId: "jiho", createdAt: "2026-12-08T18:00:00+09:00",
    status: "dismissed", resolveReason: "글 내용에 문제가 없어요.", resolvedAt: "2026-12-08T19:00:00+09:00",
  },
  {
    id: "rp9", targetType: "comment", targetId: "c4r", reason: "spam", detail: null, reporterId: "seoyeon", createdAt: "2026-12-07T11:00:00+09:00",
    status: "resolved", resolveReason: "같은 댓글을 여러 글에 반복해서 달았어요.", resolvedAt: "2026-12-07T12:00:00+09:00",
  },
];
const localReports: AdminReport[] = SEEDS.map((s) => ({
  status: "pending",
  resolvedAt: null,
  resolvedBy: s.status ? ME : null,
  resolveReason: null,
  reporterName: null,
  ownerId: null,
  ownerName: null,
  preview: null,
  roomId: null,
  ...s,
}));
setLocalReportedRooms(() => new Set(localReports.filter((r) => r.status === "pending").map((r) => withTarget(r).roomId).filter((id): id is string => !!id)));

const name = (id: string | null | undefined) => (id ? USERS[id]?.name ?? null : null);

/** 더미 신고에 신고자·신고당한 사람·미리보기·대화방을 채운다(서버 REPORT_COLUMNS와 같은 일). */
function withTarget(r: AdminReport): AdminReport {
  let owner: string | null = null;
  let preview: string | null = null;
  let roomId: string | null = null;
  if (r.targetType === "post") {
    const p = POSTS.find((x) => x.id === r.targetId);
    owner = p?.userId ?? null;
    preview = p?.title ?? null;
  } else if (r.targetType === "comment") {
    const c = allComments().find((x) => x.id === r.targetId);
    owner = c?.userId ?? null;
    preview = c ? c.text.slice(0, 100) : null;
  } else if (r.targetType === "dm_message") {
    const m = localMessage(r.targetId);
    owner = m?.senderId ?? null;
    preview = m ? (m.postId ? "(글 공유)" : m.body.slice(0, 100)) : null;
    roomId = m?.roomId ?? null;
  } else if (localRoomExists(r.targetId)) {
    const [a, b] = localRoomUsers(r.targetId);
    owner = a === r.reporterId ? b : a;
    roomId = r.targetId;
  }
  return { ...r, reporterName: name(r.reporterId), ownerId: owner, ownerName: name(owner), preview, roomId };
}

function localTarget(r: AdminReport): AdminReportTarget {
  if (r.targetType === "post") {
    const p = POSTS.find((x) => x.id === r.targetId);
    return p
      ? { kind: "post", postId: p.id, title: p.title, authorId: p.userId, visibility: localHiddenPosts.has(p.id) ? "private" : p.visibility, deleted: false }
      : { kind: "missing" };
  }
  if (r.targetType === "comment") {
    const c = allComments().find((x) => x.id === r.targetId);
    if (!c) return { kind: "missing" };
    const post = POSTS.find((x) => x.id === c.postId);
    return { kind: "comment", commentId: c.id, postId: c.postId, postTitle: post?.title ?? null, authorId: c.userId, text: c.text, deleted: localDeletedComments.has(c.id) };
  }
  if (r.targetType === "dm_message") {
    const m = localMessage(r.targetId);
    return m ? { kind: "dm_message", messageId: m.id, roomId: m.roomId, authorId: m.senderId, text: m.body, sharedPostId: m.postId, sentAt: m.at } : { kind: "missing" };
  }
  return localRoomExists(r.targetId)
    ? { kind: "dm_room", roomId: r.targetId, users: localRoomUsers(r.targetId), blocked: isLocalRoomBlocked(r.targetId) }
    : { kind: "missing" };
}

/** 더미 신고 중 처리 전 개수(콘솔 위 "신고 대기"). */
export const localOpenReports = () => localReports.filter((r) => r.status === "pending").length;

// ---- 서버 / 로컬 공통 ----

/** 신고 목록(최신순). user = 이 회원이 신고당한 것만. */
export async function loadAdminReports(
  kind: ReportKindTab,
  status: ReportStatusFilter,
  user: string | null,
  cursor: string | null,
): Promise<Loaded<AdminReport[]>> {
  if (usesLocalAuth()) {
    const items = localReports
      .map(withTarget)
      .filter((r) => kind === "all" || KIND_TYPES[kind].includes(r.targetType))
      .filter((r) => status === "all" || r.status === status)
      .filter((r) => !user || r.ownerId === user)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { ok: true, data: items, nextCursor: null };
  }
  const query = new URLSearchParams({
    ...(kind === "all" ? {} : { kind }),
    ...(status === "all" ? {} : { status }),
    ...(user ? { user } : {}),
    ...(cursor ? { cursor } : {}),
  });
  const r = await api<{ items: AdminReport[] }>("GET", `/api/admin/reports?${query}`);
  return r.ok && r.data ? { ok: true, data: r.data.items, nextCursor: r.nextCursor } : { ok: false, error: r.error ?? "신고 목록을 불러오지 못했어요." };
}

/** 신고 상세: 신고와 신고된 것(그 뒤에 지워졌어도 남은 내용). */
export async function loadAdminReport(id: string): Promise<Loaded<AdminReportDetail>> {
  if (usesLocalAuth()) {
    const r = localReports.find((x) => x.id === id);
    return r ? { ok: true, data: { report: withTarget(r), target: localTarget(r) } } : { ok: false, error: "신고를 찾을 수 없어요." };
  }
  const r = await api<AdminReportDetail>("GET", `/api/admin/reports/${encodeURIComponent(id)}`);
  return r.ok && r.data ? { ok: true, data: r.data } : { ok: false, error: r.error ?? "신고를 불러오지 못했어요." };
}

/** 기각(dismiss) 또는 조치(act). 사유 2–500자. */
export async function resolveReport(id: string, action: "dismiss" | "act", reason: string): Promise<Loaded<null>> {
  if (usesLocalAuth()) {
    const r = localReports.find((x) => x.id === id);
    if (!r) return { ok: false, error: "신고를 찾을 수 없어요." };
    if (r.status !== "pending") return { ok: false, error: "이미 처리한 신고예요." };
    if (action === "act") {
      const t = localTarget(r);
      if (t.kind === "post") localHiddenPosts.add(t.postId);
      if (t.kind === "comment") localDeletedComments.add(t.commentId);
      if (t.kind === "dm_message" || t.kind === "dm_room") blockLocalRoom(t.roomId);
    }
    Object.assign(r, { status: action === "act" ? "resolved" : "dismissed", resolveReason: reason, resolvedAt: new Date().toISOString(), resolvedBy: ME });
    return { ok: true, data: null };
  }
  const r = await api("POST", `/api/admin/reports/${encodeURIComponent(id)}/resolve`, { action, reason });
  return r.ok ? { ok: true, data: null } : { ok: false, error: r.error ?? "신고를 처리하지 못했어요." };
}

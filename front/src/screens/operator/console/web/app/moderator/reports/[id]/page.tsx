// 신고 하나와 신고된 내용(글 제목, 댓글 원문,
// 메시지 원문, 대화방)을 보고 사유를 적어 기각하거나 조치한다. 조치: 글 숨기기 · 댓글·의견 지우기 · 대화방 막기.
// 대화 신고는 아래에 그 대화방의 대화를 읽기 전용으로 붙여(신고된 메시지는 표시) 앞뒤 맥락을 보고, 막은 방은 여기서 다시 풀 수 있다.
// 서버 /api/admin/reports/:id(utils/admin-reports.ts), 대화는 /api/admin/dm/rooms/:id(utils/admin-dm.ts).
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { blogHref } from "@/utils/blog-routes";
import { dotDateTime } from "@/utils/blog-view";
import { REPORT_REASON_LABELS } from "@/utils/report-reasons";
import { DM_REASON_MAX, DM_REASON_MIN, type AdminDmMessage, type AdminDmRoom, dmUserName, loadAdminRoomMessages, setRoomBlocked } from "@/utils/admin-dm";
import {
  ACT_LABEL,
  REPORT_STATUS_LABEL,
  RESOLVE_REASON_MAX,
  RESOLVE_REASON_MIN,
  TARGET_BADGE,
  type AdminReportDetail,
  loadAdminReport,
  resolveReport,
} from "@/utils/admin-reports";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[8rem_1fr]">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="m-0 min-w-0 text-sm">{children}</dd>
    </div>
  );
}

function TargetView({ detail }: { detail: AdminReportDetail }) {
  const t = detail.target;
  const r = detail.report;
  if (t.kind === "missing") return <p className="text-muted-foreground text-sm">신고된 내용이 지워져서 볼 수 없어요.</p>;
  if (t.kind === "post")
    return (
      <div className="flex flex-col gap-2">
        <Link className="font-semibold hover:underline" target="_blank" to={blogHref.post(t.postId)}>
          {t.title || "제목 없음"}
        </Link>
        <p className="text-muted-foreground text-xs">
          {t.deleted ? "휴지통에 있는 글" : t.visibility === "private" ? "비공개 글" : "공개 중인 글"}
        </p>
      </div>
    );
  if (t.kind === "comment" || t.kind === "opinion")
    return (
      <div className="flex flex-col gap-2">
        {t.kind === "opinion" ? <p className="text-muted-foreground text-xs">고른 문장: {t.quote ? <q>{t.quote}</q> : "지워진 문장"}</p> : null}
        <blockquote className="m-0 whitespace-pre-wrap rounded-lg border-l-4 bg-muted/50 px-3 py-2 text-sm">{t.text}</blockquote>
        <p className="text-muted-foreground text-xs">
          {t.deleted ? (t.kind === "opinion" ? "지워진 의견 · " : "지워진 댓글 · ") : ""}
          글:{" "}
          <Link className="hover:underline" target="_blank" to={blogHref.post(t.postId)}>
            {t.postTitle ?? "지워진 글"}
          </Link>
        </p>
      </div>
    );
  if (t.kind === "dm_message")
    return (
      <div className="flex flex-col gap-2">
        <blockquote className="m-0 whitespace-pre-wrap rounded-lg border-l-4 bg-muted/50 px-3 py-2 text-sm">
          {t.sharedPostId ? "(글을 공유한 메시지)" : t.text}
        </blockquote>
        <p className="text-muted-foreground text-xs">
          <time dateTime={t.sentAt}>{dotDateTime(t.sentAt)}</time>에 보낸 메시지 · 아래 대화에서 앞뒤를 볼 수 있어요.
        </p>
      </div>
    );
  return (
    <p className="text-sm">
      {r.reporterName ?? "알 수 없는 회원"}님과 {r.ownerName ?? "알 수 없는 회원"}님의 대화방 전체를 신고했어요. 아래에서 대화를 볼 수 있어요.
    </p>
  );
}

/** 신고된 대화방의 대화(읽기 전용, 열람은 서버 기록에 남는다). 신고된 메시지를 표시하고, 막은 방은 사유를 적어 풀 수 있다. */
function RoomConversation({ roomId, reportedMessageId, version }: { roomId: string; reportedMessageId: string | null; version: number }) {
  const [data, setData] = useState<{ room: AdminDmRoom; items: AdminDmMessage[] } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [unblocking, setUnblocking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = () =>
    loadAdminRoomMessages(roomId).then((r) => {
      setData(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, version]);

  async function unblock() {
    setBusy(true);
    setSaveError(null);
    const r = await setRoomBlocked(roomId, false, reason.trim());
    setBusy(false);
    if (!r.ok) return setSaveError(r.error);
    setUnblocking(false);
    setReason("");
    await load();
  }

  if (data === undefined) return <p className="text-muted-foreground text-sm">대화를 불러오는 중이에요…</p>;
  if (!data) return <p className="text-muted-foreground text-sm">{error ?? "대화방이 지워져서 볼 수 없어요."}</p>;
  const { room, items } = data;
  const names = new Map(room.users.map((u) => [u.id, dmUserName(u)]));
  const left = room.users[0].id;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-xs">
        {dmUserName(room.users[0])} · {dmUserName(room.users[1])} · 메시지 {room.messageCount}개
        {room.isBlocked ? " · 운영자가 막은 방" : ""}. 읽기 전용이라 두 사람에게 읽음으로 보이지 않아요.
      </p>
      <ol aria-label="대화" className="m-0 flex max-h-96 list-none flex-col gap-2 overflow-y-auto rounded-lg bg-muted/40 p-3">
        {items.length === 0 ? <li className="text-center text-muted-foreground text-xs">메시지가 없어요.</li> : null}
        {items.map((m) => {
          const reported = m.id === reportedMessageId;
          return (
            <li className={`flex flex-col gap-0.5 ${m.senderId === left ? "items-start" : "items-end"}`} key={m.id}>
              <span className="text-muted-foreground text-xs">
                {names.get(m.senderId) ?? "알 수 없는 회원"} · <time dateTime={m.at}>{dotDateTime(m.at)}</time>
                {reported ? <b className="ml-1 text-destructive">신고된 메시지</b> : null}
              </span>
              <p
                className={`m-0 max-w-[80%] whitespace-pre-wrap rounded-lg border bg-background px-3 py-2 text-sm ${reported ? "border-2 border-destructive" : ""}`}
              >
                {m.kind === "post" ? `(글 공유${m.post && !m.post.unavailable ? `: ${m.post.title}` : ""})` : m.body}
              </p>
            </li>
          );
        })}
      </ol>
      {room.isBlocked ? (
        unblocking ? (
          <div className="flex flex-col gap-2 rounded-lg border p-3">
            <p className="text-muted-foreground text-xs">풀면 두 사람이 다시 대화할 수 있어요.</p>
            <Textarea
              aria-label="풀기 사유"
              maxLength={DM_REASON_MAX}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`사유를 ${DM_REASON_MIN}자 이상 써 주세요. 기록으로 남아요.`}
              rows={2}
              value={reason}
            />
            {saveError ? <p className="text-destructive text-xs">{saveError}</p> : null}
            <div className="flex gap-2">
              <Button disabled={[...reason.trim()].length < DM_REASON_MIN || busy} onClick={() => void unblock()} size="sm">
                풀기
              </Button>
              <Button disabled={busy} onClick={() => setUnblocking(false)} size="sm" variant="ghost">
                취소
              </Button>
            </div>
          </div>
        ) : (
          <Button className="self-start" onClick={() => setUnblocking(true)} size="sm" variant="outline">
            막은 것 풀기
          </Button>
        )
      ) : null}
    </div>
  );
}

export default function ModeratorReportDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<AdminReportDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = () =>
    loadAdminReport(id).then((r) => {
      setDetail(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function resolve(action: "dismiss" | "act") {
    setBusy(true);
    setSaveError(null);
    const r = await resolveReport(id, action, reason.trim());
    setBusy(false);
    if (!r.ok) return setSaveError(r.error);
    setReason("");
    setVersion((v) => v + 1);
    await load();
  }

  if (detail === undefined) return <p className="px-6 py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;
  if (!detail)
    return (
      <div className="px-6 pt-3 pb-6">
        <LoadFailed error={error ?? "신고를 찾을 수 없어요."} onRetry={() => void load()} title="신고를 열 수 없어요" />
      </div>
    );

  const r = detail.report;
  const ready = [...reason.trim()].length >= RESOLVE_REASON_MIN;

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link className="text-muted-foreground text-xs hover:underline" to="/moderator/reports">
          ← 신고 목록
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-extrabold text-xl">{TARGET_BADGE[r.targetType]} 신고</h2>
        <Badge variant={r.status === "pending" ? "default" : "secondary"}>{REPORT_STATUS_LABEL[r.status]}</Badge>
      </div>

      <section className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold text-sm">신고된 내용</h3>
        <TargetView detail={detail} />
      </section>

      {r.roomId ? (
        <section className="rounded-xl border bg-card p-4">
          <h3 className="mb-3 font-semibold text-sm">대화 내용</h3>
          <RoomConversation reportedMessageId={r.targetType === "dm_message" ? r.targetId : null} roomId={r.roomId} version={version} />
        </section>
      ) : null}

      <section className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold text-sm">신고 정보</h3>
        <dl className="m-0 flex flex-col gap-2">
          <Field label="사유">{REPORT_REASON_LABELS[r.reason]}</Field>
          {r.detail ? <Field label="신고자 설명">{r.detail}</Field> : null}
          <Field label="신고당한 회원">
            {r.ownerId ? (
              <Link className="hover:underline" to={`/moderator/users/${encodeURIComponent(r.ownerId)}`}>
                {r.ownerName ?? "알 수 없는 회원"}
              </Link>
            ) : (
              "알 수 없음"
            )}
            {r.ownerId ? (
              <Link className="ml-2 text-muted-foreground text-xs hover:underline" to={`/moderator/reports?user=${encodeURIComponent(r.ownerId)}`}>
                이 회원이 받은 신고 모두 보기
              </Link>
            ) : null}
          </Field>
          <Field label="신고한 회원">{r.reporterName ?? "알 수 없는 회원"}</Field>
          <Field label="신고한 때">{dotDateTime(r.createdAt)}</Field>
          {r.status !== "pending" ? (
            <>
              <Field label="처리">{REPORT_STATUS_LABEL[r.status]}{r.resolvedAt ? ` · ${dotDateTime(r.resolvedAt)}` : ""}</Field>
              <Field label="처리 사유">{r.resolveReason ?? ""}</Field>
            </>
          ) : null}
        </dl>
      </section>

      {r.status === "pending" ? (
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <h3 className="font-semibold text-sm">처리하기</h3>
          <Textarea
            aria-label="처리 사유"
            maxLength={RESOLVE_REASON_MAX}
            onChange={(e) => setReason(e.target.value)}
            placeholder={`처리 사유를 ${RESOLVE_REASON_MIN}자 이상 써 주세요. 기록으로 남아요.`}
            rows={3}
            value={reason}
          />
          {saveError ? <p className="text-destructive text-xs">{saveError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!ready || busy} onClick={() => void resolve("act")} variant="destructive">
              {ACT_LABEL[r.targetType]}
            </Button>
            <Button disabled={!ready || busy} onClick={() => void resolve("dismiss")} variant="outline">
              기각
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {r.targetType === "post"
              ? "글을 숨기면 비공개가 되고 작성자는 다시 공개할 수 없어요. 글 관리에서 숨김을 풀 수 있어요."
              : r.targetType === "comment"
                ? "댓글을 지우면 글에서 보이지 않아요."
                : r.targetType === "opinion"
                  ? "의견을 지우면 글에서 보이지 않아요. 답글은 남아요."
                  : "대화방을 막으면 두 사람 모두 그 방에 메시지를 보낼 수 없어요. 이 화면의 대화 아래에서 다시 풀 수 있어요."}
          </p>
        </section>
      ) : null}
    </div>
  );
}

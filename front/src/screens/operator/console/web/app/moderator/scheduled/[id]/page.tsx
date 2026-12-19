// 예약 글 상세 (/moderator/scheduled/:id): 회원이 예약 발행을 걸어 둔 글 하나의 정보와 본문(발행되면 보일 모양 그대로)을 보고,
// 운영정책에 맞지 않으면 사유(필수)를 적어 예약을 취소한다. 서버 /api/admin/posts/scheduled/:id(utils/admin-scheduled.ts).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { dotDateTime } from "@/utils/blog-view";
import { SCHEDULED_VISIBILITY_LABEL, type AdminScheduledDetail, loadScheduledPost, untilText } from "@/utils/admin-scheduled";
import { CancelScheduleDialog } from "../cancel-schedule-dialog";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[8rem_1fr]">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="m-0 min-w-0 text-sm">{children}</dd>
    </div>
  );
}

export default function ModeratorScheduledDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState<AdminScheduledDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    let on = true;
    setPost(undefined);
    void loadScheduledPost(id).then((r) => {
      if (!on) return;
      setPost(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
    return () => {
      on = false;
    };
  }, [id, again]);

  if (post === undefined) return <p className="px-6 py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;
  if (!post)
    return (
      <div className="flex flex-col gap-3 px-6 pt-3 pb-6">
        <Link className="text-muted-foreground text-xs hover:underline" to="/moderator/scheduled">← 예약 발행 목록</Link>
        <LoadFailed error={error ?? "예약된 글을 찾을 수 없어요."} onRetry={() => setAgain((n) => n + 1)} title="예약 글을 열 수 없어요" />
      </div>
    );

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <Link className="text-muted-foreground text-xs hover:underline" to="/moderator/scheduled">← 예약 발행 목록</Link>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 break-words font-extrabold text-xl">{post.title || "제목 없음"}</h2>
        <Badge variant="outline">{SCHEDULED_VISIBILITY_LABEL[post.visibility]}</Badge>
      </div>

      <section className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold text-sm">예약 정보</h3>
        <dl className="m-0 flex flex-col gap-2">
          <Field label="작성자">
            <Link className="hover:underline" to={`/moderator/users/${encodeURIComponent(post.authorId)}`}>{post.authorName ?? "알 수 없는 회원"}</Link>
          </Field>
          <Field label="예약 시각">{dotDateTime(post.publishAt)} ({untilText(post.publishAt)})</Field>
          <Field label="공개 범위">{SCHEDULED_VISIBILITY_LABEL[post.visibility]}</Field>
          <Field label="카테고리">{post.categoryName ?? "없음"}</Field>
          <Field label="마지막 수정">{dotDateTime(post.updatedAt)}</Field>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold text-sm">본문 (발행되면 이렇게 보여요)</h3>
        <RichDocView doc={post.doc} title={post.title} />
      </section>

      <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <h3 className="m-0 font-semibold text-sm">예약 취소</h3>
        <p className="m-0 text-muted-foreground text-xs">운영정책에 맞지 않거나 위반하는 내용이 있으면 사유를 적어 예약을 취소하세요. 글은 작성자의 임시저장에 남아요.</p>
        <div>
          <Button onClick={() => setCanceling(true)} variant="destructive">이 글 예약 발행 취소</Button>
        </div>
      </section>

      {canceling ? (
        <CancelScheduleDialog
          ids={[post.id]}
          onClose={() => setCanceling(false)}
          onDone={() => navigate("/moderator/scheduled", { replace: true })}
          titles={[post.title]}
        />
      ) : null}
    </div>
  );
}

// 사용자 정보와 받은 쪽지 이력(제목·내용·보낸 시각·읽음).
// "쪽지 보내기"는 이 사용자를 골라 둔 채 쪽지 화면으로 간다. 서버 /api/admin/users/:id·/api/admin/notes?userId=.
// [차단] [활동정지] [해제] [권한부여]는 목록과 같은 버튼(user-actions.tsx, #477). 매니저는 쪽지 이력을 보지 않는다(운영자만).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { dotDateTime } from "@/utils/blog-view";
import { type AdminUser, type OperatorNote, STAFF_LABEL, loadAdminUser, loadUserNotes, userName } from "@/utils/admin-users";
import { staffLevel } from "@/utils/operator";
import { UserActions, UserBadges, sanctionSummary } from "../user-actions";

export default function ModeratorUserDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [notes, setNotes] = useState<OperatorNote[] | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const admin = staffLevel() === "admin";

  useEffect(() => {
    let on = true;
    void loadAdminUser(id).then((r) => {
      if (!on) return;
      setUser(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
    if (staffLevel() !== "admin") setNotes([]);
    else void loadUserNotes(id).then((r) => {
      if (!on) return;
      setNotes(r.ok ? r.data : []);
      setNotesError(r.ok ? null : r.error);
    });
    return () => {
      on = false;
    };
  }, [id, again]);

  if (user === undefined) return <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;
  if (user === null) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-10">
        <LoadFailed error={error} onRetry={() => { setUser(undefined); setAgain((n) => n + 1); }} title="사용자를 열 수 없어요" />
        <Button onClick={() => navigate("/moderator/users")} variant="outline">
          목록으로
        </Button>
      </div>
    );
  }

  const rows: [string, string][] = [
    ["닉네임", user.nickname ?? "-"],
    ["아이디", user.loginId ?? "-"],
    ["이메일", user.email],
    ["권한", STAFF_LABEL[user.staff]],
    ["제재", sanctionSummary(user) ?? "없음"],
    ["가입일", dotDateTime(user.createdAt)],
  ];

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link className="text-muted-foreground text-sm hover:underline" to="/moderator/users">
          ← 사용자 관리
        </Link>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 font-extrabold text-xl">
          {userName(user)}
          <UserBadges user={user} />
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <UserActions onChange={setUser} user={user} />
          {admin ? <Button onClick={() => navigate(`/moderator/messages?to=${encodeURIComponent(user.id)}`)}>쪽지 보내기</Button> : null}
        </div>
      </div>

      <section aria-label="사용자 정보" className="rounded-xl border bg-card p-4">
        <dl className="m-0 grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
          {rows.map(([k, v]) => (
            <div className="contents" key={k}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="m-0 break-all">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {admin ? (
      <section aria-label="받은 쪽지" className="flex flex-col gap-2">
        <h3 className="m-0 font-bold text-base">받은 쪽지 {notes ? `${notes.length}개` : ""}</h3>
        {notes === null ? (
          <p className="text-muted-foreground text-sm">불러오는 중이에요…</p>
        ) : notesError ? (
          <LoadFailed error={notesError} onRetry={() => setAgain((n) => n + 1)} title="쪽지 이력을 불러오지 못했어요" />
        ) : notes.length === 0 ? (
          <EmptyState description="이 사용자에게 보낸 쪽지가 없어요." title="발송 이력이 없어요" />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {notes.map((n) => (
              <li className="rounded-xl border bg-card p-4" key={n.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="text-sm">{n.title}</strong>
                  <span className="text-muted-foreground text-xs">
                    {dotDateTime(n.createdAt)} · {n.senderName ?? "운영자"} · 받은 사람 {n.recipientCount}명 · {n.readAt ? "읽음" : "안 읽음"}
                  </span>
                </div>
                <p className="mt-2 mb-0 whitespace-pre-wrap text-sm">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      ) : null}
    </div>
  );
}

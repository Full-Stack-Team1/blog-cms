// 사용자 정보와 받은 쪽지 이력(제목·내용·보낸 시각·읽음).
// "쪽지 보내기"는 이 사용자를 골라 둔 채 쪽지 화면으로 간다. 서버 /api/admin/users/:id·/api/admin/notes?userId=.
// [운영자로 지정]·[운영자 해제]는 역할을 바꾼다(명세 (2)-선택1, PATCH /api/admin/users/:id). 묻고 나서 바꾸며,
// 서버가 막는 경우(내 권한 해제, 마지막 운영자 해제)는 서버 문장을 그대로 보인다.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { dotDateTime } from "@/utils/blog-view";
import { type AdminUser, type OperatorNote, changeAdminUserRole, loadAdminUser, loadUserNotes, userName } from "@/utils/admin-users";
import { signedIn } from "@/utils/server-data";

export default function ModeratorUserDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<OperatorNote[] | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [roleMessage, setRoleMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let on = true;
    void loadAdminUser(id).then((r) => {
      if (!on) return;
      setUser(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
    void loadUserNotes(id).then((r) => {
      if (!on) return;
      setNotes(r.ok ? r.data : []);
      setNotesError(r.ok ? null : r.error);
    });
    return () => {
      on = false;
    };
  }, [id]);

  if (user === undefined) return <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;
  if (user === null) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-10">
        <EmptyState description={error ?? ""} title="사용자를 찾을 수 없어요" />
        <Button onClick={() => navigate("/moderator/users")} variant="outline">
          목록으로
        </Button>
      </div>
    );
  }

  const toAdmin = user.role !== "admin";
  const changeRole = async () => {
    const name = userName(user);
    const ask = toAdmin
      ? `${name}님을 운영자로 지정할까요? 운영자 화면에 들어오고 신고 처리·사용자 관리를 할 수 있게 돼요.`
      : `${name}님의 운영자 권한을 해제할까요? 일반 사용자로 바뀌어요.`;
    if (!window.confirm(ask)) return;
    setSaving(true);
    setRoleMessage(null);
    const r = await changeAdminUserRole(user.id, toAdmin ? "admin" : "user", signedIn()?.id ?? null);
    setSaving(false);
    if (r.ok) {
      setUser(r.data);
      setRoleMessage({ ok: true, text: r.data.role === "admin" ? "운영자로 지정했어요." : "운영자 권한을 해제했어요." });
    } else setRoleMessage({ ok: false, text: r.error });
  };

  const rows: [string, string][] = [
    ["닉네임", user.nickname ?? "-"],
    ["아이디", user.loginId ?? "-"],
    ["이메일", user.email],
    ["역할", user.role === "admin" ? "운영자" : "일반 사용자"],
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
        <h2 className="m-0 font-extrabold text-xl">{userName(user)}</h2>
        <div className="flex flex-wrap gap-2">
          <Button disabled={saving} onClick={() => void changeRole()} variant={toAdmin ? "outline" : "destructive"}>
            {saving ? "바꾸는 중…" : toAdmin ? "운영자로 지정" : "운영자 해제"}
          </Button>
          <Button onClick={() => navigate(`/moderator/messages?to=${encodeURIComponent(user.id)}`)}>쪽지 보내기</Button>
        </div>
      </div>

      {roleMessage && (
        <p className={roleMessage.ok ? "m-0 text-sm" : "m-0 text-destructive text-sm"} role={roleMessage.ok ? "status" : "alert"}>
          {roleMessage.text}
        </p>
      )}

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

      <section aria-label="받은 쪽지" className="flex flex-col gap-2">
        <h3 className="m-0 font-bold text-base">받은 쪽지 {notes ? `${notes.length}개` : ""}</h3>
        {notes === null ? (
          <p className="text-muted-foreground text-sm">불러오는 중이에요…</p>
        ) : notesError ? (
          <EmptyState description={notesError} title="쪽지 이력을 불러오지 못했어요" />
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
    </div>
  );
}

// 블로그에 없는 칸은 뺐다.
// 닉네임·아이디·이메일로 찾고(한 글자씩 칠 때마다 바로), 줄을 누르면 사용자 상세(받은 쪽지 이력)로 간다.
// 서버 GET /api/admin/users(utils/admin-users.ts).
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { dotDateTime } from "@/utils/blog-view";
import { type AdminUser, userName } from "@/utils/admin-users";
import { staffLevel } from "@/utils/operator";
import { useAdminUsers } from "./use-admin-users";
import { UserActions, UserBadges, sanctionSummary } from "./user-actions";

export default function ModeratorUsersPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [again, setAgain] = useState(0);
  const list = useAdminUsers(q, page, again);
  // 차단·활동정지·해제·권한부여(#477)로 바뀐 줄은 다시 묻지 않고 바로 바꿔 보여 준다.
  const [changed, setChanged] = useState<Record<string, AdminUser>>({});
  const items = (list.data?.items ?? []).map((u) => changed[u.id] ?? u);
  const admin = staffLevel() === "admin";
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">사용자 관리</h2>
        <p className="mt-1 text-muted-foreground text-xs">가입한 사용자를 닉네임·아이디·이메일로 찾아요. 사용자를 누르면 정보와 받은 쪽지를 볼 수 있어요.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="사용자 검색"
          className="max-w-sm"
          maxLength={100}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="닉네임·아이디·이메일 검색"
          type="search"
          value={q}
        />
        {admin ? (
          <div className="ml-auto flex gap-2">
            <Button onClick={() => navigate("/moderator/messages")} variant="outline">
              쪽지 보내기
            </Button>
            <Button onClick={() => navigate("/moderator/users/create")} variant="outline">
              계정 생성
            </Button>
          </div>
        ) : null}
      </div>

      {list.loading && !list.data ? (
        <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
      ) : list.error ? (
        <LoadFailed error={list.error} onRetry={() => setAgain((n) => n + 1)} title="사용자 목록을 불러오지 못했어요" />
      ) : items.length === 0 ? (
        <EmptyState description={q.trim() ? `'${q.trim()}'에 맞는 사용자가 없어요.` : "아직 가입한 사용자가 없어요."} title="표시할 사용자가 없어요" />
      ) : (
        <>
          <p className="m-0 text-muted-foreground text-xs">사용자 {list.data?.total}명</p>
          <ul aria-label="사용자 목록" className="m-0 list-none rounded-xl border bg-card p-0">
            {items.map((u) => (
              <li className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-b-0 hover:bg-muted/50" key={u.id}>
                <Link className="flex min-w-0 flex-1 items-center gap-2" to={`/moderator/users/${encodeURIComponent(u.id)}`}>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-sm">{userName(u)}</span>
                      <UserBadges user={u} />
                    </span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {u.loginId ? `@${u.loginId} · ` : ""}
                      {u.email}
                    </span>
                    {u.sanction ? <span className="block truncate text-muted-foreground text-xs">{sanctionSummary(u)}</span> : null}
                  </span>
                </Link>
                <UserActions onChange={(next) => setChanged((c) => ({ ...c, [next.id]: next }))} user={u} />
                <span className="shrink-0 text-muted-foreground text-xs">가입 {dotDateTime(u.createdAt)}</span>
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <div className="flex items-center justify-center gap-3 text-sm">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)} size="sm" variant="outline">
                이전
              </Button>
              <span>
                {page} / {pages}
              </span>
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)} size="sm" variant="outline">
                다음
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

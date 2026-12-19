// 이달의 블로그 (#430, button_action.md 10-2). 운영자가 달마다 블로그 첫 화면·이달의 블로그에 보일 블로그를 모든 계정 중에서
// 직접 고른다(최대 8개, 순서대로). 고른 것이 없는 달은 공개 글이 많은 순으로 자동이다. 가져온 코드의 "업소 관리"를 바꿨다.
// 서버 GET·PUT /api/admin/monthly-blogs(utils/admin-monthly.ts), 계정 검색은 GET /api/admin/users?q=(utils/admin-users.ts).
import { type FormEvent, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { type AdminUser, loadAdminUsers, userName } from "@/utils/admin-users";
import { MONTHLY_PICK_MAX, type MonthlyPick, loadMonthlyPicks, pickBlogName, saveMonthlyPicks, thisMonthKst } from "@/utils/admin-monthly";

/** 검색 결과 계정을 고른 목록의 줄로(블로그 이름·글 수는 저장하면 서버 값으로 채워진다). */
const fromUser = (u: AdminUser): MonthlyPick => ({ userId: u.id, nickname: u.nickname, loginId: u.loginId, blogTitle: null, postCount: -1 });

export default function ModeratorMonthlyBlogsPage() {
  const [month, setMonth] = useState(thisMonthKst);
  const [saved, setSaved] = useState<MonthlyPick[] | null>(null);
  const [picks, setPicks] = useState<MonthlyPick[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ items: AdminUser[]; total: number } | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    setSaved(null);
    setStatus(null);
    void loadMonthlyPicks(month).then((r) => {
      if (!on) return;
      setError(r.ok ? null : r.error);
      const list = r.ok ? r.data.picks : [];
      setSaved(list);
      setPicks(list);
    });
    return () => {
      on = false;
    };
  }, [month, again]);

  const loading = saved === null;
  // After a failed read the saved list is unknown, so saving would replace it; off until it is read (#607).
  const changed = !loading && !error && picks.map((p) => p.userId).join(",") !== saved.map((p) => p.userId).join(",");
  const full = picks.length >= MONTHLY_PICK_MAX;
  const picked = new Set(picks.map((p) => p.userId));

  const move = (i: number, by: number) =>
    setPicks((list) => {
      const next = [...list];
      const [row] = next.splice(i, 1);
      next.splice(i + by, 0, row);
      return next;
    });
  const search = (e: FormEvent) => {
    e.preventDefault();
    void loadAdminUsers(q, 1).then((r) => {
      setSearchError(r.ok ? null : r.error);
      setFound(r.ok ? { items: r.data.items, total: r.data.total } : null);
    });
  };
  const save = () => {
    setSaving(true);
    void saveMonthlyPicks(
      month,
      picks.map((p) => p.userId),
    ).then((r) => {
      setSaving(false);
      if (!r.ok) {
        setStatus(r.error);
        return;
      }
      setSaved(r.data.picks);
      setPicks(r.data.picks);
      setStatus(r.data.picks.length ? "저장했어요. 블로그 첫 화면에는 1분 안에 보여요." : "선정을 지웠어요. 이 달은 자동으로 보여요.");
    });
  };

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">이달의 블로그</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          블로그 첫 화면과 이달의 블로그에 보일 블로그를 모든 계정 중에서 골라요. 최대 {MONTHLY_PICK_MAX}개, 고른 순서대로 보여요. 고르지 않은
          달은 그 달 공개 글이 많은 순으로 자동으로 보여요.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          달
          <Input aria-label="달" className="w-40" onChange={(e) => e.target.value && setMonth(e.target.value)} type="month" value={month} />
        </label>
        {!loading ? (
          <Badge variant="secondary">{saved.length ? `고른 ${saved.length}개가 이 순서대로 보여요` : "고른 블로그가 없어 이 달은 공개 글이 많은 순으로 자동으로 보여요"}</Badge>
        ) : null}
        <div className="ml-auto flex gap-2">
          <Button disabled={!changed || saving} onClick={() => setPicks(saved ?? [])} size="sm" variant="outline">
            되돌리기
          </Button>
          <Button disabled={!changed || saving} onClick={save} size="sm">
            {saving ? "저장하는 중…" : "저장"}
          </Button>
        </div>
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}

      <section aria-label="고른 블로그" className="flex flex-col gap-2">
        <h3 className="font-bold text-sm">
          고른 블로그 {picks.length}/{MONTHLY_PICK_MAX}
        </h3>
        {loading ? (
          <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
        ) : error ? (
          <LoadFailed error={error} onRetry={() => setAgain((n) => n + 1)} title="이달의 블로그를 불러오지 못했어요" />
        ) : picks.length === 0 ? (
          <EmptyState description="아래에서 계정을 찾아 추가하세요." title="고른 블로그가 없어요" />
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {picks.map((p, i) => (
              <li className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2" key={p.userId}>
                <span className="w-6 text-center font-bold text-sm">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate font-semibold text-sm">{pickBlogName(p)}</p>
                  <p className="m-0 truncate text-muted-foreground text-xs">
                    {p.nickname ?? "닉네임 없음"} · {p.loginId ?? "아이디 없음"} · {p.postCount < 0 ? "새로 추가(저장 전)" : `공개 글 ${p.postCount}개`}
                  </p>
                </div>
                <Button aria-label={`${pickBlogName(p)} 위로`} disabled={i === 0} onClick={() => move(i, -1)} size="icon" variant="ghost">
                  <ArrowUp />
                </Button>
                <Button aria-label={`${pickBlogName(p)} 아래로`} disabled={i === picks.length - 1} onClick={() => move(i, 1)} size="icon" variant="ghost">
                  <ArrowDown />
                </Button>
                <Button aria-label={`${pickBlogName(p)} 빼기`} onClick={() => setPicks((list) => list.filter((x) => x.userId !== p.userId))} size="icon" variant="ghost">
                  <X />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="계정 찾기" className="flex flex-col gap-2">
        <h3 className="font-bold text-sm">계정 찾아 추가</h3>
        <form className="flex gap-2" onSubmit={search}>
          <Input aria-label="계정 검색" maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder="아이디·닉네임·이메일 일부 (비우면 최근 가입 순)" value={q} />
          <Button size="sm" type="submit" variant="outline">
            검색
          </Button>
        </form>
        {searchError ? <p className="m-0 text-destructive text-sm">{searchError}</p> : null}
        {found ? (
          found.items.length === 0 ? (
            <p className="m-0 py-4 text-center text-muted-foreground text-sm">찾는 계정이 없어요.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {found.items.map((u) => (
                <li className="flex items-center gap-3 rounded-lg border px-3 py-2" key={u.id}>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-sm">{userName(u)}</p>
                    <p className="m-0 truncate text-muted-foreground text-xs">{u.loginId ?? "아이디 없음"} · {u.email}</p>
                  </div>
                  <Button disabled={picked.has(u.id) || full || loading} onClick={() => setPicks((list) => [...list, fromUser(u)])} size="sm" variant="outline">
                    {picked.has(u.id) ? "추가됨" : "추가"}
                  </Button>
                </li>
              ))}
              {found.total > found.items.length ? (
                <li className="text-center text-muted-foreground text-xs">{found.total}개 중 {found.items.length}개만 보여요. 검색어를 더 적어 주세요.</li>
              ) : null}
            </ul>
          )
        ) : null}
      </section>
    </div>
  );
}

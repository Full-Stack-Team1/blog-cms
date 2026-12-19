// 역할 구분이 없어 대상 역할을 뺐다.
// 왼쪽은 유저 검색(한 글자씩 칠 때마다 오른쪽 목록이 바로 바뀐다)·고른 사람·쪽지, 오른쪽은 전체 유저 목록(체크해서 고르고, 이름을
// 누르면 그 유저 상세로 간다. 상세에 받은 쪽지 이력이 있다). 아래 "쪽지 생성"으로 제목·내용을 적고 "발송"으로 체크한 사람들에게만
// 보낸다. 서버 /api/admin/users·/api/admin/notes(utils/admin-users.ts). 주소 ?to=<id>로 들어오면 그 사람을 미리 체크해 둔다.
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { useAdminUsers } from "@/screens/operator/console/web/app/moderator/users/use-admin-users";
import { type AdminUser, NOTE_BODY_MAX, NOTE_TITLE_MAX, loadAdminUser, sendNote, userName } from "@/utils/admin-users";

export default function ModeratorMessagesPage() {
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [again, setAgain] = useState(0);
  const list = useAdminUsers(q, page, again);
  const [picked, setPicked] = useState<Map<string, AdminUser>>(new Map());
  const [composing, setComposing] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // 사용자 상세의 "쪽지 보내기"(?to=<id>)로 오면 그 사람을 골라 둔다.
  const to = params.get("to");
  useEffect(() => {
    if (!to) return;
    void loadAdminUser(to).then((r) => {
      if (r.ok) setPicked((m) => new Map(m).set(r.data.id, r.data));
    });
  }, [to]);

  const toggle = (u: AdminUser, on: boolean) =>
    setPicked((m) => {
      const next = new Map(m);
      if (on) next.set(u.id, u);
      else next.delete(u.id);
      return next;
    });
  const items = list.data?.items ?? [];
  const allOnPage = items.length > 0 && items.every((u) => picked.has(u.id));
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  const startNote = () => {
    setComposing(true);
    setMessage(null);
    setTimeout(() => titleRef.current?.focus(), 0);
  };
  const canSend = picked.size > 0 && title.trim() !== "" && body.trim() !== "" && !sending;
  async function send() {
    setSending(true);
    setMessage(null);
    const r = await sendNote(title.trim(), body.trim(), [...picked.keys()]);
    setSending(false);
    if (!r.ok) {
      setMessage({ ok: false, text: r.error });
      return;
    }
    setMessage({ ok: true, text: `${r.data.recipientCount}명에게 쪽지를 보냈어요.` });
    setPicked(new Map());
    setTitle("");
    setBody("");
    setComposing(false);
  }

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">쪽지</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          유저를 검색하거나 오른쪽 목록에서 체크해 받는 사람을 고르고, 쪽지 생성으로 제목·내용을 적은 뒤 발송해요. 체크한 사람에게만 보내지고, 받은 사람은 블로그 메시지 목록 맨 위 "운영자" 대화에서 읽어요(답장은 없어요).
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 왼쪽: 유저 검색 · 받는 사람 · 쪽지 */}
        <section aria-label="쪽지 쓰기" className="flex flex-col gap-4 rounded-xl border bg-card p-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold text-sm">유저 검색</span>
            <Input
              maxLength={100}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="닉네임·아이디·이메일"
              type="search"
              value={q}
            />
            <span className="text-muted-foreground text-xs">한 글자씩 칠 때마다 오른쪽 목록이 바로 바뀌어요.</span>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-sm">받는 사람 {picked.size}명</span>
            {picked.size === 0 ? (
              <p className="m-0 text-muted-foreground text-xs">오른쪽 목록에서 체크해 주세요.</p>
            ) : (
              <ul aria-label="받는 사람" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {[...picked.values()].map((u) => (
                  <li className="flex items-center gap-1 rounded-full border bg-muted px-2.5 py-0.5 text-xs" key={u.id}>
                    {userName(u)}
                    <button aria-label={`${userName(u)} 빼기`} className="text-muted-foreground hover:text-foreground" onClick={() => toggle(u, false)} type="button">
                      <X className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {composing ? (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-semibold text-sm">제목</span>
                <Input maxLength={NOTE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="쪽지 제목" ref={titleRef} value={title} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-semibold text-sm">내용</span>
                <Textarea className="min-h-36" maxLength={NOTE_BODY_MAX} onChange={(e) => setBody(e.target.value)} placeholder="쪽지 내용" value={body} />
                <span className="text-right text-muted-foreground text-xs">
                  {body.length} / {NOTE_BODY_MAX}
                </span>
              </label>
            </div>
          ) : (
            <p className="m-0 rounded-lg border border-dashed px-3 py-6 text-center text-muted-foreground text-xs">쪽지 생성을 누르면 제목과 내용을 적을 수 있어요.</p>
          )}

          {message ? <p className={message.ok ? "m-0 text-primary text-sm" : "m-0 text-destructive text-sm"}>{message.text}</p> : null}

          <div className="mt-auto flex justify-end gap-2">
            <Button onClick={startNote} type="button" variant="outline">
              쪽지 생성
            </Button>
            <Button disabled={!canSend} onClick={() => void send()} type="button">
              {sending ? "보내는 중…" : picked.size > 0 ? `발송 (${picked.size}명)` : "발송"}
            </Button>
          </div>
        </section>

        {/* 오른쪽: 전체 유저 */}
        <section aria-label="유저 목록" className="flex flex-col rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <div className="flex items-center gap-2 text-sm">
              <Checkbox
                aria-label="이 쪽 모두 고르기"
                checked={allOnPage}
                disabled={items.length === 0}
                onCheckedChange={(on) => items.forEach((u) => toggle(u, on === true))}
              />
              <span className="font-semibold">{q.trim() ? `'${q.trim()}' 검색 결과` : "전체 유저"}</span>
            </div>
            <span className="text-muted-foreground text-xs">{list.data ? `${list.data.total}명` : ""}</span>
          </div>
          {list.loading && !list.data ? (
            <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
          ) : list.error ? (
            <LoadFailed error={list.error} onRetry={() => setAgain((n) => n + 1)} title="유저 목록을 불러오지 못했어요" />
          ) : items.length === 0 ? (
            <EmptyState description={q.trim() ? `'${q.trim()}'에 맞는 유저가 없어요.` : "아직 가입한 유저가 없어요."} title="표시할 유저가 없어요" />
          ) : (
            <ul className="m-0 list-none p-0">
              {items.map((u) => (
                <li className="flex items-center gap-3 border-b px-4 py-2.5 last:border-b-0" key={u.id}>
                  <Checkbox aria-label={`${userName(u)} 고르기`} checked={picked.has(u.id)} onCheckedChange={(on) => toggle(u, on === true)} />
                  <Link className="min-w-0 flex-1 hover:underline" to={`/moderator/users/${encodeURIComponent(u.id)}`}>
                    <span className="block truncate font-semibold text-sm">{userName(u)}</span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {u.loginId ? `@${u.loginId} · ` : ""}
                      {u.email}
                    </span>
                  </Link>
                  {u.role === "admin" ? <span className="rounded bg-muted px-1.5 py-0.5 text-xs">운영자</span> : null}
                </li>
              ))}
            </ul>
          )}
          {pages > 1 ? (
            <div className="mt-auto flex items-center justify-center gap-3 border-t py-2 text-sm">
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
        </section>
      </div>
    </div>
  );
}

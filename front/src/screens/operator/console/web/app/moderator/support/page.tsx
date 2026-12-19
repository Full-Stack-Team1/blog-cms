// 고객센터 (#435, button_action.md 10-9). 회원 문의(/blog/support)를 상태별로 보고, 대화를 열어 답하고, 닫거나 다시 연다.
// 가져온 코드의 "고객센터"(1:1 문의 · FAQ 탭)와 "문의 채팅"(채팅 콘솔) 두 화면을 이 하나로 묶었다(FAQ는 블로그에 없어 뺐다).
// 서버 /api/admin/support(utils/support.ts). 열어 둔 동안 10초마다 목록과 연 대화를 다시 읽는다.
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import {
  ADMIN_STATUS_LABELS, SUPPORT_BODY_MAX, SUPPORT_POLL_MS, type AdminSupportPage, type SupportStatus, type SupportThreadDetail,
  loadAdminThread, loadAdminThreads, sendStaffMessage, setThreadStatus, supportTime,
} from "@/utils/support";

type Filter = SupportStatus | "all";
const FILTERS: Filter[] = ["open", "answered", "closed", "all"];

export default function ModeratorSupportPage() {
  const [filter, setFilter] = useState<Filter>("open");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<AdminSupportPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [thread, setThread] = useState<SupportThreadDetail | null>(null);
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const readList = useCallback(() => {
    void loadAdminThreads(filter, page).then((r) => { setError(r.ok ? null : r.error); if (r.ok) setList(r.data); });
  }, [filter, page]);
  const readThread = useCallback(() => {
    if (openId) void loadAdminThread(openId).then((r) => { setThreadError(r.ok ? null : r.error); if (r.ok) setThread(r.data); });
  }, [openId]);
  useEffect(() => {
    readList();
    readThread();
    const timer = setInterval(() => { if (document.visibilityState === "visible") { readList(); readThread(); } }, SUPPORT_POLL_MS);
    return () => clearInterval(timer);
  }, [readList, readThread]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!thread) return;
    void sendStaffMessage(thread.id, reply).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setReply("");
      setStatus("답변을 보냈어요.");
      setThread({ ...thread, status: "answered", messages: [...thread.messages, r.data] });
      readList();
    });
  };
  const toggle = () => {
    if (!thread) return;
    void setThreadStatus(thread.id, thread.status === "closed" ? "open" : "closed").then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setThread(r.data);
      setStatus(r.data.status === "closed" ? "문의를 닫았어요." : "문의를 다시 열었어요.");
      readList();
    });
  };
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const count = (f: Filter) => (list ? (f === "all" ? list.counts.open + list.counts.answered + list.counts.closed : list.counts[f]) : 0);

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">고객센터</h2>
        <p className="mt-1 text-muted-foreground text-xs">회원이 블로그 홈 맨 아래 [문의하기]로 남긴 1:1 문의예요. 답하면 회원 화면의 대화에 바로 보여요.</p>
      </div>
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="문의 상태">
        {FILTERS.map((f) => (
          <Button aria-selected={filter === f} key={f} onClick={() => { setFilter(f); setPage(1); }} role="tab" size="sm" variant={filter === f ? "default" : "outline"}>
            {f === "all" ? "전체" : ADMIN_STATUS_LABELS[f]} {count(f)}
          </Button>
        ))}
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="문의 목록" className="flex flex-col gap-2">
          {error ? <LoadFailed error={error} onRetry={readList} title="문의를 불러오지 못했어요" />
            : !list ? <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
            : list.items.length === 0 ? <EmptyState description="이 상태의 문의가 없어요." title="문의 없음" />
            : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {list.items.map((t) => (
                  <li key={t.id}>
                    <button
                      aria-current={openId === t.id ? "true" : undefined}
                      className={`flex w-full flex-col gap-1 rounded-xl border px-3 py-2 text-left ${openId === t.id ? "border-primary bg-muted/40" : "bg-card"}`}
                      onClick={() => { setOpenId(t.id); setThread(null); setStatus(null); }}
                      type="button"
                    >
                      <span className="flex items-center gap-2">
                        <b className="min-w-0 flex-1 truncate text-sm">{t.subject}</b>
                        {t.unread && <Badge>새 문의</Badge>}
                      </span>
                      <span className="text-muted-foreground text-xs">{t.userName ?? "알 수 없는 회원"} · {ADMIN_STATUS_LABELS[t.status]} · {supportTime(t.lastMessageAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          {pages > 1 && (
            <div className="flex justify-center gap-1">
              {Array.from({ length: pages }, (_, n) => (
                <Button aria-current={n + 1 === page ? "page" : undefined} key={n} onClick={() => setPage(n + 1)} size="sm" variant={n + 1 === page ? "default" : "ghost"}>{n + 1}</Button>
              ))}
            </div>
          )}
        </section>
        <section aria-label="문의 대화" className="flex min-h-80 flex-col gap-3 rounded-xl border bg-card p-4">
          {!openId ? <p className="m-auto text-muted-foreground text-sm">왼쪽에서 문의를 골라 주세요.</p>
            : !thread && threadError ? <LoadFailed error={threadError} onRetry={readThread} title="문의를 열지 못했어요" />
            : !thread ? <p className="m-auto text-muted-foreground text-sm">불러오는 중이에요…</p>
            : (
              <>
                <header className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 truncate font-bold">{thread.subject}</h3>
                    <p className="m-0 text-muted-foreground text-xs">{thread.userName ?? "알 수 없는 회원"} · 시작 {supportTime(thread.createdAt)}</p>
                  </div>
                  <Badge variant="secondary">{ADMIN_STATUS_LABELS[thread.status]}</Badge>
                  <Button onClick={toggle} size="sm" variant="outline">{thread.status === "closed" ? "다시 열기" : "문의 닫기"}</Button>
                </header>
                <ol aria-label="대화" className="m-0 flex max-h-112 list-none flex-col gap-2 overflow-auto p-0">
                  {thread.messages.map((m) => (
                    <li className={`flex max-w-[80%] flex-col gap-1 ${m.fromStaff ? "items-end self-end" : "items-start self-start"}`} key={m.id}>
                      <span className="text-muted-foreground text-xs">{m.fromStaff ? "운영자" : thread.userName ?? "회원"} · {supportTime(m.createdAt)}</span>
                      <p className={`m-0 whitespace-pre-wrap rounded-xl px-3 py-2 text-sm ${m.fromStaff ? "bg-primary text-primary-foreground" : "border bg-background"}`}>{m.body}</p>
                    </li>
                  ))}
                </ol>
                {thread.status === "closed" ? <p className="m-0 text-muted-foreground text-sm">닫힌 문의예요. 답하려면 [다시 열기]를 눌러 주세요.</p> : (
                  <form aria-label="답변" className="flex flex-col gap-2" onSubmit={send}>
                    <Textarea aria-label="답변 입력" maxLength={SUPPORT_BODY_MAX} onChange={(e) => setReply(e.target.value)} placeholder="답변을 적어 주세요." value={reply} />
                    <Button className="self-end" disabled={!reply.trim()} size="sm" type="submit">답변 보내기</Button>
                  </form>
                )}
              </>
            )}
        </section>
      </div>
    </div>
  );
}

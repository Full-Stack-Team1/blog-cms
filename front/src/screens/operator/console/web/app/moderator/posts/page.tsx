// 글 관리. 발행 전 검수가 없어서 검수 탭과 광고 칸은 뺐다.
// 발행한 글을 공개 범위·운영자가 숨긴 글로 나눠 보고, 제목·작성자로 찾고, 글을 숨기거나(비공개 + 운영자 잠금: 신고 처리의
// "조치"와 같다) 숨김을 푼다(잠금만 풀려 글은 비공개로 남고 작성자가 다시 공개할 수 있다). 서버 /api/admin/posts(utils/admin-posts.ts).
import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { blogHref } from "@/utils/blog-routes";
import { dotDateTime } from "@/utils/blog-view";
import {
  ADMIN_POST_TABS,
  type AdminPost,
  type AdminPostPage,
  type AdminPostTab,
  VISIBILITY_LABEL,
  loadAdminPosts,
  setPostHidden,
} from "@/utils/admin-posts";

const isTab = (v: string | null): v is AdminPostTab => ADMIN_POST_TABS.some((t) => t.value === v);

function PostRow({ post, onChanged }: { post: AdminPost; onChanged: (p: AdminPost) => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const r = await setPostHidden(post.id, !post.adminLocked);
    setBusy(false);
    setAsking(false);
    if (r.ok) onChanged(r.data);
    else setError(r.error);
  }

  return (
    <li className="flex flex-col gap-2 border-b px-4 py-3 last:border-b-0 md:flex-row md:items-center md:gap-4">
      <div className="min-w-0 flex-1">
        <Link className="block truncate font-semibold text-sm hover:underline" target="_blank" to={blogHref.post(post.slug ?? post.id)}>
          {post.title || "제목 없음"}
        </Link>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-muted-foreground text-xs">
          <span>{post.authorName ?? "알 수 없는 회원"}</span>
          <span aria-hidden>·</span>
          <time dateTime={post.publishedAt}>{dotDateTime(post.publishedAt)}</time>
          <span aria-hidden>·</span>
          <span>{post.adminLocked ? "운영자가 숨김" : VISIBILITY_LABEL[post.visibility]}</span>
          {post.openReports > 0 ? (
            <Link className="font-semibold text-destructive" to="/moderator/reports">
              신고 {post.openReports}건
            </Link>
          ) : null}
        </p>
        {error ? <p className="mt-1 text-destructive text-xs">{error}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {asking ? (
          <>
            <span className="text-xs">{post.adminLocked ? "숨김을 풀까요? 글은 비공개로 남아요." : "숨길까요? 비공개가 되고 작성자는 다시 공개할 수 없어요."}</span>
            <Button disabled={busy} onClick={() => void toggle()} size="sm" variant={post.adminLocked ? "default" : "destructive"}>
              {busy ? "바꾸는 중…" : post.adminLocked ? "숨김 풀기" : "숨기기"}
            </Button>
            <Button disabled={busy} onClick={() => setAsking(false)} size="sm" variant="ghost">
              취소
            </Button>
          </>
        ) : (
          <Button onClick={() => setAsking(true)} size="sm" variant="outline">
            {post.adminLocked ? "숨김 풀기" : "숨기기"}
          </Button>
        )}
      </div>
    </li>
  );
}

export default function ModeratorPostsPage() {
  const [params, setParams] = useSearchParams();
  const tab: AdminPostTab = isTab(params.get("tab")) ? (params.get("tab") as AdminPostTab) : "all";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [draft, setDraft] = useState(q);
  const [result, setResult] = useState<{ key: string; data: AdminPostPage | null; error: string | null } | null>(null);
  const key = `${tab}|${q}|${page}`;
  const [again, setAgain] = useState(0);

  useEffect(() => setDraft(q), [q]);
  useEffect(() => {
    let on = true;
    void loadAdminPosts(tab, q, page).then((r) => {
      if (on) setResult({ key, data: r.ok ? r.data : null, error: r.ok ? null : r.error });
    });
    return () => {
      on = false;
    };
  }, [tab, q, page, key, again]);

  const go = (next: { tab?: AdminPostTab; q?: string; page?: number }) => {
    const t = next.tab ?? tab;
    const words = next.q ?? q;
    const p = next.page ?? 1;
    setParams({ ...(t === "all" ? {} : { tab: t }), ...(words ? { q: words } : {}), ...(p > 1 ? { page: String(p) } : {}) });
  };
  const search = (e: FormEvent) => {
    e.preventDefault();
    go({ q: draft.trim() });
  };
  const replace = (post: AdminPost) =>
    setResult((r) => (r?.data ? { ...r, data: { ...r.data, items: r.data.items.map((p) => (p.id === post.id ? post : p)) } } : r));

  const loading = result?.key !== key;
  const data = loading ? null : result?.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">글 관리</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          발행한 글을 공개 범위별로 보고, 문제가 있는 글을 숨기거나 숨김을 풀어요. 숨긴 글은 비공개가 되고 작성자는 다시 공개할 수 없어요.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs onValueChange={(v) => go({ tab: v as AdminPostTab })} value={tab}>
          <TabsList className="max-w-full flex-wrap">
            {ADMIN_POST_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <form className="flex min-w-60 flex-1 gap-2" onSubmit={search} role="search">
          <Input aria-label="제목·작성자 검색" maxLength={100} onChange={(e) => setDraft(e.target.value)} placeholder="제목·작성자 검색" value={draft} />
          <Button type="submit" variant="outline">
            검색
          </Button>
        </form>
      </div>

      {loading ? (
        <p className="py-10 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>
      ) : result?.error ? (
        <LoadFailed error={result.error} onRetry={() => setAgain((n) => n + 1)} title="글 목록을 불러오지 못했어요" />
      ) : !data || data.items.length === 0 ? (
        <EmptyState description={q ? `'${q}'에 맞는 글이 없어요.` : "이 탭에 해당하는 글이 없어요."} title="표시할 글이 없어요" />
      ) : (
        <>
          <p className="text-muted-foreground text-xs">글 {data.total}개</p>
          <ul aria-label="글 목록" className="m-0 list-none rounded-xl border bg-card p-0">
            {data.items.map((post) => (
              <PostRow key={post.id} onChanged={replace} post={post} />
            ))}
          </ul>
          {pages > 1 ? (
            <div className="flex items-center justify-center gap-3 text-sm">
              <Button disabled={page <= 1} onClick={() => go({ page: page - 1 })} size="sm" variant="outline">
                이전
              </Button>
              <span>
                {page} / {pages}
              </span>
              <Button disabled={page >= pages} onClick={() => go({ page: page + 1 })} size="sm" variant="outline">
                다음
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

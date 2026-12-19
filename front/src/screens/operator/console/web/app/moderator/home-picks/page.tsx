// 홈 글 고르기 (#434, button_action.md 10-8). 블로그 홈의 오늘의 블로그 · 핫토픽 묶음 · FOCUS 묶음에 넣을 공개 글을 운영자가 고른다.
// 서버 GET·PUT /api/admin/home-picks(utils/home-picks.ts). 글은 GET /api/search로 찾는다.
import { type FormEvent, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import {
  type AdminCollection, type AdminHomePicks, type CollectionKind, type PickedPost, COLLECTION_LEAD_MAX, COLLECTION_POSTS_MAX, COLLECTION_TITLE_MAX,
  COLLECTIONS_MAX, FEATURED_MAX, KIND_LABELS, findPickablePosts, loadAdminHomePicks, saveHomePicks,
} from "@/utils/home-picks";

/** 넣을 곳: "featured"나 묶음 번호. */
type Target = "featured" | number;
const same = (a: AdminHomePicks, b: AdminHomePicks) => JSON.stringify(a) === JSON.stringify(b);
const moved = <T,>(list: T[], i: number, by: number) => {
  const next = [...list];
  const [x] = next.splice(i, 1);
  next.splice(i + by, 0, x);
  return next;
};

function PostRows({ posts, onChange, label }: { posts: PickedPost[]; onChange: (next: PickedPost[]) => void; label: string }) {
  if (posts.length === 0) return <p className="m-0 text-muted-foreground text-xs">아직 넣은 글이 없어요. 위에서 찾아 [넣기]를 눌러 주세요.</p>;
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label={label}>
      {posts.map((p, i) => (
        <li className="flex items-center gap-2 rounded-lg border px-2 py-1" key={p.id}>
          <span className="w-5 text-center text-xs">{i + 1}</span>
          <span className={`min-w-0 flex-1 truncate text-sm ${p.open ? "" : "text-muted-foreground line-through"}`}>{p.title}</span>
          <span className="text-muted-foreground text-xs">{p.authorName ?? ""}</span>
          {!p.open && <Badge variant="outline">공개 아님</Badge>}
          <Button aria-label={`${p.title} 위로`} disabled={i === 0} onClick={() => onChange(moved(posts, i, -1))} size="icon" variant="ghost"><ArrowUp /></Button>
          <Button aria-label={`${p.title} 아래로`} disabled={i === posts.length - 1} onClick={() => onChange(moved(posts, i, 1))} size="icon" variant="ghost"><ArrowDown /></Button>
          <Button aria-label={`${p.title} 빼기`} onClick={() => onChange(posts.filter((x) => x.id !== p.id))} size="icon" variant="ghost"><X /></Button>
        </li>
      ))}
    </ol>
  );
}

export default function ModeratorHomePicksPage() {
  const [saved, setSaved] = useState<AdminHomePicks | null>(null);
  const [draft, setDraft] = useState<AdminHomePicks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PickedPost[] | null>(null);
  const [target, setTarget] = useState<Target>("featured");

  useEffect(() => {
    void loadAdminHomePicks().then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setSaved(r.data);
      setDraft(r.data);
    });
  }, [again]);

  if (error) return <div className="px-6 pt-3 pb-6"><LoadFailed error={error} onRetry={() => { setError(null); setAgain((n) => n + 1); }} title="고른 글을 불러오지 못했어요" /></div>;
  if (!saved || !draft) return <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;

  const changed = !same(saved, draft);
  const setCollection = (i: number, change: Partial<AdminCollection>) =>
    setDraft({ ...draft, collections: draft.collections.map((c, n) => (n === i ? { ...c, ...change } : c)) });
  const addCollection = (kind: CollectionKind) => {
    if (draft.collections.filter((c) => c.kind === kind).length >= COLLECTIONS_MAX) { setStatus(`${KIND_LABELS[kind]} 묶음은 ${COLLECTIONS_MAX}개까지 만들 수 있어요.`); return; }
    setDraft({ ...draft, collections: [...draft.collections, { kind, title: "", lead: "", posts: [] }] });
    setTarget(draft.collections.length);
  };
  const removeCollection = (i: number) => {
    setDraft({ ...draft, collections: draft.collections.filter((_, n) => n !== i) });
    setTarget("featured");
  };
  const put = (p: PickedPost) => {
    const list = target === "featured" ? draft.featured : draft.collections[target]?.posts ?? [];
    const max = target === "featured" ? FEATURED_MAX : COLLECTION_POSTS_MAX[draft.collections[target].kind];
    if (list.some((x) => x.id === p.id)) { setStatus("이미 넣은 글이에요."); return; }
    if (list.length >= max) { setStatus(`${max}개까지 넣을 수 있어요.`); return; }
    setStatus(null);
    if (target === "featured") setDraft({ ...draft, featured: [...list, p] });
    else setCollection(target, { posts: [...list, p] });
  };
  const search = (e: FormEvent) => {
    e.preventDefault();
    void findPickablePosts(q).then((r) => {
      if (!r.ok) { setStatus(r.error); return; }
      setFound(r.data);
    });
  };
  const save = () => {
    setSaving(true);
    void saveHomePicks(draft).then((r) => {
      setSaving(false);
      if (!r.ok) { setStatus(r.error); return; }
      setSaved(r.data);
      setDraft(r.data);
      setStatus("저장했어요. 블로그 홈에는 1분 안에 보여요.");
    });
  };
  const targetName = (t: Target) => (t === "featured" ? "오늘의 블로그" : `${KIND_LABELS[draft.collections[t].kind]} · ${draft.collections[t].title || `${t + 1}번째 묶음`}`);

  return (
    <div className="flex flex-col gap-5 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold text-xl">홈 글 고르기</h2>
          <p className="mt-1 text-muted-foreground text-xs">
            블로그 홈의 오늘의 블로그, 핫토픽 띠 앞 페이지(묶음마다 글 {COLLECTION_POSTS_MAX.hot}개까지), FOCUS(묶음마다 글 {COLLECTION_POSTS_MAX.focus}개까지)에 넣을 공개 글을 골라요.
            고른 핫토픽 묶음은 자동 핫토픽보다 앞에 보여요.
          </p>
        </div>
        <div className="flex gap-2">
          <Button disabled={!changed || saving} onClick={() => { setDraft(saved); setStatus(null); }} size="sm" variant="outline">되돌리기</Button>
          <Button disabled={!changed || saving} onClick={save} size="sm">{saving ? "저장하는 중…" : "저장"}</Button>
        </div>
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}

      <section aria-label="글 찾기" className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <form className="flex flex-wrap gap-2" onSubmit={search}>
          <Input aria-label="찾을 글" className="min-w-48 flex-1" onChange={(e) => setQ(e.target.value)} placeholder="제목이나 내용 (비우면 새 글부터)" value={q} />
          <Button size="sm" type="submit">찾기</Button>
          <label className="flex items-center gap-2 text-sm">
            넣을 곳
            <select
              aria-label="넣을 곳"
              className="h-8 rounded-md border bg-background px-2 text-sm"
              onChange={(e) => setTarget(e.target.value === "featured" ? "featured" : Number(e.target.value))}
              value={String(target)}
            >
              <option value="featured">오늘의 블로그</option>
              {draft.collections.map((_, i) => <option key={i} value={i}>{targetName(i)}</option>)}
            </select>
          </label>
        </form>
        {found && (found.length === 0 ? <p className="m-0 text-muted-foreground text-sm">찾은 글이 없어요.</p> : (
          <ul aria-label="찾은 글" className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-auto p-0">
            {found.map((p) => (
              <li className="flex items-center gap-2 rounded-lg border px-2 py-1" key={p.id}>
                <span className="min-w-0 flex-1 truncate text-sm">{p.title}</span>
                <span className="text-muted-foreground text-xs">{p.authorName ?? ""}</span>
                <Button aria-label={`${p.title} 넣기`} onClick={() => put(p)} size="sm" variant="outline">넣기</Button>
              </li>
            ))}
          </ul>
        ))}
      </section>

      <section aria-label="오늘의 블로그" className="flex flex-col gap-2">
        <h3 className="m-0 font-bold text-sm">오늘의 블로그 <span className="font-normal text-muted-foreground">{draft.featured.length}/{FEATURED_MAX}</span></h3>
        <PostRows label="오늘의 블로그 글" onChange={(featured) => setDraft({ ...draft, featured })} posts={draft.featured} />
      </section>

      {(["hot", "focus"] as const).map((kind) => (
        <section aria-label={`${KIND_LABELS[kind]} 묶음`} className="flex flex-col gap-2" key={kind}>
          <div className="flex items-center gap-2">
            <h3 className="m-0 flex-1 font-bold text-sm">{KIND_LABELS[kind]} 묶음</h3>
            <Button onClick={() => addCollection(kind)} size="sm" variant="outline">{KIND_LABELS[kind]} 묶음 추가</Button>
          </div>
          {draft.collections.every((c) => c.kind !== kind) && <p className="m-0 text-muted-foreground text-xs">묶음이 없어요.{kind === "hot" ? " 핫토픽 띠에는 자동 핫토픽만 보여요." : " FOCUS는 블로그 홈에서 빠져요."}</p>}
          {draft.collections.map((c, i) => c.kind !== kind ? null : (
            <div className={`flex flex-col gap-2 rounded-xl border bg-card p-3 ${target === i ? "border-primary" : ""}`} key={i}>
              <div className="flex flex-wrap items-center gap-2">
                <Input aria-label={`${KIND_LABELS[kind]} 묶음 제목`} className="h-8 min-w-48 flex-1" maxLength={COLLECTION_TITLE_MAX} onChange={(e) => setCollection(i, { title: e.target.value })} placeholder="묶음 제목" value={c.title} />
                <span className="text-muted-foreground text-xs">{c.posts.length}/{COLLECTION_POSTS_MAX[kind]}</span>
                <Button onClick={() => setTarget(i)} size="sm" variant={target === i ? "default" : "ghost"}>여기에 넣기</Button>
                <Button onClick={() => removeCollection(i)} size="sm" variant="ghost">묶음 지우기</Button>
              </div>
              {kind === "focus" && (
                <Input aria-label="FOCUS 한 줄 설명" className="h-8" maxLength={COLLECTION_LEAD_MAX} onChange={(e) => setCollection(i, { lead: e.target.value })} placeholder="한 줄 설명 (100자까지)" value={c.lead} />
              )}
              <PostRows label={`${c.title || "묶음"} 글`} onChange={(posts) => setCollection(i, { posts })} posts={c.posts} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

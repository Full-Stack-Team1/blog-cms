// 문장 의견과 토론 (문단 하이라이트, #610, button_action.md 8-20): the body of a real post. Dragging over a sentence offers
// [의견 달기]; a sentence with opinions is lightly marked and the ▼ at its end opens a box over the post, so nothing below moves.
// Opinions whose sentence was edited away are kept under the body. `say` shows a one-line message (guests: not given).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { JSONContent } from "@tiptap/core";
import { MessageSquarePlus } from "lucide-react";
import type { Opinion, OpinionAnchor, OpinionPage, OpinionThread } from "@/utils/post-opinions";
import { ReportDialog } from "@/components/blog/report-dialog";
import { RichDocView } from "@/components/blog/rich-doc-view";
import { icon } from "@/ui/theme";
import { api } from "@/utils/api";
import { anchorAt, blockTexts, findSpot, pickedSpot, QUOTE_MAX, withOpinions, type Placed, type Spot } from "@/utils/post-opinions";
import { cleanNode, type PhotoSizes } from "@/utils/rich-doc";
import { OpinionBox } from "./components/opinion-box";
import { OpinionThreads } from "./components/opinion-threads";

const keyOf = (s: Spot) => `${s.block}-${s.from}-${s.to}`;
type Group = Spot & { key: string; anchor: OpinionAnchor; threads: OpinionThread[] };
type Place = { top: number; left: number };

export function PostOpinions({ postId, doc, photoSizes, title, className, loginHref, say }: {
  postId: string; doc: JSONContent; photoSizes?: PhotoSizes; title: string; className: string; loginHref?: string; say?: (text: string) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [threads, setThreads] = useState<OpinionThread[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<(Spot & { anchor: OpinionAnchor }) | null>(null);
  const [pick, setPick] = useState<(Spot & { at: Place }) | null>(null);
  const [boxAt, setBoxAt] = useState<Place | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const load = useCallback(async (live: () => boolean) => {
    const all: OpinionThread[] = [];
    let cursor: string | null = null;
    do {
      const r: Awaited<ReturnType<typeof api<OpinionPage>>> = await api<OpinionPage>("GET", `/api/posts/${encodeURIComponent(postId)}/opinions${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      if (!live() || !r.ok || !Array.isArray(r.data?.threads)) return;
      all.push(...r.data.threads);
      setCanWrite(r.data.canWrite);
      cursor = r.nextCursor;
    } while (cursor);
    setThreads(all);
  }, [postId]);
  useEffect(() => {
    let on = true;
    void load(() => on);
    return () => { on = false; };
  }, [load]);

  const blocks = useMemo(() => blockTexts(cleanNode(doc)[0] ?? { type: "doc" }), [doc]);
  const { groups, lost } = useMemo(() => {
    const byKey = new Map<string, Group>();
    const gone: OpinionThread[] = [];
    for (const t of threads) {
      const spot = findSpot(blocks, t.anchor);
      if (!spot) { gone.push(t); continue; }
      const key = keyOf(spot);
      const group = byKey.get(key);
      if (group) group.threads.push(t); else byKey.set(key, { ...spot, key, anchor: t.anchor, threads: [t] });
    }
    return { groups: [...byKey.values()], lost: gone };
  }, [threads, blocks]);

  const open: Group | null = groups.find((g) => g.key === openKey) ?? (draft && keyOf(draft) === openKey ? { ...draft, key: keyOf(draft), threads: [] } : null);
  const placed = useMemo<Placed[]>(() => {
    const list = groups.map((g) => ({ block: g.block, from: g.from, to: g.to, key: g.key, count: g.threads.reduce((n, t) => n + (t.deleted ? 0 : 1) + t.replies.length, 0), open: g.key === openKey }));
    if (draft && !list.some((p) => p.key === keyOf(draft))) list.push({ block: draft.block, from: draft.from, to: draft.to, key: keyOf(draft), count: 0, open: true });
    return list;
  }, [groups, draft, openKey]);
  const decorate = useCallback((clean: JSONContent) => withOpinions(clean, placed), [placed]);

  const marker = (key: string) => area.current?.querySelector<HTMLElement>(`[data-op-key="${key}"]`) ?? null;
  const close = useCallback((focus = true) => {
    const from = focus && openKey ? area.current?.querySelector<HTMLElement>(`[data-op-key="${openKey}"]`) : null;
    setOpenKey(null);
    setDraft(null);
    from?.focus({ preventScroll: true });
  }, [openKey]);

  // The box hangs right under the ▼. It is measured again when the window changes or the text above it grows (photos loading).
  useLayoutEffect(() => {
    const root = area.current;
    if (!openKey || !root) { setBoxAt(null); return; }
    const put = () => {
      const m = marker(openKey)?.getBoundingClientRect();
      if (!m) return;
      const r = root.getBoundingClientRect();
      const next = { top: m.bottom - r.top, left: m.left - r.left };
      setBoxAt((now) => (now && now.top === next.top && now.left === next.left ? now : next));
    };
    put();
    window.addEventListener("resize", put);
    const grown = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(put);
    grown?.observe(root);
    return () => { window.removeEventListener("resize", put); grown?.disconnect(); };
  }, [openKey, placed]);

  // [의견 달기] follows the selection; `selectionchange` is the one event mouse, touch handles and keyboard all send.
  useEffect(() => {
    if (!canWrite) return;
    let timer = 0;
    const look = () => {
      const sel = window.getSelection();
      const body = area.current?.querySelector<HTMLElement>(".bl-post-body");
      const root = area.current;
      if (!sel || sel.isCollapsed || !sel.rangeCount || !body || !root || !sel.anchorNode || !body.contains(sel.anchorNode)) { setPick(null); return; }
      const range = sel.getRangeAt(0);
      const spot = pickedSpot(body, range);
      const rects = range.getClientRects?.();
      const last = rects?.length ? rects[rects.length - 1] : null;
      const r = root.getBoundingClientRect();
      setPick(spot ? { ...spot, at: { top: (last?.bottom ?? r.top) - r.top, left: (last?.right ?? r.left) - r.left } } : null);
    };
    const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(look, 150); };
    document.addEventListener("selectionchange", wait);
    return () => { document.removeEventListener("selectionchange", wait); window.clearTimeout(timer); };
  }, [canWrite]);

  const start = () => {
    if (!pick) return;
    if ([...blocks[pick.block].slice(pick.from, pick.to)].length > QUOTE_MAX) { say?.(`문장은 ${QUOTE_MAX}자까지 고를 수 있어요.`); return; }
    setDraft({ block: pick.block, from: pick.from, to: pick.to, anchor: anchorAt(blocks[pick.block], pick.from, pick.to) });
    setOpenKey(keyOf(pick));
    setPick(null);
    window.getSelection()?.removeAllRanges();
  };

  const write = async (text: string, where: { anchor: OpinionAnchor } | { parentId: string }): Promise<string | null> => {
    const r = await api<Opinion>("POST", `/api/posts/${encodeURIComponent(postId)}/opinions`, { text, ...where });
    if (!r.ok) return r.error ?? "의견을 남기지 못했어요.";
    if ("anchor" in where) setThreads((all) => [...all, { ...r.data, anchor: where.anchor, replies: [] }]);
    else setThreads((all) => all.map((t) => (t.id === where.parentId ? { ...t, replies: [...t.replies, r.data] } : t)));
    return null;
  };
  const remove = async (id: string) => {
    if (!window.confirm("의견을 삭제할까요?")) return;
    const r = await api("DELETE", `/api/opinions/${encodeURIComponent(id)}`);
    if (!r.ok && r.status !== 404) { say?.(r.error ?? "의견을 지우지 못했어요."); return; }
    // The last one takes its ▼ away, so the box has nothing left to hang on.
    const left = threads
      .map((t) => (t.id === id ? { ...t, deleted: true, author: null, text: "", canDelete: false, canReport: false } : { ...t, replies: t.replies.filter((x) => x.id !== id) }))
      .filter((t) => !t.deleted || t.replies.length > 0);
    setThreads(left);
    if (open && !left.some((t) => open.threads.some((o) => o.id === t.id))) close(false);
    say?.("의견을 삭제했어요.");
  };

  const click = (e: MouseEvent<HTMLDivElement>) => {
    const m = (e.target as HTMLElement).closest<HTMLElement>("[data-op-key]");
    if (!m) return;
    if (m.dataset.opKey === openKey) { close(); return; }
    setDraft(null);
    setOpenKey(m.dataset.opKey ?? null);
  };
  const actions = { canWrite, onReply: (id: string, text: string) => write(text, { parentId: id }), onDelete: remove, onReport: setReport };

  return (
    <>
      <div ref={area} className="bl-op-area" onClick={click}>
        <RichDocView doc={doc} title={title} photoSizes={photoSizes} className={className} decorate={decorate} />
        {pick && (
          <button type="button" className="bl-op-add" style={{ top: pick.at.top, left: `max(${pick.at.left}px, var(--bl-op-add-w))` }} onPointerDown={(e) => e.preventDefault()} onClick={start}>
            <MessageSquarePlus size={icon.sm} aria-hidden /> 의견 달기
          </button>
        )}
        {open && boxAt && (
          <OpinionBox key={open.key} at={boxAt} quote={blocks[open.block].slice(open.from, open.to)} threads={open.threads} writing={draft !== null} paused={report !== null} loginHref={loginHref} actions={actions} onWrite={(text) => write(text, { anchor: open.anchor })} onClose={close} />
        )}
      </div>
      {lost.length > 0 && (
        <section className="bl-op-lost" aria-label="고쳐진 문장의 의견">
          <h2>고쳐진 문장의 의견 {lost.length}</h2>
          <p>글이 바뀌어 지금 글에서 찾을 수 없는 문장에 달린 의견이에요.</p>
          {lost.map((t) => (
            <div key={t.id} className="bl-op-lost-item">
              <blockquote>{t.anchor.quote}</blockquote>
              <OpinionThreads threads={[t]} actions={actions} />
            </div>
          ))}
        </section>
      )}
      {report && <ReportDialog target="opinion" targetId={report} onClose={() => setReport(null)} />}
    </>
  );
}

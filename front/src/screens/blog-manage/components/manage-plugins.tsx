// 플러그인 (Tistory /manage/plugins, measured 2026-11-20): "전체 플러그인 n" (the chosen kind in accent), a note, [보기 ⌄]
// (전체 · Best · 글쓰기 …) and 검색; cards 3 per row: coloured banner with the name (+ "사용중" tag), name, 3-line description,
// #tags. Pressing a card opens a window: name + tags, preview, description, [자세히 보기 ↗] and [해제] [적용].
// Plugins tied to outside brands (portal search, analytics) are left out; banners are drawn, not pictures (button_action.md 8-13).
// [적용]·[해제] save at once with PUT /api/blog/plugins/:id { on }; the on/off state comes from GET /api/blog/settings.
import { useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import { Dialog } from "@/ui/components/dialog";
import { PLUGIN_KINDS, PLUGINS } from "@/dummy/blog-manage";
import { useBlogCtx } from "@/contexts/blog-context";
import { putSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { ManageHead } from "./manage-head";
import { ManageDropdown } from "./manage-dropdown";

export function ManagePlugins() {
  const { b } = useBlogCtx();
  const [on, setOn] = useState<Set<string>>(() => new Set(PLUGINS.filter((p) => p.on).map((p) => p.id)));
  const [kind, setKind] = useState<(typeof PLUGIN_KINDS)[number]>("전체");
  const [q, setQ] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useBlogSettings((s) => setOn(new Set(Object.entries(s.plugins).filter(([, p]) => p.on).map(([id]) => id))));
  const shown = PLUGINS.filter((p) => (kind === "전체" || (p.tags as readonly string[]).includes(kind)) && (!q || p.name.includes(q)));
  const plugin = PLUGINS.find((p) => p.id === open);
  const turn = (id: string, value: boolean) => {
    putSettingsThen({ path: `/api/blog/plugins/${encodeURIComponent(id)}`, body: { on: value } }, () => {
      setOn((s) => { const n = new Set(s); if (value) n.add(id); else n.delete(id); return n; });
      setOpen(null);
    }, b.say);
  };
  return (
    <section className="bm-page">
      <ManageHead title="플러그인" accent={kind} count={shown.length} />
      <div className="bm-box bm-box-note is-split">
        {q !== null
          ? <form className="bm-inline-search" role="search" onSubmit={(e) => e.preventDefault()}><input autoFocus value={q} placeholder="플러그인 검색" aria-label="플러그인 검색" onChange={(e) => setQ(e.target.value)} /><button type="button" className="bm-text-button" onClick={() => setQ(null)}>닫기</button></form>
          : <p>기본 기능 외에 플러그인으로 블로그를 더욱 풍성하게 사용할 수 있습니다.</p>}
        <ManageDropdown label="보기" align="right" groups={[{ items: PLUGIN_KINDS.map((k) => ({ label: k, on: kind === k, onClick: () => setKind(k) })) }]} />
        <button type="button" className="bm-text-button" onClick={() => setQ("")}>검색 <Search size={icon.lg} aria-hidden /></button>
      </div>
      <ul className="bm-cards" aria-label="플러그인 목록">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" className="bm-plugin" onClick={() => setOpen(p.id)}>
              <span className={`bm-plugin-banner is-${p.tone}`}>{on.has(p.id) && <em>사용중</em>}{p.name}</span>
              <b>{p.name}</b>
              <span className="bm-plugin-text">{p.text}</span>
              <small>{p.tags.map((t) => `#${t}`).join(" ")}</small>
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={!!plugin} onClose={() => setOpen(null)} closeOnBackdrop className="bm-plugin-dialog" label={plugin?.name ?? "플러그인"}
        title={plugin && <>{plugin.name} <small>{plugin.tags.join(" ")}</small></>}>
        {plugin && (
          <>
            <div className={`bm-plugin-banner is-${plugin.tone} is-big`}>{plugin.name}</div>
            <p className="bm-plugin-desc">{plugin.text}</p>
            <div className="bm-plugin-foot">
              <button type="button" className="bm-text-button" onClick={() => b.say("플러그인 설명 페이지는 아직 만들지 않았어요")}>자세히 보기 <ExternalLink size={icon.xs} aria-hidden /></button>
              <span className="bm-button-row">
                <button type="button" className="bm-box-button is-wide" disabled={!on.has(plugin.id)} onClick={() => turn(plugin.id, false)}>해제</button>
                <button type="button" className="bm-box-button is-wide" onClick={() => turn(plugin.id, true)}>적용</button>
              </span>
            </div>
          </>
        )}
      </Dialog>
    </section>
  );
}

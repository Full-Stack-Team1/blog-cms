// ··· more panel (Naver blog app capture): icon + name in 4 columns. Only tools both Naver and Tistory have.
import { SpellCheck } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { DOC_ITEMS, type DocKey } from "@/utils/post-editor-config";

/** App order: 장소 first, then the rest of the PC toolbar without 사진 (it has its own camera button). */
const ORDER: Exclude<DocKey, "image">[] = ["map", "oglink", "quotation", "divider", "file", "code", "table", "markdown"];

export function MobileToolsPanel({ s, onDone }: { s: PostEditorState; onDone: () => void }) {
  const items = ORDER.map((key) => DOC_ITEMS.find((d) => d.kind !== "line" && d.key === key));
  return (
    <div className="pe-m-panel pe-m-tools" role="menu" aria-label="더보기">
      {items.map((d) => {
        if (!d || d.kind === "line") return null;
        const Icon = d.icon;
        return (
          <button key={d.key} type="button" role="menuitem" onClick={() => { onDone(); s.runTool(d.key as Exclude<DocKey, "image">); }}>
            <Icon size={icon.hero} aria-hidden /><span>{d.key === "map" ? "장소" : d.label}</span>
          </button>
        );
      })}
      <button type="button" role="menuitem" onClick={() => { onDone(); s.setSpellcheck(true); }}>
        <SpellCheck size={icon.hero} aria-hidden /><span>맞춤법 검사</span>
      </button>
    </div>
  );
}

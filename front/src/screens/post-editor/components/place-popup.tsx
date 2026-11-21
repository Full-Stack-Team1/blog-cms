// Place search window (NAVER-UI 3-21): 국내▾, search box, results left, map right, "지도에 직접 표시", 확인.
// Search and map are server work (map API), so until then the typed name is added as the place.
import { useState } from "react";
import { ChevronDown, MapPin, Minus, Plus, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { EditorPopup } from "./editor-popup";

export function PlacePopup({ s }: { s: PostEditorState }) {
  const [query, setQuery] = useState("");
  const [pin, setPin] = useState(false);
  const confirm = () => {
    if (!query.trim()) return s.say("장소를 검색하거나 지도에 직접 표시해 주세요.");
    s.insert("place", "image", { text: query.trim(), sub: "주소는 지도 API 연결 후 채워져요" });
    s.setPopup(null);
  };
  return (
    <EditorPopup size="wide" onClose={() => s.setPopup(null)}
      footer={<>
        <label className="pe-check"><input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> 지도에 직접 표시</label>
        <button type="button" className="pe-popup-confirm" onClick={confirm}>확인</button>
      </>}>
      <div className="pe-place-search">
        <button type="button" className="pe-place-region">국내 <ChevronDown size={icon.xs} aria-hidden /></button>
        <button type="button" className="pe-place-go" aria-label="검색" onClick={() => s.say("장소 검색은 아직 연결되지 않았어요 (button_action.md 2-9)")}><Search size={icon.md} /></button>
        <input value={query} placeholder="장소를 검색하세요." aria-label="장소 검색" onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="pe-place-body">
        <p className="pe-place-empty">원하시는 장소를 검색하거나 지도를<br />클릭해 직접 장소를 표시해보세요.</p>
        <div className="pe-place-map-panel" aria-label="지도">
          <MapPin size={icon.hero} aria-hidden />
          <div className="pe-map-zoom"><button type="button" aria-label="확대"><Plus size={icon.sm} /></button><button type="button" aria-label="축소"><Minus size={icon.sm} /></button></div>
          <span className="pe-map-scale">50m</span>
        </div>
      </div>
    </EditorPopup>
  );
}

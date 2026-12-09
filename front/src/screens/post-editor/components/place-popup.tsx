// Place search window (button_action.md 2-9): 네이버·구글 choice, search box, results left, the chosen place's map right, 확인.
// Search is GET /api/places/search (api/places.ts, harugil's Naver·Google search); the map is PlaceMap. 확인 adds a 장소
// block, or with 편집 on a selected 장소 block, replaces its place.
import { useState, type FormEvent } from "react";
import { MapPin, Search } from "lucide-react";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import type { Block } from "@/utils/post-editor-config";
import { api } from "@/utils/api";
import { PlaceMap } from "@/components/map/place-map";
import type { MapProvider } from "@/utils/map-sdk";
import { EditorPopup } from "./editor-popup";

type Place = NonNullable<Block["place"]> & { category: string };
const PROVIDERS: { value: MapProvider; label: string }[] = [{ value: "naver", label: "네이버" }, { value: "google", label: "구글" }];

export function PlacePopup({ s }: { s: PostEditorState }) {
  const editing = s.current?.type === "place" ? s.current : null;
  const [provider, setProvider] = useState<MapProvider>(editing?.place?.provider ?? "naver");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Place | null>(null);

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (q.length < 2) return s.say("검색어를 두 글자 이상 입력해 주세요.");
    setBusy(true);
    const r = await api<{ places: Place[] }>("GET", `/api/places/search?q=${encodeURIComponent(q)}&provider=${provider}`);
    setBusy(false);
    if (!r.ok) { setResults([]); return s.say(r.error ?? "장소를 찾지 못했어요."); }
    setResults(r.data.places);
    setPicked(r.data.places[0] ?? null);
  };
  const confirm = () => {
    if (!picked) return s.say("장소를 검색해서 골라 주세요.");
    const place = { id: picked.id, name: picked.name, address: picked.address, lat: picked.lat, lng: picked.lng, provider: picked.provider };
    if (editing) s.update(editing.id, { place, text: place.name, sub: place.address });
    else s.insert("place", "image", { place, text: place.name, sub: place.address });
    s.setPopup(null);
  };

  return (
    <EditorPopup size="wide" title="장소" onClose={() => s.setPopup(null)}
      footer={<button type="button" className="pe-popup-confirm" onClick={confirm} disabled={!picked}>확인</button>}>
      <form className="pe-place-search" role="search" onSubmit={(e) => void search(e)}>
        <select className="pe-place-region" value={provider} aria-label="지도" onChange={(e) => { setProvider(e.target.value as MapProvider); setResults(null); setPicked(null); }}>
          {PROVIDERS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <button type="submit" className="pe-place-go" aria-label="검색" disabled={busy}><Search size={icon.md} /></button>
        <input value={query} placeholder="장소를 검색하세요." aria-label="장소 검색" maxLength={100} onChange={(e) => setQuery(e.target.value)} />
      </form>
      <div className="pe-place-body">
        {results === null || results.length === 0 ? (
          <p className="pe-place-empty">{busy ? "찾는 중이에요…" : results ? "검색 결과가 없어요." : "원하시는 장소를 검색해 보세요."}</p>
        ) : (
          <ul className="pe-place-results" aria-label="검색 결과">
            {results.map((p) => (
              <li key={p.id}>
                <button type="button" className={`pe-place-result${picked?.id === p.id ? " is-selected" : ""}`} aria-pressed={picked?.id === p.id} onClick={() => setPicked(p)}>
                  <strong>{p.name}</strong>
                  {p.category && <small>{p.category}</small>}
                  <span>{p.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="pe-place-map-panel" aria-label="지도">
          {picked ? <PlaceMap key={picked.id} place={picked} className="pe-place-live" /> : <MapPin size={icon.hero} aria-hidden />}
        </div>
      </div>
    </EditorPopup>
  );
}

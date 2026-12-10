// Naver·Google map scripts for the 장소 map (adapted from vscodereader/harugil apps/web/src/components/map-canvas.tsx).
// The browser keys come from GET /api/places/config (api/places.ts), once per page.
import { api } from "@/utils/api";

export type MapProvider = "naver" | "google";
export type PlaceConfig = { naverMapKeyId: string | null; googleMapsKey: string | null; odsayUriKey: string | null };

const SCRIPT_TIMEOUT_MS = 12_000;
const loaders = new Map<string, Promise<void>>();

/** Adds the map script once; a failed or slow load can be tried again. */
export function loadScript(id: string, url: string): Promise<void> {
  const known = loaders.get(id);
  if (known) return known;
  const promise = new Promise<void>((resolve, reject) => {
    document.getElementById(id)?.remove();
    const s = document.createElement("script");
    s.id = id;
    s.src = url;
    s.async = true;
    const timer = setTimeout(() => { s.remove(); loaders.delete(id); reject(new Error("지도 로딩이 늦어지고 있어요.")); }, SCRIPT_TIMEOUT_MS);
    s.onload = () => { clearTimeout(timer); resolve(); };
    s.onerror = () => { clearTimeout(timer); loaders.delete(id); reject(new Error("지도를 불러오지 못했어요.")); };
    document.head.appendChild(s);
  });
  loaders.set(id, promise);
  return promise;
}

let config: Promise<PlaceConfig> | null = null;
/** The browser map keys and the ODsay URI key (null where not set up). */
export function placeConfig(): Promise<PlaceConfig> {
  config ??= api<PlaceConfig>("GET", "/api/places/config").then((r) => (r.ok ? r.data : { naverMapKeyId: null, googleMapsKey: null, odsayUriKey: null }));
  return config;
}

/** Loads the map script for that provider; false when its key is not set up. */
export async function loadMap(provider: MapProvider): Promise<boolean> {
  const c = await placeConfig();
  if (provider === "naver") {
    if (!c.naverMapKeyId) return false;
    await loadScript("naver-sdk", `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(c.naverMapKeyId)}`);
  } else {
    if (!c.googleMapsKey) return false;
    await loadScript("google-sdk", `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(c.googleMapsKey)}&language=ko&region=KR`);
  }
  return true;
}

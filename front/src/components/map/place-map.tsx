// A movable map (in-post maps can be dragged and zoomed, 공동작업규칙 4절). Adapted from vscodereader/harugil
// map-canvas.tsx: same script loading, map options and auth-failure message; the place pin, and with 길찾기 the
// 출발지 pin "S" and the route lines, fitted into view. Without a map key (or in tests) it shows a link instead.
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { icon, mapRoute } from "@/ui/theme";
import { loadMap, type MapProvider } from "@/utils/map-sdk";
import type { Coordinate } from "@/utils/place-route";

// The map scripts have no types in this project, so they are read as any.
type MapWindow = Window & { naver?: any; google?: any; navermap_authFailure?: () => void; gm_authFailure?: () => void };
const ZOOM = { naver: 16, google: 16 };

export type MapPlace = { name: string; address: string; lat: number; lng: number; provider: MapProvider };

/** The place on the provider's own map site. */
export const placeLink = (p: MapPlace) => p.provider === "google"
  ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
  : `https://map.naver.com/p/search/${encodeURIComponent(p.name)}`;

type Props = {
  place: MapPlace;
  className?: string;
  /** 길찾기 출발지 (pin "S"). */
  origin?: (Coordinate & { name: string }) | null;
  /** Route lines to draw, in one colour. */
  paths?: Coordinate[][];
  color?: string;
};

export function PlaceMap({ place, className = "", origin = null, paths = [], color = mapRoute.transit }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const { lat, lng, provider, name } = place;

  useEffect(() => {
    let dead = false;
    const w = window as MapWindow;
    const authKey = provider === "naver" ? "navermap_authFailure" : "gm_authFailure";
    const previous = w[authKey];
    w[authKey] = () => { if (!dead) setState("error"); };
    setState("loading");
    let destroy = () => {};
    void loadMap(provider).then((loaded) => {
      if (dead || !host.current) return;
      if (!loaded) { setState("none"); return; }
      if (provider === "naver" && w.naver?.maps) {
        const at = new w.naver.maps.LatLng(lat, lng);
        const m = new w.naver.maps.Map(host.current, { center: at, zoom: ZOOM.naver, zoomControl: true, zoomControlOptions: { position: w.naver.maps.Position.RIGHT_CENTER } });
        new w.naver.maps.Marker({ map: m, position: at, title: name });
        map.current = m;
        destroy = () => m.destroy();
      } else if (provider === "google" && w.google?.maps) {
        const m = new w.google.maps.Map(host.current, { center: { lat, lng }, zoom: ZOOM.google, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, gestureHandling: "cooperative" });
        new w.google.maps.Marker({ map: m, position: { lat, lng }, title: name });
        map.current = m;
      } else { setState("error"); return; }
      setState("ready");
    }).catch(() => { if (!dead) setState("error"); });
    return () => { dead = true; w[authKey] = previous; map.current = null; destroy(); host.current?.replaceChildren(); };
  }, [lat, lng, provider, name]);

  // 출발지 pin and route lines (harugil map-canvas.tsx markers and polylines), then everything fitted into view.
  useEffect(() => {
    const m = map.current;
    if (state !== "ready" || !m) return;
    const w = window as MapWindow;
    const remove: (() => void)[] = [];
    const points: Coordinate[] = [{ lat, lng }, ...(origin ? [origin] : []), ...paths.flat()];
    if (provider === "naver" && w.naver?.maps) {
      const N = w.naver.maps;
      if (origin) {
        const pin = new N.Marker({
          map: m, position: new N.LatLng(origin.lat, origin.lng), title: origin.name,
          icon: { content: `<span class="pl-map-origin" style="background:${mapRoute.origin};color:${mapRoute.onPin}">S</span>`, anchor: new N.Point(12, 12) },
        });
        remove.push(() => pin.setMap(null));
      }
      for (const path of paths) {
        if (path.length < 2) continue;
        const line = new N.Polyline({ map: m, path: path.map((c) => new N.LatLng(c.lat, c.lng)), strokeColor: color, strokeWeight: mapRoute.weight, strokeOpacity: mapRoute.opacity });
        remove.push(() => line.setMap(null));
      }
      if (points.length > 1) {
        const bounds = new N.LatLngBounds(new N.LatLng(lat, lng), new N.LatLng(lat, lng));
        for (const p of points) bounds.extend(new N.LatLng(p.lat, p.lng));
        m.fitBounds(bounds);
      }
    } else if (provider === "google" && w.google?.maps) {
      const G = w.google.maps;
      if (origin) {
        const pin = new G.Marker({
          map: m, position: origin, title: origin.name, label: { text: "S", color: mapRoute.onPin },
          icon: { path: G.SymbolPath.CIRCLE, scale: 10, fillColor: mapRoute.origin, fillOpacity: 1, strokeWeight: 2, strokeColor: mapRoute.onPin },
        });
        remove.push(() => pin.setMap(null));
      }
      for (const path of paths) {
        if (path.length < 2) continue;
        const line = new G.Polyline({ map: m, path, strokeColor: color, strokeWeight: mapRoute.weight, strokeOpacity: mapRoute.opacity });
        remove.push(() => line.setMap(null));
      }
      if (points.length > 1) {
        const bounds = new G.LatLngBounds();
        for (const p of points) bounds.extend(p);
        m.fitBounds(bounds);
      }
    }
    return () => { for (const r of remove) r(); };
  }, [state, origin, paths, color, provider, lat, lng]);

  return (
    <div className={`pl-map ${className}`}>
      <div ref={host} className="pl-map-canvas" role="region" aria-label={`${name} 지도`} hidden={state === "none" || state === "error"} />
      {(state === "none" || state === "error") && (
        <a className="pl-map-fallback" href={placeLink(place)} target="_blank" rel="noopener noreferrer">
          <MapPin size={icon.hero} aria-hidden />
          <span>{state === "error" ? "지도를 불러오지 못했어요. 눌러서 지도에서 보기" : "지도에서 보기"}</span>
        </a>
      )}
    </div>
  );
}

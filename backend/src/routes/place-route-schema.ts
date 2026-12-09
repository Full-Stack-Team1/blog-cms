// 길찾기 (api/places.ts): inputs, call limits and turning each provider's answer into a RouteResult. Moved from
// vscodereader/harugil packages/api/src/index.ts (naverDriving · tmapWalking · googleRoute · googleSteps · decodePolyline)
// and store.ts (limits · periods · pointKey). No Workers imports, so it is unit-tested.
import type { Coordinate, RouteMode, RouteResult, RouteStep } from "@api/places";
import { ApiError } from "../http/errors";

export const ROUTE_MODE_LIST: readonly RouteMode[] = ["transit", "driving", "walking"];

export type QuotaProvider = "naverDirections" | "naverSearch" | "odsay" | "tmapPedestrian" | "googleRoutes" | "googleSearch";
type Limit = { day?: number; month?: number; label: string };
/** Google Places Text Search: 5,000 free a month. 161 a day × 31 days stays under it (harugil GOOGLE_SEARCH_CAP). */
const GOOGLE_SEARCH_CAP = { day: 161, month: 4991 };
/** Same defaults as harugil: below each provider's free allowance. */
export const LIMITS: Record<QuotaProvider, Limit> = {
  naverDirections: { label: "네이버 자동차 길찾기", day: 300, month: 5000 },
  naverSearch: { label: "네이버 장소 검색", day: 1000 },
  odsay: { label: "ODsay 대중교통", day: 30 },
  tmapPedestrian: { label: "TMAP 도보", day: 900 },
  googleRoutes: { label: "Google 경로", day: 100, month: 2000 },
  googleSearch: { label: "Google 장소 검색", ...GOOGLE_SEARCH_CAP },
};

/** Korea time: daily allowances reset at 00:00 KST (Google search at midnight Pacific, as Google counts it). */
export function periods(now: Date, provider: QuotaProvider) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: provider === "googleSearch" ? "America/Los_Angeles" : "Asia/Seoul" }).format(now);
  return { day, month: day.slice(0, 7) };
}

export const pointKey = (p: Coordinate) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

export function parsePoint(value: unknown, name: string): Coordinate {
  const m = typeof value === "string" ? /^(-?\d{1,2}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)$/.exec(value.trim()) : null;
  const lat = m ? Number(m[1]) : NaN, lng = m ? Number(m[2]) : NaN;
  if (!m || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new ApiError(400, "VALIDATION_FAILED", `${name} 값은 "위도,경도"로 보내 주세요.`);
  return { lat, lng };
}

export function parseMode(value: unknown): RouteMode {
  if (typeof value === "string" && (ROUTE_MODE_LIST as readonly string[]).includes(value)) return value as RouteMode;
  throw new ApiError(400, "VALIDATION_FAILED", "mode는 transit, driving, walking 중 하나로 보내 주세요.");
}

type Obj = Record<string, unknown>;
const object = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const number = (v: unknown): number => (v === null || v === undefined || v === "" ? NaN : Number(v));
const validPoint = (c: Coordinate) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180;
const clean = (v: unknown) => text(v).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").slice(0, 2000);

/** A route the provider could not give, with the sentence to show. */
export const unavailable = (mode: RouteMode, provider: string, message: string, extra: Partial<RouteResult> = {}): RouteResult => ({
  mode, provider, status: "unavailable", paths: [], steps: [], message, fetchedAt: new Date().toISOString(), ...extra,
});

/** Thrown when an answer cannot be read; the message is shown to the reader. */
export class RouteError extends Error {}

function good(mode: RouteMode, provider: string, minutes: number, meters: number, paths: Coordinate[][], steps: RouteStep[], extra: Partial<RouteResult> = {}): RouteResult {
  if (!Number.isFinite(minutes) || minutes < 0 || !Number.isFinite(meters) || meters < 0) throw new RouteError("경로의 시간·거리 응답을 확인할 수 없습니다.");
  return {
    mode, provider, status: "ok", minutes, meters,
    paths: paths.filter((p) => p.length >= 2 && p.every(validPoint)), steps, fetchedAt: new Date().toISOString(), ...extra,
  };
}

/** 네이버 Directions 5 (driving, trafast). */
export function fromNaverDriving(data: unknown): RouteResult {
  const d = object(data);
  if (d.code !== 0) throw new RouteError("네이버에서 해당 구간의 자동차 경로를 찾지 못했습니다.");
  const route = object(array(object(d.route).trafast)[0]), summary = object(route.summary);
  const path = array(route.path).map((p) => { const c = array(p); return { lng: number(c[0]), lat: number(c[1]) }; });
  return good("driving", "NAVER Maps", number(summary.duration) / 60000, number(summary.distance), [path],
    array(route.guide).map((g) => { const r = object(g); return { text: clean(r.instructions), distance: number(r.distance) }; }),
    { fare: typeof summary.tollFare === "number" ? summary.tollFare : undefined, fareLabel: "통행료", warning: "조회 시점의 교통 상황 기준입니다. 미래 교통 예측이 아닙니다." });
}

/** SK TMAP pedestrian route (GeoJSON features). */
export function fromTmapWalking(data: unknown): RouteResult {
  const features = array(object(data).features).map(object), summary = object(features[0]?.properties);
  if (!features.length) throw new RouteError("TMAP에서 해당 도보 경로를 찾지 못했습니다.");
  return good("walking", "TMAP", number(summary.totalTime) / 60, number(summary.totalDistance),
    features.filter((f) => object(f.geometry).type === "LineString")
      .map((f) => array(object(f.geometry).coordinates).map((c) => ({ lng: number(array(c)[0]), lat: number(array(c)[1]) }))),
    features.filter((f) => object(f.geometry).type === "Point").map((f) => ({ text: clean(object(f.properties).description) })).filter((s) => s.text.length > 0));
}

/** Google encoded polyline → points. */
export function decodePolyline(encoded: string): Coordinate[] {
  let i = 0, lat = 0, lng = 0;
  const out: Coordinate[] = [];
  const component = () => {
    let value = 0, shift = 0, byte = 0;
    do {
      if (i >= encoded.length || shift > 30) throw new RouteError("경로 좌표 형식이 올바르지 않습니다.");
      byte = encoded.charCodeAt(i++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < encoded.length) {
    lat += component();
    lng += component();
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}

const GOOGLE_STEP_KIND: Record<string, RouteStep["kind"]> = { WALK: "walk", TRANSIT: "transit", DRIVE: "drive", BICYCLE: "bicycle", TWO_WHEELER: "drive" };
/** Only plain #rgb/#rrggbb values from the provider are passed to CSS. */
const colour = (v: unknown) => { const c = text(v); return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : undefined; };

/** Google route steps → display steps; walking steps in a row become one "○○까지 걷기". */
export function googleSteps(route: Obj): RouteStep[] {
  const raw = array(route.legs).flatMap((l) => array(object(l).steps).map(object));
  const out: RouteStep[] = [], walks = new WeakSet<RouteStep>();
  raw.forEach((step, i) => {
    const kind = GOOGLE_STEP_KIND[text(step.travelMode)], instruction = clean(object(step.navigationInstruction).instructions);
    const minutes = parseFloat(text(step.staticDuration)) / 60 || undefined, meters = number(step.distanceMeters);
    const distance = Number.isFinite(meters) ? meters : undefined;
    if (!step.transitDetails) {
      const last = out.at(-1);
      if (kind === "walk" && last && walks.has(last) && !instruction) {
        last.minutes = (last.minutes ?? 0) + (minutes ?? 0) || undefined;
        last.distance = (last.distance ?? 0) + (distance ?? 0) || undefined;
        return;
      }
      if (kind === "walk" && !instruction) {
        const next = raw.slice(i + 1).find((s) => s.transitDetails || s.travelMode !== "WALK");
        const to = next?.transitDetails ? clean(object(object(object(next.transitDetails).stopDetails).departureStop).name) || undefined : undefined;
        const walk: RouteStep = { kind, text: to ? `${to}까지 걷기` : "목적지까지 걷기", to, minutes, distance };
        walks.add(walk);
        out.push(walk);
        return;
      }
      out.push({ kind, text: instruction || (kind === "walk" ? "걸어서 이동" : "이동"), minutes, distance });
      return;
    }
    const t = object(step.transitDetails), stop = object(t.stopDetails), line = object(t.transitLine), times = object(t.localizedValues);
    const headway = parseFloat(text(t.headway)) / 60, stops = number(t.stopCount);
    const from = clean(object(stop.departureStop).name) || undefined, to = clean(object(stop.arrivalStop).name) || undefined;
    out.push({
      kind: "transit", text: instruction || (from && to ? `${from} → ${to}` : "대중교통"),
      line: clean(line.nameShort || line.name) || undefined, lineName: clean(line.name) || undefined,
      lineColor: colour(line.color), lineTextColor: colour(line.textColor),
      vehicle: clean(object(object(line.vehicle).name).text) || undefined,
      agency: array(line.agencies).map((x) => clean(object(x).name)).filter(Boolean).join(", ") || undefined,
      from, to, stops: Number.isFinite(stops) ? stops : undefined, headsign: clean(t.headsign) || undefined,
      departAt: clean(object(object(times.departureTime).time).text) || undefined,
      arriveAt: clean(object(object(times.arrivalTime).time).text) || undefined,
      headwayMinutes: Number.isFinite(headway) ? Math.round(headway) : undefined, minutes, distance,
    });
  });
  return out;
}

/** Google Routes API computeRoutes answer. */
export function fromGoogleRoute(data: unknown, mode: RouteMode): RouteResult {
  const route = object(array(object(data).routes)[0]);
  if (!route.duration) throw new RouteError("Google이 이 지역·이동수단의 경로를 제공하지 않습니다. 국내에서는 네이버 지도로 바꿔 보세요.");
  const steps = googleSteps(route), transitSteps = steps.filter((s) => s.kind === "transit");
  const fare = object(object(route.travelAdvisory).transitFare), fareUnits = number(fare.units);
  return good(mode, "Google Maps", parseFloat(text(route.duration)) / 60, number(route.distanceMeters),
    [decodePolyline(text(object(route.polyline).encodedPolyline))], steps, {
      departAt: transitSteps[0]?.departAt, arriveAt: transitSteps.at(-1)?.arriveAt,
      ...(Number.isFinite(fareUnits) && text(fare.currencyCode) === "KRW" ? { fare: fareUnits, fareLabel: "Google 요금" } : {}),
      warning: array(route.warnings).map(text).join(" ") || "Google Maps 제공. 국내 이동수단별 지원 범위에 따라 결과가 없을 수 있습니다.",
    });
}

/** The provider's name shown when it fails. */
export const providerName = (provider: "naver" | "google", mode: RouteMode) =>
  provider === "google" ? "Google Maps" : mode === "driving" ? "NAVER Maps" : mode === "walking" ? "TMAP" : "ODsay";

/** Which call limit a route uses. */
export const routeQuota = (provider: "naver" | "google", mode: RouteMode): QuotaProvider =>
  provider === "google" ? "googleRoutes" : mode === "driving" ? "naverDirections" : mode === "walking" ? "tmapPedestrian" : "odsay";

/** A saved route is reused for a week (traffic and timetables change). */
export const ROUTE_CACHE_DAYS = 7;

// 길찾기 (api/places.ts RouteResult): types, the route call and ODsay in the browser. The ODsay part is
// vscodereader/harugil packages/api/src/transit-browser.ts (transitWithUriKey): ODsay's server key needs a fixed IP,
// which Workers do not have, so the reader's browser asks ODsay with the URI key after POST /api/places/transit-call
// counts the call against the daily limit.
import { api } from "@/utils/api";
import { placeConfig } from "@/utils/map-sdk";

export const ROUTE_MODES = ["transit", "driving", "walking"] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];
export const MODE_LABEL: Record<RouteMode, string> = { transit: "대중교통", driving: "자동차", walking: "도보" };
export type Coordinate = { lat: number; lng: number };
export type RouteStep = {
  text: string; minutes?: number; distance?: number; line?: string; kind?: "walk" | "transit" | "drive" | "bicycle";
  vehicle?: string; lineName?: string; lineColor?: string; lineTextColor?: string; agency?: string; from?: string; to?: string;
  stops?: number; headsign?: string; departAt?: string; arriveAt?: string; headwayMinutes?: number;
};
export type RouteResult = {
  mode: RouteMode; status: "ok" | "unavailable"; provider: string; minutes?: number; meters?: number; fare?: number; fareLabel?: string;
  paths: Coordinate[][]; steps: RouteStep[]; departAt?: string; arriveAt?: string; message?: string; warning?: string; fetchedAt: string; browser?: boolean;
};

/** harugil duration(): "12분", "1시간 5분". */
export function duration(minutes?: number) {
  if (minutes === undefined) return "조회 불가";
  if (minutes === 0) return "0분";
  return minutes < 60 ? `${Math.ceil(minutes)}분` : `${Math.floor(minutes / 60)}시간 ${Math.ceil(minutes % 60)}분`;
}
/** harugil distance(): "350m", "4.2km". */
export function distance(meters?: number) {
  return meters === undefined ? "—" : meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(1)}km`;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const num = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));
const clean = (v: unknown) => str(v).replace(/<[^>]*>/g, "").slice(0, 200);
const valid = (c: Coordinate) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180;

function pathsFromLane(value: unknown): Coordinate[][] {
  return arr(obj(value).lane)
    .flatMap((l) => arr(obj(l).section).map((s) => arr(obj(s).graphPos).map((c) => ({ lng: num(obj(c).x), lat: num(obj(c).y) }))))
    .filter((p) => p.length >= 2 && p.every(valid));
}

/** ODsay searchPubTransPathT (도시 안) or maasRP (시외 포함) with the URI key, then loadLane for the line shapes. */
export async function transitWithUriKey(a: Coordinate, b: Coordinate, key: string, beforeCall: () => Promise<void>, fetcher: typeof fetch = fetch): Promise<RouteResult> {
  async function query(endpoint: string, params: Record<string, string>) {
    const url = new URL(`https://api.odsay.com/v1/api/${endpoint}`);
    url.search = new URLSearchParams({ ...params, apiKey: key, output: "json" }).toString();
    await beforeCall();
    const response = await fetcher(url.href, { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 429 ? "ODsay 무료 호출 한도에 도달했습니다." : "ODsay URI 키·등록 주소·API 권한을 확인해 주세요.");
    const data = obj(await response.json());
    if (data.error) throw new Error(clean(obj(data.error).msg) || "ODsay에서 이 구간의 대중교통 경로를 찾지 못했습니다.");
    return obj(data.result);
  }
  const base = { SX: String(a.lng), SY: String(a.lat), EX: String(b.lng), EY: String(b.lat) };
  const result = await query("searchPubTransPathT", { ...base, OPT: "0", SearchPathType: "0" });
  const urban = arr(result.path).map(obj)
    .filter((p) => [1, 2, 3].includes(num(p.pathType)) && Number.isFinite(num(obj(p.info).totalTime)))
    .sort((x, y) => num(obj(x.info).totalTime) - num(obj(y.info).totalTime))[0];
  let minutes: number, meters: number, fare: number | undefined;
  let steps: RouteStep[] = [], paths: Coordinate[][] = [];
  let warning = "조회 시점의 대중교통 경로입니다. 미래 운행은 보장하지 않습니다.";
  if (urban) {
    const info = obj(urban.info);
    minutes = num(info.totalTime);
    meters = num(info.totalDistance);
    fare = Number.isFinite(num(info.payment)) ? num(info.payment) : undefined;
    steps = arr(urban.subPath).map((s) => {
      const part = obj(s), type = num(part.trafficType), lane = obj(arr(part.lane)[0]);
      return {
        text: type === 3 ? `도보 이동 ${num(part.distance) || 0}m` : `${clean(part.startName)} → ${clean(part.endName)}`,
        line: type === 1 ? clean(lane.name) : type === 2 ? `${clean(lane.busNo)} 버스` : undefined,
        minutes: num(part.sectionTime) || undefined,
        distance: num(part.distance) || undefined,
      };
    });
    if (info.mapObj) {
      try {
        const mapObject = str(info.mapObj).replace(/^[-\d.]+:[-\d.]+@/, "");
        paths = pathsFromLane(await query("loadLane", { mapObject: `0:0@${mapObject}` }));
      } catch {
        warning += " 노선 경로선은 제공되지 않았습니다.";
      }
    }
    if (steps.some((s) => s.text.startsWith("도보"))) warning += " 연결 도보 구간은 선 없이 단계로 표시됩니다.";
  } else {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const searchTime = ["year", "month", "day", "hour", "minute"].map((t) => parts.find((p) => p.type === t)?.value ?? "").join("");
    const maas = await query("maasRP", { ...base, SearchTime: searchTime, SearchMethod: "2" });
    const route = arr(maas.paths).map(obj).filter((p) => num(p.pathType) === 2).sort((x, y) => num(x.totalTime) - num(y.totalTime))[0];
    if (!route) throw new Error("ODsay에서 이 구간의 대중교통 경로를 찾지 못했습니다.");
    minutes = num(route.totalTime);
    meters = num(route.totalDistance);
    fare = Number.isFinite(num(route.totalPayment)) ? num(route.totalPayment) : undefined;
    const names: Record<number, string> = { 4: "열차", 5: "고속버스", 6: "시외버스", 7: "항공" };
    for (const raw of arr(route.rps)) {
      const leg = obj(raw), type = num(leg.trafficType), lane = obj(arr(leg.lane)[0]);
      steps.push({
        text: type === 3 ? `도보 이동 ${num(leg.distance) || 0}m` : `${clean(leg.startName)} → ${clean(leg.endName)}`,
        line: clean(lane.busNo || lane.name) || names[type],
        minutes: num(leg.duration) || undefined,
      });
      for (const segment of arr(leg.routes)) {
        const points = arr(obj(segment).xyInfos).map((v) => ({ lng: num(obj(v).x), lat: num(obj(v).y) }));
        if (points.length >= 2 && points.every(valid)) paths.push(points);
      }
    }
    if (route.mapObj) {
      try {
        const mapObject = str(route.mapObj).replace(/^[-\d.]+:[-\d.]+@/, "");
        paths.push(...pathsFromLane(await query("loadLane", { mapObject: `0:0@${mapObject}` })));
      } catch {
        warning += " 제공되지 않은 시외·철도 노선은 단계 안내로 표시합니다.";
      }
    }
  }
  if (!Number.isFinite(minutes) || !Number.isFinite(meters)) throw new Error("ODsay 경로의 시간·거리 정보가 없습니다.");
  return {
    mode: "transit", status: "ok", provider: "ODsay", minutes, meters, fare, fareLabel: fare === undefined ? undefined : "예상 교통비",
    paths, steps, warning, fetchedAt: new Date().toISOString(),
  };
}

/** What the route panel shows: a route, a sign-in request, or a sentence. */
export type RouteAnswer = { kind: "route"; route: RouteResult } | { kind: "login" } | { kind: "error"; message: string };

const point = (c: Coordinate) => `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;

/** GET /api/places/route, and for Naver 대중교통 the ODsay call in the browser. */
export async function findRoute(from: Coordinate, to: Coordinate, mode: RouteMode, provider: "naver" | "google"): Promise<RouteAnswer> {
  const r = await api<RouteResult>("GET", `/api/places/route?from=${point(from)}&to=${point(to)}&mode=${mode}&provider=${provider}`);
  if (r.status === 401) return { kind: "login" };
  if (!r.ok) return { kind: "error", message: r.error ?? "경로를 찾지 못했어요." };
  if (!r.data.browser) return { kind: "route", route: r.data };
  const key = (await placeConfig()).odsayUriKey;
  if (!key) return { kind: "route", route: { ...r.data, browser: false, message: "대중교통 길찾기가 아직 설정되지 않았습니다." } };
  try {
    const route = await transitWithUriKey(from, to, key, async () => {
      const c = await api<{ ok: boolean; error?: string }>("POST", "/api/places/transit-call", {});
      if (c.status === 401) throw new Error("로그인이 필요합니다.");
      if (!c.ok || !c.data.ok) throw new Error(c.data?.error ?? c.error ?? "대중교통 길찾기를 지금은 쓸 수 없어요.");
    });
    return { kind: "route", route };
  } catch (e) {
    return { kind: "route", route: { ...r.data, browser: false, message: e instanceof Error ? e.message : "대중교통 경로를 찾지 못했어요." } };
  }
}

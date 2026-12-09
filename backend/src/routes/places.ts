// 장소 검색·지도 설정 (api/places.ts). Mounted at /api/places. The search keys stay on the server (wrangler secret / .dev.vars);
// the map keys sent to the browser are browser keys limited to this site's address in the Naver·Google consoles.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PlaceConfig, PlaceSearchResult, RouteResult, TransitCallAnswer } from "@api/places";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { GOOGLE_PAGE_SIZE, NAVER_DISPLAY, fromGoogle, fromNaver, parseProvider, parseQuery } from "./places-schema";
import { spend, readRoute, saveRoute } from "./place-api-store";
import {
  RouteError, fromGoogleRoute, fromNaverDriving, fromTmapWalking, parseMode, parsePoint, pointKey, providerName, routeQuota, unavailable,
} from "./place-route-schema";

const TIMEOUT_MS = 8000;
const secret = (name: string): string | null => {
  const v = (env as unknown as Record<string, unknown>)[name];
  return typeof v === "string" && v ? v : null;
};
const notReady = (what: string) => new ApiError(503, "INTERNAL", `${what} 검색이 아직 설정되지 않았습니다.`);

async function call(url: string, init: RequestInit): Promise<unknown> {
  let r: Response;
  try {
    // Workers는 redirect "error"를 지원하지 않아 fetch가 바로 실패한다. "manual"로 받고 3xx는 아래 !r.ok에서 실패 처리한다.
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" });
  } catch (e) {
    console.error("place api fetch failed", e instanceof Error ? e.message : e);
    throw new ApiError(502, "INTERNAL", "장소 검색 서비스가 응답하지 않습니다. 잠시 후 다시 해 주세요.");
  }
  if (r.status === 429) throw new ApiError(429, "TOO_MANY_REQUESTS", "장소 검색 한도에 도달했습니다. 잠시 후 다시 해 주세요.");
  if (!r.ok) {
    console.error("place search failed", r.status);
    throw new ApiError(502, "INTERNAL", "장소 검색에 실패했습니다.");
  }
  return r.json().catch(() => ({}));
}

export const placesRouter = Router();

placesRouter.get("/config", (_req, res) => {
  const config: PlaceConfig = { naverMapKeyId: secret("NAVER_MAP_CLIENT_ID"), googleMapsKey: secret("GOOGLE_MAPS_BROWSER_KEY"), odsayUriKey: secret("ODSAY_URI_KEY") };
  res.set("Cache-Control", "no-store");
  ok(res, config);
});

placesRouter.get("/search", async (req, res) => {
  requireUser(res);
  const provider = parseProvider(req.query.provider);
  const q = parseQuery(req.query.q);
  let result: PlaceSearchResult;
  if (provider === "naver") {
    const id = secret("NAVER_SEARCH_CLIENT_ID"), key = secret("NAVER_SEARCH_CLIENT_SECRET");
    if (!id || !key) throw notReady("네이버 장소");
    await spend("naverSearch");
    const url = new URL("https://naverapihub.apigw.ntruss.com/search/v1/local");
    url.search = new URLSearchParams({ query: q, display: String(NAVER_DISPLAY), sort: "random", format: "json" }).toString();
    result = { places: await fromNaver(await call(url.href, { headers: { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": key } })) };
  } else {
    const key = secret("GOOGLE_PLACES_API_KEY");
    if (!key) throw notReady("구글 장소");
    await spend("googleSearch");
    const data = await call("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.googleMapsUri",
      },
      body: JSON.stringify({ textQuery: q, languageCode: "ko", regionCode: "KR", pageSize: GOOGLE_PAGE_SIZE }),
    });
    result = { places: fromGoogle(data) };
  }
  res.set("Cache-Control", "no-store");
  ok(res, result);
});

/** Asks the provider for one route (harugil routeBundle for one mode). Problems come back as an "unavailable" route. */
async function askRoute(provider: "naver" | "google", mode: RouteResult["mode"], a: { lat: number; lng: number }, b: { lat: number; lng: number }): Promise<RouteResult> {
  if (provider === "google") {
    const key = secret("GOOGLE_ROUTES_API_KEY");
    if (!key) return unavailable(mode, "Google Maps", "구글 길찾기가 아직 설정되지 않았습니다.");
    await spend("googleRoutes");
    const loc = (p: { lat: number; lng: number }) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
    const data = await call("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline,routes.legs.steps,routes.travelAdvisory,routes.warnings",
      },
      body: JSON.stringify({
        origin: loc(a), destination: loc(b), travelMode: { driving: "DRIVE", transit: "TRANSIT", walking: "WALK" }[mode],
        languageCode: "ko", units: "METRIC", ...(mode === "driving" ? { routingPreference: "TRAFFIC_AWARE" } : {}),
      }),
    });
    return fromGoogleRoute(data, mode);
  }
  if (mode === "driving") {
    const id = secret("NAVER_MAP_CLIENT_ID"), key = secret("NAVER_MAP_CLIENT_SECRET");
    if (!id || !key) return unavailable(mode, "NAVER Maps", "네이버 자동차 길찾기가 아직 설정되지 않았습니다.");
    await spend("naverDirections");
    const url = new URL("https://maps.apigw.ntruss.com/map-direction/v1/driving");
    url.search = new URLSearchParams({ start: `${a.lng},${a.lat}`, goal: `${b.lng},${b.lat}`, option: "trafast" }).toString();
    return fromNaverDriving(await call(url.href, { headers: { "x-ncp-apigw-api-key-id": id, "x-ncp-apigw-api-key": key } }));
  }
  if (mode === "walking") {
    const appKey = secret("TMAP_APP_KEY");
    if (!appKey) return unavailable(mode, "TMAP", "도보 길찾기가 아직 설정되지 않았습니다.");
    await spend("tmapPedestrian");
    return fromTmapWalking(await call("https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1", {
      method: "POST",
      headers: { "Content-Type": "application/json", appKey },
      body: JSON.stringify({
        startX: a.lng, startY: a.lat, endX: b.lng, endY: b.lat, startName: encodeURIComponent("출발지"), endName: encodeURIComponent("도착지"),
        reqCoordType: "WGS84GEO", resCoordType: "WGS84GEO", searchOption: "0",
      }),
    }));
  }
  // 대중교통 (네이버 지도): ODsay's server key needs a fixed IP, which Workers do not have, so the browser asks ODsay with the
  // URI key (harugil transit-browser.ts) after POST /transit-call counts the call.
  if (!secret("ODSAY_URI_KEY")) return unavailable(mode, "ODsay", "대중교통 길찾기가 아직 설정되지 않았습니다.");
  return unavailable(mode, "ODsay", "브라우저에서 대중교통 경로를 찾는 중이에요.", { browser: true });
}

placesRouter.get("/route", async (req, res) => {
  requireUser(res);
  const provider = parseProvider(req.query.provider);
  const mode = parseMode(req.query.mode);
  const a = parsePoint(req.query.from, "from"), b = parsePoint(req.query.to, "to");
  const key = `${provider}/${mode}/${pointKey(a)}>${pointKey(b)}`;
  res.set("Cache-Control", "no-store");
  const saved = await readRoute(key);
  if (saved) return ok(res, saved);
  let result: RouteResult;
  try {
    result = await askRoute(provider, mode, a, b);
  } catch (e) {
    if (e instanceof ApiError && e.status === 429) throw e;
    const message = e instanceof RouteError ? e.message : e instanceof ApiError ? e.message : "경로 조회에 실패했습니다. 다시 해 주세요.";
    result = unavailable(mode, providerName(provider, mode), message);
  }
  if (result.status === "ok") await saveRoute(key, result);
  ok(res, result);
});

placesRouter.post("/transit-call", async (_req, res) => {
  requireUser(res);
  let answer: TransitCallAnswer;
  try {
    await spend("odsay");
    answer = { ok: true };
  } catch (e) {
    // A reached limit is an expected answer (harugil /api/transit "reserve"): the browser shows it and stops.
    if (e instanceof ApiError && e.status === 429) answer = { ok: false, error: e.message };
    else throw e;
  }
  ok(res, answer);
});

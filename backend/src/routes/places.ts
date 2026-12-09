// 장소 검색·지도 설정 (api/places.ts). Mounted at /api/places. The search keys stay on the server (wrangler secret / .dev.vars);
// the map keys sent to the browser are browser keys limited to this site's address in the Naver·Google consoles.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PlaceConfig, PlaceSearchResult } from "@api/places";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { GOOGLE_PAGE_SIZE, NAVER_DISPLAY, fromGoogle, fromNaver, parseProvider, parseQuery } from "./places-schema";

const TIMEOUT_MS = 8000;
const secret = (name: string): string | null => {
  const v = (env as unknown as Record<string, unknown>)[name];
  return typeof v === "string" && v ? v : null;
};
const notReady = (what: string) => new ApiError(503, "INTERNAL", `${what} 검색이 아직 설정되지 않았습니다.`);

async function call(url: string, init: RequestInit): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
  } catch {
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
  const config: PlaceConfig = { naverMapKeyId: secret("NAVER_MAP_CLIENT_ID"), googleMapsKey: secret("GOOGLE_MAPS_BROWSER_KEY") };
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
    const url = new URL("https://naverapihub.apigw.ntruss.com/search/v1/local");
    url.search = new URLSearchParams({ query: q, display: String(NAVER_DISPLAY), sort: "random", format: "json" }).toString();
    result = { places: await fromNaver(await call(url.href, { headers: { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": key } })) };
  } else {
    const key = secret("GOOGLE_PLACES_API_KEY");
    if (!key) throw notReady("구글 장소");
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

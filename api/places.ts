// 장소 검색·지도 (글쓰기 "장소", button_action.md 2-9; 공동작업규칙 4절 최성원). Route: backend/src/routes/places.ts.

export type PlaceProvider = "naver" | "google";

/** One search result. It goes into the post as a place node (id·name·address·lat·lng·provider). */
export type PlaceItem = {
  /** "naver:<hash>" or "google:<place id>", at most 100 characters. */
  id: string;
  name: string;
  address: string;
  category: string;
  lat: number;
  lng: number;
  provider: PlaceProvider;
  /** The place on Naver or Google Maps (https), or "". */
  url: string;
};

/** GET /api/places/search?q=&provider=naver|google (signed in). 2–100 characters; at most 10 results. */
export type PlaceSearchResult = { places: PlaceItem[] };

/** GET /api/places/config (public): browser map keys and the ODsay URI key, or null when not set up. All are browser keys limited to this site's address. */
export type PlaceConfig = { naverMapKeyId: string | null; googleMapsKey: string | null; odsayUriKey: string | null };

// ---- 길찾기 (vscodereader/harugil의 경로 기능을 옮김) ----

export const ROUTE_MODES = ["transit", "driving", "walking"] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];
export type Coordinate = { lat: number; lng: number };

/** One line of the step-by-step directions. kind and the transit fields come only from Google routes. */
export type RouteStep = {
  text: string;
  minutes?: number;
  distance?: number;
  line?: string;
  kind?: "walk" | "transit" | "drive" | "bicycle";
  vehicle?: string;
  lineName?: string;
  lineColor?: string;
  lineTextColor?: string;
  agency?: string;
  from?: string;
  to?: string;
  stops?: number;
  headsign?: string;
  departAt?: string;
  arriveAt?: string;
  headwayMinutes?: number;
};

/** One way of getting there. status "unavailable" carries the reason in message. */
export type RouteResult = {
  mode: RouteMode;
  status: "ok" | "unavailable";
  provider: string;
  minutes?: number;
  meters?: number;
  fare?: number;
  fareLabel?: string;
  paths: Coordinate[][];
  steps: RouteStep[];
  departAt?: string;
  arriveAt?: string;
  message?: string;
  warning?: string;
  fetchedAt: string;
  /** Naver transit: the server has no saved route, so the browser asks ODsay with its URI key (after POST /api/places/transit-call). */
  browser?: boolean;
};

/**
 * GET /api/places/route?from=lat,lng&to=lat,lng&provider=naver|google&mode=transit|driving|walking (signed in).
 * Naver: 자동차 = 네이버 Directions, 도보 = SK TMAP, 대중교통 = ODsay in the browser. Google: Routes API for all three.
 * The same route is answered from the saved copy; each provider has a daily (and monthly) call limit.
 */
export type RouteAnswer = RouteResult;

/** POST /api/places/transit-call (signed in): counts one ODsay call against the daily limit before the browser makes it. */
export type TransitCallAnswer = { ok: boolean; error?: string };

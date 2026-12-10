// 장소 검색 (api/places.ts): inputs and turning the Naver·Google answers into PlaceItem. Adapted from vscodereader/harugil
// (packages/api searchPlaces · googleSearchPlaces). No Workers imports, so it is unit-tested.
import type { PlaceItem, PlaceProvider } from "@api/places";
import { ApiError } from "../http/errors";

export const QUERY_MIN = 2;
export const QUERY_MAX = 100;
/** Results per search (Naver local search returns at most 5 at once). */
export const NAVER_DISPLAY = 5;
export const GOOGLE_PAGE_SIZE = 10;
/** Same limits as the place node in post-document.ts. */
const NAME_MAX = 100;
const ADDRESS_MAX = 200;

export function parseProvider(value: unknown): PlaceProvider {
  if (value === undefined || value === "naver") return "naver";
  if (value === "google") return "google";
  throw new ApiError(400, "VALIDATION_FAILED", "지도 제공처는 naver 또는 google로 보내 주세요.");
}

export function parseQuery(value: unknown): string {
  const q = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (q.length < QUERY_MIN || q.length > QUERY_MAX) throw new ApiError(400, "VALIDATION_FAILED", `검색어는 ${QUERY_MIN}~${QUERY_MAX}자로 입력해 주세요.`);
  return q;
}

type Obj = Record<string, unknown>;
const object = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const number = (v: unknown): number => (v === null || v === undefined || v === "" ? NaN : Number(v));
const validPoint = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Naver puts <b> around the matched words and HTML entities in titles. */
export function cleanText(v: unknown): string {
  return text(v).replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
}

/** Only https links to Naver or Google Maps are kept. */
export function safeLink(value: unknown, hosts: RegExp): string {
  try {
    const u = new URL(text(value));
    return u.protocol === "https:" && hosts.test(u.hostname) ? u.href : "";
  } catch {
    return "";
  }
}

/** A short stable id from the name and point (Naver results have none). */
async function shortHash(value: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...bytes.slice(0, 10)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Naver local search (naverapihub search/v1/local): mapx·mapy are WGS84 × 10^7. */
export async function fromNaver(data: unknown): Promise<PlaceItem[]> {
  const out: PlaceItem[] = [];
  for (const item of array(object(data).items)) {
    const r = object(item);
    const rawLat = number(r.mapy), rawLng = number(r.mapx);
    const lat = Math.abs(rawLat) > 90 ? rawLat / 1e7 : rawLat, lng = Math.abs(rawLng) > 180 ? rawLng / 1e7 : rawLng;
    const name = cleanText(r.title).slice(0, NAME_MAX);
    if (!name || !validPoint(lat, lng)) continue;
    out.push({
      id: `naver:${await shortHash(`${name}:${lat}:${lng}`)}`, name,
      address: cleanText(r.roadAddress || r.address).slice(0, ADDRESS_MAX), category: cleanText(r.category).slice(0, NAME_MAX),
      lat, lng, provider: "naver", url: safeLink(r.link, /(^|\.)(naver\.com|naver\.me)$/),
    });
  }
  return out;
}

/** Google Places API (New) Text Search. */
export function fromGoogle(data: unknown): PlaceItem[] {
  return array(object(data).places).flatMap((value): PlaceItem[] => {
    const p = object(value), at = object(p.location);
    const lat = number(at.latitude), lng = number(at.longitude);
    const name = cleanText(object(p.displayName).text).slice(0, NAME_MAX), id = text(p.id);
    if (!name || !id || `google:${id}`.length > 100 || !validPoint(lat, lng)) return [];
    const kind = text(p.primaryType);
    return [{
      id: `google:${id}`, name, address: cleanText(p.formattedAddress).slice(0, ADDRESS_MAX),
      category: /cafe|coffee|bakery/.test(kind) ? "카페" : /restaurant|food|meal/.test(kind) ? "식당" : kind.slice(0, NAME_MAX),
      lat, lng, provider: "google", url: safeLink(p.googleMapsUri, /(^|\.)google\.[a-z.]+$|^maps\.app\.goo\.gl$/),
    }];
  });
}

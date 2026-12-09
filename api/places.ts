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

/** GET /api/places/config (public): browser map keys, or null when that map is not set up. They are browser keys limited to this site's address. */
export type PlaceConfig = { naverMapKeyId: string | null; googleMapsKey: string | null };

-- 장소 검색·길찾기 (api/places.ts): 하루·월 호출 수와 저장한 경로 (vscodereader/harugil store.ts의 provider_usage·cache를 옮김).
CREATE TABLE place_api_usage (
  provider TEXT NOT NULL,
  period_kind TEXT NOT NULL CHECK (period_kind IN ('day', 'month')),
  period_key TEXT NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, period_kind, period_key)
);

CREATE TABLE place_route_cache (
  key TEXT PRIMARY KEY,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

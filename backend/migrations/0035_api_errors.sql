-- Migration number: 0035 	 2026-12-10
-- 운영 홈 "최근 오류" (docs/operator-design.md 3-1, api/admin-metrics.ts): 서버가 5xx로 답한 요청 한 건에 한 줄.
-- path는 id 자리를 :id로 바꾸고 쿼리를 뺀 주소라 개인 정보가 남지 않는다. 7일 지난 줄은 매시 정각 작업(scheduled.ts)이 지운다.
CREATE TABLE api_errors (
  id INTEGER PRIMARY KEY,
  method TEXT NOT NULL CHECK (length(method) BETWEEN 1 AND 10),
  path TEXT NOT NULL CHECK (length(path) BETWEEN 1 AND 200),
  status INTEGER NOT NULL CHECK (status BETWEEN 500 AND 599),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- 기간 안 오류 묶기와 오래된 줄 지우기.
CREATE INDEX api_errors_created ON api_errors (created_at);

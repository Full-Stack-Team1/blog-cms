# 응답 시간 측정 (#157)

명세 (3)-필수1 "인덱스 최적화·개선 전후 응답 시간 비교"를 누구나 같은 조건으로 다시 잴 수 있게 둔 스크립트입니다. 운영 코드(`src`)와 테스트에는 들어가지 않습니다.

| 파일 | 하는 일 |
| --- | --- |
| `seed.sql` | 측정 데이터: 측정 사용자 글 5,500(발행 5,000·임시저장 500, 발행 중 1/5 비공개), 다른 사용자 49명 × 100, 카테고리 10, 태그 15,000줄(50종), 알림 3,000 |
| `measure.mjs` | HTTP 응답 시간: 요청 17종 × (준비 5 + 측정 100), 평균·p50·p95 → `result-<이름>.md` |
| `dump.mjs` | 목록 응답(개수·순서·다음 쪽)을 `result-dump-<이름>.json`으로 저장 → 전후 파일이 같아야 함 |
| `query-bench.mjs` | DB 쿼리 시간만: 개선 전·후 DB 사본에 같은 쿼리를 번갈아 보냄. 두 DB의 결과가 다르면 멈춤 |

`state.json`(측정 사용자 id·쿠키), `result-*`, DB 사본은 커밋하지 않습니다(`.gitignore`).

## 순서 (backend 폴더에서)

```powershell
# 1) 빈 DB 만들기 (전: 0024 파일을 잠시 빼고, 후: 그대로)
pnpm exec wrangler d1 migrations apply blog-cms-db --local --config ../wrangler.jsonc --persist-to $env:TEMP/blog-perf-db
# 2) 서버 켜기 (.dev.vars는 테스트 값)
pnpm exec wrangler dev --config ../wrangler.jsonc --port 8789 --persist-to $env:TEMP/blog-perf-db
# 3) 다른 창: 측정 사용자 가입 → state.json
node perf/measure.mjs signup
# 4) seed.sql의 __H__를 state.json의 id로 바꾼 사본(seed-run.sql)을 넣기
pnpm exec wrangler d1 execute blog-cms-db --local --config ../wrangler.jsonc --persist-to $env:TEMP/blog-perf-db --file perf/seed-run.sql
# 5) 재기
node perf/dump.mjs before
node perf/measure.mjs measure before
```

- 요청 수 제한(1분 120회) 때문에 로그인 요청은 0.56초 간격, 비로그인 요청은 `cf-connecting-ip`를 바꿔 보냅니다. 시간은 요청 하나만 잽니다.
- **DB 쿼리 시간**: 서버를 끈 뒤 전·후 DB의 D1 파일(`v3/d1/miniflare-D1DatabaseObject/<해시>.sqlite`와 `-wal`)을 복사해서 `node perf/query-bench.mjs 전.sqlite 후.sqlite`. `-wal`을 빼고 복사하면 마이그레이션이 빠진 파일이 됩니다.
- 로컬 HTTP 시간은 컴퓨터 부하에 따라 같은 요청도 2배 넘게 흔들립니다(인덱스와 상관없는 카테고리·알림 요청으로 확인). 인덱스 효과는 DB 쿼리 시간 표로 보고, HTTP 표는 전후 차이가 그 흔들림보다 큰지만 봅니다.

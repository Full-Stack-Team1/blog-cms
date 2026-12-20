# blog-cms backend

API(TypeScript + Express)를 Cloudflare Workers에서 실행합니다. DB는 Cloudflare D1, 파일은 Cloudflare R2입니다.
설정 파일은 저장소 맨 위 [`/wrangler.jsonc`](../wrangler.jsonc) 하나입니다.

## 처음 실행

```powershell
cd backend
pnpm install
pnpm dev
```

- `pnpm install`이 끝나면 Workers 타입 파일(`worker-configuration.d.ts`)이 자동으로 만들어집니다. Git에는 올리지 않습니다.
- `pnpm dev`는 http://localhost:8787 에서 API를 띄웁니다. 확인: http://localhost:8787/api/health → `{"ok":true,"db":true,"r2":true}`
- 로컬 D1·R2는 wrangler가 내 컴퓨터(`.wrangler/`)에 만들어 쓰므로 Cloudflare 계정이 없어도 됩니다. 운영 D1·R2는 쓰지 않습니다.
- 화면까지 같이 보려면 먼저 `front`에서 `pnpm build`를 하면 같은 주소(예: http://localhost:8787/blog)로 화면이 나옵니다.

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `pnpm dev` | 로컬 서버 실행 |
| `pnpm check` | 타입 검사(Workers 타입을 다시 만든 뒤 `tsc`) |
| `pnpm types` | `wrangler.jsonc`를 바꾼 뒤 Workers 타입 다시 만들기 |
| `pnpm test` | 단위 테스트(vitest, `test/`) |
| `pnpm db:migrate:local` | 로컬 D1에 마이그레이션 적용 |

## 폴더

| 위치 | 내용 |
| --- | --- |
| `src/index.ts` | 시작 파일. Express 앱을 `cloudflare:node`의 `httpServerHandler`로 Workers에 연결 |
| `src/app.ts` | Express 앱. 영역별 라우터를 여기에 연결(`app.use("/api/posts", postsRouter)`) |
| `src/http/` | 공통 응답·오류·검증·요청 입구(같은 출처, 요청 수 제한), 쓰기 중복 방지(Idempotency-Key)·동시 수정(If-Match), 로그인 사용자(`auth.ts`)·다음 페이지 위치(`cursor.ts`) |
| `../api/` (저장소 맨 위 `/api`) | 프론트·백엔드 공용 요청·응답 타입 |
| `src/routes/` | 영역별 라우터. 입력 검사·페이지 나누기·기본값처럼 Workers 없이 돌아가는 부분은 `<영역>-schema.ts`로 나눠 단위 테스트한다 |
| `src/scheduled.ts` | 예약 작업(Cron Triggers, 5분마다): 예약 발행(`scheduled-publish.ts`, #318), 정각에 24시간 지난 Idempotency-Key 정리와 버려진 사진·파일 정리(`media-cleanup.ts`, #201) |
| `test/` | 단위 테스트(vitest) |
| `migrations/` | D1 마이그레이션 SQL. `pnpm exec wrangler d1 migrations create blog-cms-db <설명> --config ../wrangler.jsonc`로 만들고, **번호를 자기 번호대로 바꾼다**: `0001` 공통 기반(`0001_idempotency_keys.sql`), 정민성 `0002`~`0009`, 박세웅 `0010`~`0019`, 최성원 `0020`~(공동작업규칙 D1 절). 번호대가 다른 표끼리는 외래 키로 참조하지 않는다 |

## 응답·오류 만들기 (모든 API 공통)

각자 JSON을 직접 만들지 않고 `src/http/`의 함수만 씁니다. 그래야 프론트가 모든 API를 같은 방식으로 읽습니다.

| 상황 | 쓰는 법 | 응답 |
| --- | --- | --- |
| 성공 | `ok(res, data)` | `200 { data }` |
| 성공(revision 있는 대상) | `ok(res, data, { revision })` | `200 { data, revision }` |
| 목록 | `ok(res, items, { nextCursor })` | `200 { data, nextCursor }` |
| 새로 만듦 | `ok(res, data, { status: 201 })` | `201 { data }` |
| 실패 | `throw new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.")` | `404 { error, code }` |
| 동시 수정 충돌 | `throw new ApiError(409, "CONFLICT", "다른 곳에서 먼저 고쳤습니다.", { latestRevision })` | `409 { error, code, latestRevision }` |
| 입력 검증 | `const body = parseInput(스키마, req.body)` (zod) | 틀리면 `400 { error, code: "VALIDATION_FAILED", fields }` |

```ts
import { Router } from "express";
import { z } from "zod";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";

const DraftBody = z.object({ title: z.string().max(100) });

export const postsRouter = Router();

postsRouter.post("/drafts", async (req, res) => {
  const body = parseInput(DraftBody, req.body);
  // ... D1 저장 ...
  ok(res, { id: "새 id" }, { status: 201, revision: 1 });
});

postsRouter.get("/:id", async (req, res) => {
  const post = null; // ... D1 조회 ...
  if (!post) throw new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");
  ok(res, post);
});
```

- 입력 검증의 `fields[].message`도 화면에 갈 수 있어서 zod 기본 문구를 한국어로 설정해 두었습니다(`src/http/validate.ts`). 사용자가 자주 만나는 한도(글자 수·개수)에는 `.max(20, "그룹 이름은 20자까지 쓸 수 있습니다.")`처럼 알기 쉬운 문구를 직접 씁니다.
- 오류 `error` 문구는 프론트가 그대로 화면에 띄우므로 한국어 문장으로 씁니다. `code` 목록은 `src/http/errors.ts`의 `ErrorCode`에 있습니다.
- `async` 핸들러에서 던진 오류도 Express 5가 공통 오류 처리(`src/http/error-handler.ts`)로 넘깁니다. 잘못된 JSON은 400, 1MB 넘는 본문은 413, 그 밖의 오류는 500으로 바뀝니다.
- `GET /api/health`만 연결 확인용이라 `{ ok, db, r2 }` 모양 그대로 둡니다.

### 요청 입구 (모든 `/api`에 자동 적용)

순서: 같은 출처 확인(403) → 로그인(401, **JWT** 확인. `feat/backend-auth-*`에서 `src/app.ts`의 표시된 자리에 추가) → 요청 수 제한(429) → 각 API

- **로그인 방식(과제 명세 필수, 2026-12-03):** 이메일·비밀번호 회원가입·로그인(비밀번호는 bcrypt 해시로만 저장)과 Google 로그인 모두 성공하면 서버가 **JWT**를 발급해 HttpOnly 쿠키로 보냅니다. 세션 쿠키·`sessions` 표는 쓰지 않습니다. 자세한 내용은 `front/button_action.md` 0절·9절.
- **로그인 사용자 id:** 로그인 미들웨어가 JWT를 확인해 `res.locals.userId`에 넣고, 모든 API는 `requireUser(res)`(`src/http/auth.ts`)로만 꺼냅니다. 로그인 안 했으면 401입니다(요청 본문·주소의 id로 본인을 판단하지 않음, 2026-11-25 결정). auth가 병합되기 전에는 임시 id를 넣어 개발합니다.
- **목록 다음 페이지:** `nextCursor`는 `src/http/cursor.ts`의 `encodeCursor`로 만들고, `?cursor=`는 `cursorParam(req.query.cursor)`로 읽습니다. 주소에 그대로 넣을 수 있는 base64url이라 프론트가 따로 인코딩하지 않아도 됩니다.

- **같은 출처:** `Origin` 헤더가 서버 주소와 다르면 403 `CROSS_ORIGIN`. 프론트 개발 서버처럼 다른 주소를 허용하려면 맨 위 `/.dev.vars`에 `ALLOWED_ORIGINS=http://localhost:5173`처럼 적습니다.
- **요청 수:** 접속자(로그인 뒤에는 사용자)마다 1분에 600번. 넘으면 429 "요청이 많습니다. 1분 후 다시 시도해 주세요." 한도는 `/wrangler.jsonc`의 `ratelimits`.

## 쓰기 API: 중복 저장 방지와 동시 수정 (Idempotency-Key · If-Match)

`front/button_action.md` 0절 규칙입니다. 글 저장처럼 **D1에 쓰는 API는 모두** 아래처럼 만듭니다.

| 헤더 | 뜻 | 없거나 틀리면 |
| --- | --- | --- |
| `Idempotency-Key` | 요청마다 프론트가 만드는 키(영문·숫자·`-`·`_` 8~80자). 같은 키로 다시 오면 저장하지 않고 처음 응답을 그대로 돌려준다(24시간) | 없으면 428, 모양이 틀리면 400. 같은 키인데 내용이 다르면 409 |
| `If-Match` | 고치는 대상의 revision(마지막으로 받은 값) | 없으면 428, 숫자가 아니면 400. DB가 더 새 revision이면 409 `{ latestRevision }` |

```ts
import { idempotent, saveOnce } from "../http/idempotency";
import { parseIfMatch, revisionConflict } from "../http/request-guards";

// 새로 만들기: 키만 확인
postsRouter.post("/drafts", idempotent, async (req, res) => {
  const body = parseInput(DraftBody, req.body);
  const id = crypto.randomUUID();
  await saveOnce(res, [env.DB.prepare("INSERT INTO posts (id, author_id, ...) VALUES (?, ?, ...)").bind(id, res.locals.userId, ...)],
    { id }, { status: 201, revision: 1 });
});

// 고치기: 키 + If-Match
postsRouter.put("/drafts/:id", idempotent, async (req, res) => {
  const rev = parseIfMatch(req.get("If-Match"));
  const saved = await saveOnce(res, [env.DB.prepare(
    "UPDATE posts SET ..., revision = revision + 1 WHERE id = ? AND author_id = ? AND revision = ?",
  ).bind(..., req.params.id, res.locals.userId, rev)], { id: req.params.id }, { revision: rev + 1 });
  if (saved) return;
  // 바뀐 줄이 없음: 남의 글·없는 글이면 404, revision이 다르면 409
  const row = await env.DB.prepare("SELECT revision FROM posts WHERE id = ? AND author_id = ?").bind(req.params.id, res.locals.userId).first<{ revision: number }>();
  if (!row) throw new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");
  throw revisionConflict(row.revision);
});
```

- `idempotent`는 로그인 미들웨어 뒤에서 `requireUser`로 사용자를 꺼냅니다(키는 사용자마다 따로). 로그인 전에는 임시 id를 넣어 개발합니다.
- `saveOnce`는 쓰기 문장들과 키 기록을 `env.DB.batch()` 한 번으로 보냅니다. **응답은 `saveOnce`가 보내므로** 따로 `ok()`를 부르지 않습니다.
- **성공 여부는 마지막 쓰기 문장이 정합니다.** 마지막 쓰기가 줄을 하나도 바꾸지 않으면(남의 글·없는 글·오래된 revision) 키 기록이 일부러 실패해서 **같은 묶음의 앞쪽 쓰기까지 모두 되돌려집니다.** 이때 `saveOnce`는 `false`를 돌려주고 아무것도 보내지 않으니, 위 예시처럼 404·409를 직접 던집니다. 그래서 쓰기가 여러 개면(예: 글 수정 + 태그 갈아끼우기) **소유자·revision 조건이 걸린 문장을 마지막에** 둡니다.
- 같은 요청이 동시에 여러 번 와도 저장은 한 번이고, 나머지는 처음 응답을 받습니다(응답 헤더 `Idempotent-Replayed: true`).
- 24시간 지난 키는 매시 정각 예약 작업(`src/scheduled.ts`, `/wrangler.jsonc`의 `triggers`)이 지웁니다. 예약 작업은 #318부터 5분마다 돌고(예약 발행), 키 정리는 그중 정각(분 0) 실행에서만 합니다. 로컬에서 직접 돌려 보려면 `pnpm dev --test-scheduled` 후 아래 요청을 보냅니다(분이 0이 아니면 키 정리는 건너뜀).

```powershell
curl.exe -X POST -H "content-type: application/json" -d '{\"cron\":\"0 * * * *\"}' "http://127.0.0.1:8787/cdn-cgi/local/explorer/api/local/scheduled?worker=blog-cms"
```

정각 실행(키 정리·사진 정리 #201)까지 돌려 보려면 실행 시각을 정각으로 넘깁니다. `time`은 **밀리초**여야 합니다(초로 넘기거나 빼면 지금 시각이라 분이 0이 아니면 건너뜀, #374에서 확인).

```bash
curl -s "http://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron=*/5+*+*+*+*&time=$(( $(date +%s) / 3600 * 3600 ))000"
```

## 프론트·백엔드 공용 타입 (`/api`)

저장소 맨 위 `/api` 폴더에는 프론트와 백엔드가 함께 쓰는 **요청·응답 TypeScript 타입만** 둡니다(실행 코드·비밀 값 금지, 공동작업규칙 1절).

| 파일 | 내용 | 담당 |
| --- | --- | --- |
| `/api/common.ts` | 성공 `ApiOk<T>`(`{ data, revision?, nextCursor? }`), 실패 `ApiFail`(`{ error, code, latestRevision?, fields? }`), `ErrorCode` 목록 | 공통 기반(최성원) |
| `/api/<영역>.ts` (예: `posts.ts`, `comments.ts`, `users.ts`) | 그 영역 API의 요청 본문과 `data` 모양 | 각 영역 백엔드 담당 |

```ts
// backend: 별칭 @api/* = 저장소 맨 위 /api/* (backend/tsconfig.json paths)
import type { ApiOk } from "@api/common";
import type { DraftSaved } from "@api/posts";
```

- 새 오류 코드가 필요하면 `/api/common.ts`의 `ErrorCode`에 추가합니다(백엔드 `src/http/errors.ts`가 이 목록을 씁니다).
- 타입은 `import type`으로만 가져옵니다. 실행할 때는 사라지므로 Workers 빌드에 영향이 없습니다.
- 타입을 바꾸는 PR은 그 타입을 쓰는 프론트·백엔드 담당자 모두에게 리뷰를 요청합니다(공동작업규칙 1절).

## 영역별 API

각 기능 브랜치(`feat/backend-<영역>`)는 아래 자기 `<!-- [자리] <영역> -->` 줄 바로 밑에만 `### <영역 이름> (파일, 담당)` 절을 쓴다. 자리가 떨어져 있어서 기능 PR들을 어떤 순서로 병합해도 서로 충돌하지 않는다. `src/app.ts`의 import·`app.use`도 같은 방식이다.

<!-- [자리] auth (로그인·사용자 — 박세웅) -->

### 회원가입·로그인·내 정보 (`src/routes/auth.ts`, `src/routes/auth-session.ts`, `src/routes/auth-me.ts`, 박세웅)

명세 (2)-필수1, `button_action.md` 0절 "로그인"·5절 "테마"·9절. 비밀번호는 **bcrypt 해시로만** 저장하고, 로그인 상태는 **JWT**를 HttpOnly 쿠키(`session`)에 담아 확인합니다.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `POST /api/auth/signup` | `{ nickname, loginId, email, password }` | 201 `{ id, email, loginId, nickname, role }` + JWT 쿠키(가입하면 바로 로그인). 이미 있는 이메일·아이디는 409이고 `field`(`"email"`·`"loginId"`)와 문구가 다릅니다 |
| `POST /api/auth/login` | `{ loginId, password }` | 200 `{ id, email, loginId, nickname, role }` + JWT 쿠키. `loginId`에 `@`가 있으면 이메일, 없으면 아이디로 찾습니다. 없거나 비밀번호가 틀리면 모두 같은 401 "아이디 또는 비밀번호가 맞지 않아요." |
| `GET /api/me` | — | 200 `{ id, email, loginId, nickname, role, theme }`. 로그인 안 했으면 401 |
| `PATCH /api/me` | `{ theme }` (`"light"`·`"dark"`) | 200 바뀐 내 정보(`GET /api/me`와 같은 모양). 다른 값·모르는 칸은 400, 로그인 안 했으면 401 |
| `DELETE /api/session` | — | 200 `{ data: null }` + JWT 쿠키 지우기(로그아웃). 로그인 안 했거나 쿠키가 망가져도 같은 200 |

- 이메일은 앞뒤 공백을 지우고 소문자로 바꿔 저장합니다(254자까지). 비밀번호는 가입 때 8자 이상, 72바이트까지(bcrypt가 읽는 길이)입니다.
- 아이디는 앞뒤 공백을 지우고 소문자로 바꾼 뒤 3~30자, 영문·숫자·`_`·`.`·`-`만 받습니다(`@`를 못 쓰므로 이메일과 겹치지 않음). 닉네임은 앞뒤 공백을 지우고 2~10자입니다(블로그 설정 "별명" 칸과 같은 한도).
- 없는 아이디·이메일도 가짜 해시로 bcrypt 비교를 한 번 해서, 응답 시간으로 가입 여부가 드러나지 않게 합니다.
- bcrypt cost는 `src/routes/auth-password.ts`의 `BCRYPT_COST` 하나로 정합니다. 지금은 **7**입니다(Workers 무료 요금제가 요청 1번에 CPU 10ms까지라서. 권장값 10보다 낮고, 유료로 바꾸면 10으로 올림, #78). 로그인에 성공했을 때 저장된 해시의 cost가 이보다 낮으면 새 cost로 다시 저장하므로, cost를 올리면 기존 사용자도 다음 로그인 때 따라 올라갑니다. 올릴 때는 `DUMMY_HASH`도 같은 cost로 다시 만듭니다(테스트가 확인).
- 로그인 전이라 `Idempotency-Key`는 받지 않습니다. 같은 가입이 두 번 저장되는 것은 `users.email`·`users.login_id`의 UNIQUE가 막습니다.
- **로그인 미들웨어(`readLogin`)**: 모든 `/api` 요청에서 쿠키의 JWT 서명·만료를 확인해, 맞으면 `res.locals.userId`(문자열 id)만 넣습니다. JWT 안의 역할은 쓰지 않습니다(만료까지 옛 값일 수 있어서, 역할은 `requireAdmin`·`GET /api/me`가 `users` 표에서 읽음, #252). 없거나 틀리면 아무것도 넣지 않고 지나가고, 로그인이 필요한 API가 `requireUser`로 401을 냅니다.
- JWT는 7일 뒤 끝나고 갱신하지 않습니다(다시 로그인). 서명 키는 `JWT_SECRET`(32자 이상)이고 로컬은 맨 위 `/.dev.vars`, 운영은 `wrangler secret put JWT_SECRET`으로 넣습니다. 키 이름은 `/.dev.vars.example`에 있습니다.
- `JWT_SECRET`이 없거나 32자보다 짧으면: 로그인 미들웨어는 쿠키를 무시하고 비로그인으로 지나갑니다(다른 API가 500이 되지 않게, 서버 기록에 경고 한 줄). 회원가입·로그인은 JWT를 만들 수 없어 500입니다.
- **내 정보의 역할(`role`)은 JWT가 아니라 `users` 표에서 매번 다시 읽습니다.** JWT 안의 역할은 만료(7일)까지 옛 값일 수 있어서, 관리자가 역할을 바꾸면 다시 로그인하지 않아도 `GET /api/me`에 바로 보입니다. JWT는 맞는데 사용자 행이 없으면(지워진 계정) 401로 답하고 쿠키도 지웁니다.
- `PATCH /api/me`는 `Idempotency-Key`·`If-Match`를 받지 않습니다. 같은 테마를 두 번 저장해도 결과가 같고, 해·달 버튼은 마지막에 누른 값이 남는 게 맞기 때문입니다.
- 로그아웃은 쿠키만 지웁니다. JWT를 서버에 저장하지 않으므로, 누가 토큰 값을 따로 복사해 두었다면 만료(7일)까지는 쓸 수 있습니다(#78 설계). 다른 사이트에서 보낸 로그아웃 요청은 같은 출처 확인(403)과 `SameSite=Lax`가 막습니다.
- 표는 `migrations/0010_users.sql`(`users`: 이메일, bcrypt 해시, Google 계정 id, 역할 `user`·`admin`), `migrations/0011_users_login_id_nickname.sql`(아이디 `login_id`·닉네임 `nickname`, 이전 계정이 깨지지 않게 DB에서는 비워 둘 수 있음), `migrations/0012_users_theme.sql`(테마 `theme`, 기본 `light`), 타입은 `/api/users.ts`입니다.
- **로그인이 선택인 API**(남의 블로그 글·태그·카테고리 목록, 글 읽기처럼 비로그인도 되지만 주인에게는 더 보이는 곳)는 `optionalUser(res)`(`src/http/auth.ts`)로 보는 사람을 읽습니다. 로그인했으면 사용자 id, 아니면 `null`이고 401을 내지 않습니다. `res.locals.userId`를 직접 읽지 않습니다(#131).
- **관리자만 되는 작업**은 `await requireAdmin(res, env.DB)`(`src/http/auth.ts`)로 막습니다. 비로그인 401, 지워진 계정은 401과 함께 `GET /api/me`처럼 쿠키도 지움, `admin`이 아니면 403 `FORBIDDEN` "관리자만 할 수 있어요.", 통과하면 사용자 id. 역할은 `GET /api/me`처럼 JWT가 아니라 `users` 표에서 다시 읽습니다. 처음 쓰는 곳은 댓글 지우기(#140)입니다(#131).
- **Google 로그인**(`src/routes/auth.ts`, 규칙은 `src/routes/auth-google.ts`):
  - `GET /api/auth/google/start?next=` → state(무작위)와 `next`를 10분짜리 HttpOnly 쿠키(경로 `/api/auth/google/callback`)에 두고 Google 계정 고르기 화면으로 302.
  - `GET /api/auth/google/callback?code=&state=` → state 쿠키와 비교 → code를 토큰으로 바꾸고 Google 사용자 정보(`sub`·확인된 이메일·이름)를 읽음 → `google_id`로 찾고, 없으면 새 계정(비밀번호 없음, 아이디 비움, 닉네임 = Google 이름 10자까지) → 이메일 로그인과 같은 JWT 쿠키 → `next`(사이트 안 주소만, 아니면 `/`)로 302.
  - **같은 이메일 계정에 자동으로 붙이지 않는다.** 그 이메일로 가입한 계정이 이미 있으면 `/login?error=exists`로 보내고 이메일·비밀번호로 로그인하게 한다. 회원가입이 이메일을 확인하지 않아서, 남이 내 이메일로 먼저 가입해 두면 자동 연결 때 그 사람이 비밀번호로 같은 계정에 들어올 수 있기 때문이다.
  - 실패는 JSON 대신 `/login?error=denied`(사용자가 취소)·`/login?error=exists`(같은 이메일 계정 있음)·`/login?error=failed`(그 밖)로 302. 화면 문구는 `front/src/utils/login.ts` `LOGIN_ERRORS`.
  - 설정: `GOOGLE_CLIENT_ID`·`GOOGLE_CLIENT_SECRET`을 운영은 `wrangler secret put`, 로컬은 `/.dev.vars`에 넣는다. 없으면 시작 주소가 `/login?error=failed`로 보낸다. Google Cloud 콘솔 OAuth 클라이언트의 "승인된 리디렉션 URI"에 `https://<운영 주소>/api/auth/google/callback`과 `http://127.0.0.1:8794/api/auth/google/callback`(로컬)을 넣는다.

### 관리자 회원 목록·역할 바꾸기 (`src/routes/admin-users.ts`, 박세웅)

명세 (2)-선택1 관리자 페이지, `button_action.md` 8-3 "관리자 페이지", #252. 둘 다 관리자만 됩니다(`requireAdmin`: 비로그인 401, `admin`이 아니면 403 "관리자만 할 수 있어요.").

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/admin/users?q=&page=` | — | 200 `{ items, total, page, pageSize }`(`AdminUserPage`). 가입 최신순 20개씩, 줄은 `{ id, loginId, nickname, email, role, createdAt }` |
| `PATCH /api/admin/users/:id` | `{ role }` (`"user"`·`"admin"`) | 200 바뀐 회원 한 줄(`AdminUser`). `Idempotency-Key` 필요(없으면 428) |
| `GET /api/admin/monthly-blogs?month=YYYY-MM` | — | 200 `{ month, picks: [{ userId, nickname, loginId, blogTitle, postCount }], max }`(`AdminMonthlyPicks`, #430). 그 달 운영자가 고른 이달의 블로그, 고른 순서 |
| `PUT /api/admin/home-layout` | `{ sections: [{ key, visible }], topics: [{ name, group, hidden, was }] }` | 200 `HomeLayout`(#433·#434). key는 `hot`·`popular`·`neighbor`·`focus` 넷 다 한 번씩, 하나는 보여야 함. topics는 주제 전체(60개까지, 묶음 group 1~4): `was`가 있으면 그 주제의 이름 바꾸기(posts.topic·글쓰기 기본값도 같이), 빠진 주제는 지우기(그 주제 글이 있으면 400) |
| `GET /api/admin/comments?kind=comment\|guestbook&state=live\|deleted&q=&page=` · `POST /api/admin/comments/:kind/:id/delete` · `POST …/restore` | — | 댓글 관리(#436): 사이트 전체 댓글·방명록 20개씩, 운영자 삭제·되살리기 |
| `GET /api/admin/banned-words` · `PUT /api/admin/banned-words` | `{ words: string[] }` | 금칙어(#436, 0043): 최대 200개·1~30자. 댓글·방명록·글 발행·문의하기에 들어 있으면 400 `VALIDATION_FAILED` "쓸 수 없는 말이 들어 있어요: X" |
| `GET /api/admin/support/threads?status=&page=` · `GET /api/admin/support/threads/:id` · `POST …/:id/messages` · `PATCH …/:id` | `{ body }` · `{ status: "closed"\|"open" }` | 고객센터(#435, `api/support.ts`, 0042): 상태별 문의 목록(20개씩), 대화 읽기(운영자 읽음 표시), 답변(상태 answered), 닫기·다시 열기 |
| `GET /api/admin/home-picks` · `PUT /api/admin/home-picks` | `{ featured: [postId], collections: [{ kind, title, lead, postIds }] }` | 오늘의 블로그(5개까지)·핫토픽 묶음(글 1~4개)·FOCUS 묶음(글 1~5개, 각 5묶음까지)(#434, `api/home-picks.ts`, 0041). 공개 글만(아니면 400) |
| `POST /api/admin/issues` · `PATCH /api/admin/issues/:id` · `DELETE /api/admin/issues/:id` | `{ title, body, commentsAllowed, pinned }` | blog's issue 글 쓰기·고치기·지우기(#433, `api/issues.ts`). 지우기는 `deleted_at`만 채움 |
| `PUT /api/admin/monthly-blogs` | `{ month, userIds }`(최대 8, 겹치면 400) | 200 바뀐 `AdminMonthlyPicks`. 그 달 선정을 통째로 바꾸고 빈 배열은 선정 해제(자동으로 돌아감). 없는 계정이 있으면 404. `Idempotency-Key` 필요 |

- `q`: 아이디·닉네임·이메일 중 하나라도 들어 있으면 나옵니다(부분 일치, 대소문자 무시). 앞뒤 공백을 지우고, 비면 전체입니다. 100자까지(글 관리 검색과 같음, 넘으면 400). `%`·`_`는 글자 그대로 찾습니다.
- `page`: 1부터(0·글자·여러 개는 400). 마지막 쪽을 넘으면 빈 `items`와 그대로의 `total`입니다.
- 아이디·닉네임이 없는 옛 계정은 `loginId`·`nickname`이 `null`입니다.
- 역할 바꾸기: 이미 그 역할이면 바꾸지 않고 200 그대로. **자기 자신을 `user`로 → 400** "내 관리자 권한은 내가 해제할 수 없어요." **마지막 관리자 → 409** "관리자가 한 명뿐이라 해제할 수 없어요."(관리자 수를 같은 `UPDATE` 안에서 세서, 관리자 둘이 동시에 서로를 해제해도 0명이 되지 않음). 없는 회원 404 "회원을 찾을 수 없어요.", 망가진 id·모르는 `role`·모르는 칸 400.
- `If-Match`는 받지 않습니다(`users`에 revision이 없고, 같은 값을 두 번 보내도 결과가 같음). 바꾼 기록은 남기지 않습니다.
- 바꾼 역할은 **다시 로그인하지 않아도 바로** 반영됩니다. 권한은 요청마다 `users` 표에서 읽기 때문입니다(`requireAdmin`, `GET /api/me`).
- 표는 새로 만들지 않습니다(`users.role`, 0010). 타입은 `/api/users.ts`의 `AdminUser`·`AdminUserPage`·`PatchAdminUserBody`입니다.

<!-- [자리] comment (댓글 — 박세웅) -->

### 댓글·답글 (`src/routes/comments.ts`, 박세웅)

명세 (2)-필수2, `button_action.md` 8-3, #140. 쓰기·고치기·지우기는 `Idempotency-Key`가 필요합니다.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/posts/:id/comments?cursor=` | — | 200 `CommentThread[]`(첫 댓글 오래된 순 50개, 각자 답글 `replies` 오래된 순) + `nextCursor`. 로그인 안 해도 됩니다 |
| `POST /api/posts/:id/comments` | `{ text, parentId? }` | 201 `Comment`. 로그인 필요 |
| `PATCH /api/comments/:id` | `{ text }` | 200 `Comment`. 작성자만(남 403 "내가 쓴 댓글만 고칠 수 있어요.") |
| `DELETE /api/comments/:id` | — | 200 `{ data: null }`. 작성자·글 주인·관리자(그 밖 403 "관리자만 할 수 있어요.") |
| `POST /api/comments/:id/like` | — | 200 `{ liked: true, likeCount }`(#261). 로그인 필요 |
| `DELETE /api/comments/:id/like` | — | 200 `{ liked: false, likeCount }`(#261). 로그인 필요 |
| `GET /api/me/comments?cursor=` | — | 200 `MyPostComment[]` + `nextCursor`, 20개씩(#263). 로그인 필요 |
| `GET /api/manage/comments?trash=&view=&q=&page=` | — | 200 `ManageCommentPage` `{ items, total, page, pageSize }`, 20개씩(#266). 로그인 필요 |
| `POST /api/manage/comments/trash` · `POST /api/manage/comments/restore` | `{ ids }` | 200 `{ data: null }`(#266) |
| `DELETE /api/manage/comments` | `{ ids }` | 200 `{ data: null }`, 영구 삭제(#266) |

- **글 읽기 규칙을 따릅니다.** 발행했고 휴지통에 없는 글(`status = 'PUBLISHED' AND deleted_at IS NULL`) 가운데 보는 사람이 읽을 수 있는 글(`posts-schema.ts`의 `canRead`)의 댓글만 다룹니다. 아니면 목록·쓰기는 404 "글을 찾을 수 없습니다.", 고치기·지우기는 404 "댓글을 찾을 수 없어요."(없는 댓글과 같은 답이라 남의 비공개 글에 댓글이 있는지 드러나지 않음). 글이 비공개·휴지통이 되면 그 글에 단 내 댓글도 404라 고치거나 지울 수 없습니다.
- **답글은 1단계입니다.** `parentId`는 [답글]을 누른 댓글이고, 답글에 답글을 달면 서버가 그 답글이 달린 첫 댓글 밑에 저장합니다(응답의 `parentId`는 첫 댓글). 다른 글의 댓글·지운 댓글을 보내면 400 "답글을 달 댓글을 찾을 수 없어요."
- **댓글을 막은 글**(발행 창 "댓글 허용" 끔, `posts.allow_comment = 0`): 목록은 보이고 쓰기(답글 포함)만 403 "댓글을 허용하지 않은 글이에요."(글 주인도). 이미 달린 댓글 고치기·지우기는 됩니다.
- **알림(8-9, 최성원):** 댓글을 쓰면 글 주인에게, 답글이면 [답글]을 누른 댓글의 작성자에게도 `kind: "comment"` 알림(`postId` = 그 글)이 하나씩 갑니다. 답한 댓글의 작성자는 **그 글을 지금 읽을 수 있을 때만** 받습니다(#322): 비공개·보호로 바뀐 글, 이웃을 끊은 뒤의 이웃공개 글처럼 열면 404인 글이면 알리지 않습니다(답글은 그대로 저장). 쓴 사람 자신에게는 가지 않고, 같은 사람에게 두 번 가지 않습니다. 알림은 댓글과 같은 batch에서 댓글보다 먼저 쓰여, 댓글이 저장되지 않으면(403·404·같은 키 다시 보냄) 알림도 남지 않습니다. 댓글을 지워도 이미 간 알림은 남습니다.
- **지우기 순서:** ① 없거나 읽을 수 없으면 404 ② 작성자·글 주인이면 통과 ③ 아니면 `requireAdmin`(일반 사용자 403). 지우면 `deleted_at`·`deleted_by`만 기록하고 글은 표에 남깁니다(8-13 댓글 휴지통·복원용). 이미 지운 댓글을 다시 지우거나 고치면 404입니다.
- **목록:** 지운 첫 댓글은 남은 답글이 있으면 `deleted: true`, `author: null`, `text: ""`인 "삭제된 댓글이에요." 자리로 오고, 없으면 빠집니다. 지운 답글은 빠집니다. `canEdit`·`canDelete`는 보는 사람 기준이고, 관리자 여부는 로그인했을 때만 `users.role`을 한 번 읽습니다. 다음 장 위치는 `(created_at, id)`입니다(공통 `http/cursor.ts`).
- **글자:** 앞뒤 공백을 지우고 1~3000자. SQLite `length()`처럼 글자 단위로 세서 이모지도 1자입니다. 글자 그대로 저장하므로 화면은 HTML이 아니라 글자로 그립니다. 고치기는 `If-Match` 없이 마지막 저장이 남습니다.
- 표는 `migrations/0013_comments.sql`(`comments`, 인덱스 `(post_id, parent_id, created_at, id)`), 타입은 `/api/comments.ts`입니다.
- **댓글 신고(#168):** 공용 신고 API(아래 `[자리] report` "신고")를 그대로 씁니다. `POST /api/reports { targetType: "comment", targetId: <댓글 id>, reason, detail? }` → 201(내 처리 전 신고가 이미 있으면 200 같은 신고). 새 표·마이그레이션은 없습니다.
  - 신고할 수 있는 댓글은 위 고치기·지우기와 같은 조건(지우지 않은 댓글, 발행·휴지통 아닌 글, 신고한 사람이 읽을 수 있는 글)입니다. 아니면 404 "신고할 댓글을 찾을 수 없어요."(없는 댓글·지운 댓글·남의 비공개 글 댓글이 같은 답), 내 댓글이면 400 "내가 쓴 댓글은 신고할 수 없어요." 답글, 글 주인이 자기 글에 달린 남의 댓글, 댓글을 막은 글의 이미 있는 댓글도 신고할 수 있습니다.
  - 관리자: 목록 `?user=`는 그 사람의 글과 댓글에 대한 신고, 상세 `target`은 `{ kind: "comment", commentId, postId, postTitle, authorId, text, deleted }`(지운 뒤에도 글자를 보여 줌). 조치(`act`)는 댓글을 지웁니다(`deleted_at`·`deleted_by` = 관리자, `DELETE /api/comments/:id`와 같은 열). 글 상태를 다시 보지 않고 댓글 id로 지우므로 신고 뒤 글이 비공개·휴지통이 돼도 조치됩니다(그때 `DELETE /api/comments/:id`는 관리자도 404). 이미 지운 댓글이면 댓글은 그대로 두고 신고만 `resolved`입니다.
- **댓글 좋아요(#261):** 화면의 ♡("공감")입니다. 누르기 `POST`·취소 `DELETE /api/comments/:id/like`, 둘 다 `Idempotency-Key`가 필요하고 `{ liked, likeCount }`로 답합니다.
  - 이미 누른 댓글을 또 누르거나 누르지 않은 댓글을 취소해도 200 그대로입니다(같은 사람은 `comment_likes`의 `PRIMARY KEY (comment_id, user_id)`로 한 번만). `likeCount`는 누르기 직전에 읽은 수에서 1을 더하거나 뺀 값이라, 같은 순간에 다른 사람이 누르면 다음 목록에서 맞춰집니다.
  - 좋아요할 수 있는 댓글은 고치기·지우기와 같은 조건(`findComment`)이고 아니면 404 "댓글을 찾을 수 없어요." 내 댓글에도 누를 수 있고, 글의 "공감 허용"(`allow_like`)·"댓글 허용"(`allow_comment`)과는 상관없습니다.
  - 목록과 고치기 응답의 댓글·답글마다 `likeCount`·`liked`(보는 사람이 눌렀는지, 비로그인은 `false`)가 있습니다. "삭제된 댓글이에요." 줄은 `0`·`false`입니다. 댓글을 지워도 좋아요 줄은 남습니다(휴지통 복원용).
  - 표는 `migrations/0015_comment_likes.sql`(`comment_likes`)입니다. 좋아요 알림은 만들지 않습니다.
- **댓글 모음(#263):** `GET /api/me/comments?cursor=` → 200 `MyPostComment[]` + `nextCursor`(`src/routes/my-comments.ts`). 내 블로그 커버 💬 화면(8-5)용입니다.
  - 내가 쓴 발행 글(휴지통 제외, 공개 범위와 상관없이 내 글 전부)에 **남이 단** 댓글·답글을 `(created_at, id)` 최신순으로 20개씩 줍니다. 내가 단 댓글·지운 댓글은 빠집니다. 로그인 필요(401).
  - 줄: `{ id, postId, postTitle, userId, nickname, text, at }`. 다음 장 위치는 공통 `http/cursor.ts`(망가진 `cursor` 400). 새 표·인덱스는 없습니다(내 글은 `posts`의 작성자 인덱스, 댓글은 `comments (post_id, …)`로 찾음).
- **댓글 관리·휴지통(#266):** 블로그 관리 > 댓글 관리·댓글 휴지통(8-13)용, `src/routes/manage-comments.ts`. 새 표·마이그레이션은 없습니다(`comments.deleted_at`·`deleted_by`를 휴지통으로 씀). 로그인 필요(401).
- **문장 의견(#610):** 글의 한 문장에 다는 의견과 답글, `src/routes/post-opinions.ts`. 표는 `migrations/0046_post_opinions.sql`(`post_opinions`), 타입은 `/api/opinions.ts`. 읽기·쓰기 규칙은 댓글과 같습니다(`front/button_action.md` 8-20).
  - **대상:** 내 글(발행했고 휴지통에 없는 글, 공개 범위와 상관없이)에 달린 댓글·답글. 내가 단 것도 나옵니다(댓글 모음과 다름).
  - **목록 `GET`:** `trash`는 없거나 `false`면 관리(지우지 않은 댓글), `true`면 휴지통. `view`는 `all`(기본)·`comment`(첫 댓글만)·`reply`(답글만). `q`는 댓글 내용 부분 일치(앞뒤 공백 지움, 100자까지, `instr`라 `%`·`_`도 글자, 대소문자 무시는 영문만). `page`는 1부터, 20개씩 쓴 시각 최신순 `(created_at, id)`. `total`은 거른 뒤 전체 수. 다른 값은 400.
  - **줄:** `{ id, postId, postTitle, parentId, userId, nickname, text, at, deletedAt, replyCount }`. `at`은 쓴 시각, `deletedAt`은 휴지통에서만 값. `replyCount`는 첫 댓글 밑의 답글 중 살아 있는 것 + 내 휴지통 것(영구 삭제 확인 창 "답글 n개도 함께 지워져요"용), 답글 줄은 `0`.
  - **휴지통 = 내가 지운 것만:** `deleted_by` = 나인 댓글만 나오고 복구·영구 삭제됩니다(관리 화면의 휴지통으로, 글 주인인 내가 `DELETE /api/comments/:id`로 지운 것). 작성자가 스스로 지운 댓글, 관리자가 신고 조치로 지운 댓글은 나오지 않습니다(그 결정을 글 주인이 되돌리지 않게).
  - **휴지통으로·복구·영구 삭제:** 본문 `{ ids }` 1~100개(같은 id는 한 번), `Idempotency-Key` 필요. **하나라도 대상이 아니면 아무것도 바꾸지 않고** 404 "댓글을 찾을 수 없어요."(휴지통으로: 내 글의 지우지 않은 댓글 / 복구·영구 삭제: 내 휴지통의 댓글). 첫 댓글만 휴지통으로 보내면 글의 댓글 목록에는 답글 위에 "삭제된 댓글이에요." 자리가 남습니다. 복구하면 좋아요 수도 그대로 돌아옵니다.
  - **영구 삭제:** 표에서 줄을 지우고, 그 댓글의 `comment_likes`와 첫 댓글이면 그 밑 답글 전부(살아 있는 것·누가 지운 것이든)와 그 좋아요도 함께 지웁니다. 그 가운데 **처리 전 신고**(`reports.status = 'pending'`)가 걸린 댓글이 있으면 409 "신고 처리 중인 댓글이나 의견은 영구 삭제할 수 없어요."(관리자가 글자를 보고 판단해야 해서). 처리가 끝난 신고만 있으면 지워지고, 신고 상세는 `target: { kind: "missing" }`이 됩니다. 휴지통을 저절로 비우지는 않습니다.
- **댓글 쓰기 권한·스팸 휴지통 설정(#329 ①):** 블로그 주인의 `blog_settings` 문서 안 `comments` 칸(`blog-settings-schema.ts`의 `[자리] comment` 줄 밑, 마이그레이션 없음). `GET/PATCH /api/blog/settings { comments: { spamToTrash, commentAudience } }`, 처음 값 `{ spamToTrash: true, commentAudience: "public" }`. 타입은 `/api/blog-settings.ts`의 `CommentSetting`.
  - **`commentAudience`:** 댓글·답글 쓰기(`POST /api/posts/:id/comments`)에서 글 주인의 설정과 쓰는 사람의 이웃 관계(`neighbors`, 조회만)를 봅니다. `public` 누구나 · `neighbor` 쓰는 사람이 글 주인을 이웃으로 추가 · `mutual` 서로 추가 · `none` 아무도. 글 주인 자신은 늘 됩니다(관리자 예외 없음). 아니면 403 "블로그 주인이 댓글 쓰기를 허용한 사람만 쓸 수 있어요."(`comments-schema.ts`의 `canWriteComment`). 기존 검사(읽을 수 없는 글 404 → 댓글을 막은 글 403 → 답글 대상이 없으면 400) 뒤에 봅니다. 고치기·지우기·좋아요·목록은 그대로입니다.
  - **`spamToTrash`:** 켜져 있으면 아래 스팸 필터에 걸린 새 댓글·고친 댓글을 휴지통으로 보냅니다(#329 ②). 꺼져 있으면 필터를 쓰지 않습니다.
- **스팸 필터·차단된 댓글(#329 ②):** `src/routes/spam-filters.ts`·`spam-filters-schema.ts`, 표는 `migrations/0016_comment_spam.sql`(`comment_spam_filters` 블로그 주인마다 한 줄, `comments.spam` 열 추가). 타입은 `/api/comments.ts`의 `SpamFilters`·`BlockedComment`.
  - `GET /api/blog/spam-filters` → 200 `{ ip, site, body, name }`(저장한 적 없으면 빈 목록). `PUT` 같은 본문 → 200 저장한 값. 네 칸 모두 보내야 하고 통째로 바꿉니다(`Idempotency-Key`, 마지막 저장이 남음, If-Match 없음). 칸마다 100개, 앞뒤 공백 지움, 빈 값·같은 값(대소문자 무시) 400, 길이 `ip` 45 · `site` 200 · `body` 50 · `name` 30자(아이디 3~30자를 막을 수 있게), `ip`는 IPv4·IPv6 주소만(`z.ipv4()`·`z.ipv6()`, `/24` 범위·`abc.def` 400 "IP 주소 형식이 아니에요.").
  - **걸리는 조건(`matchSpam`, 대소문자 무시, 방명록도 쓸 수 있게 내보냄):** `ip` = `CF-Connecting-IP`와 같음(없으면 안 걸림) · `site` = 양쪽에서 `http://`·`https://`·`www.`를 뗀 댓글 글자에 그 주소가 들어 있음 · `body` = 댓글 글자에 들어 있음 · `name` = 쓰는 사람의 별명 또는 아이디와 같음. 글 주인 자신의 댓글은 거르지 않습니다. **IP는 비교만 하고 어디에도 저장하지 않습니다.**
  - **걸린 댓글:** 글 주인의 `spamToTrash`가 켜져 있을 때만, 저장하면서 `deleted_at` = 쓴 시각 · `deleted_by` = 글 주인 · `spam` = 걸린 칸 목록(JSON)으로 넣습니다. 알림은 만들지 않고, 쓴 사람에게는 보통 댓글처럼 201로 답합니다. **댓글 고치기(`PATCH /api/comments/:id`)도 같은 필터를 거칩니다**(#375 리뷰: 깨끗하게 쓴 뒤 고쳐서 광고를 넣는 것도 막음). 걸리면 고친 글자로 같은 세 칸을 채워 휴지통으로 보내고 쓴 사람에게는 보통처럼 200으로 답합니다. 댓글 휴지통(#266)에 나오고 복구하면 `spam`을 비웁니다.
  - `GET /api/blog/blocked?page=` → 200 `BlockedCommentPage` `{ items, total, page, pageSize }`, 20개씩 최신순. 내 글(발행, 휴지통 아님)에 달린 댓글 가운데 `spam`이 있고 지금 내 휴지통에 있는 것. 줄 = `ManageComment` + `spam`.
<!-- [자리] profile (프로필·멤버 — 박세웅) -->

### 블로그 프로필 (`src/routes/blog-profile.ts`, `blog-profile-schema.ts`, 박세웅)

명세 (2)-필수1 "프로필 수정", `button_action.md` 8-5·8-6·8-13·8-15, #108·#376·#390·#400. 블로그 이름·별명·소개, 프로필 사진·커버·아이콘·파비콘, 홈편집의 전화번호·보이기/숨기기·기본 보기를 보고 고치고, 블로그 커버·카테고리 창이 쓰는 이웃 수·카테고리 표시 설정을 함께 줍니다.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/blogs/:userId` | — | 200 `BlogProfile` `{ userId, title, nickname, intro, image, cover, icon, favicon, phone, sections, defaultView, neighborCount, categoryDisplay, contentShare, featuredPostIds }`. 로그인 안 해도 됩니다. 없는 사용자 404 "블로그를 찾을 수 없습니다." |
| `GET /api/blog` | — | 200 `MyBlogProfile`(위 + `titleSaved`·`phonePublic`, `phone`은 공개 여부와 관계없이 내 번호) + `revision`. 로그인 필요 |
| `PATCH /api/blog` | `{ title?, nickname?, intro?, image?, cover?, icon?, favicon?, phone?, phoneConsent?, phonePublic?, sections?, defaultView? }` | 200 `MyBlogProfile` + 새 `revision`. `Idempotency-Key`·`If-Match` 필수 |

- **별명은 `users.nickname` 한 곳입니다.** `PATCH /api/blog { nickname }`은 가입 때 정한 닉네임을 바꾸므로 `GET /api/me`·댓글 작성자 이름도 함께 바뀝니다. 검사는 회원가입과 같은 `auth-schema.ts`의 `Nickname`(앞뒤 공백 지운 뒤 2~10자)입니다.
- **블로그 이름을 정한 적 없으면** `title`은 화면 커버 문구와 같은 `"<닉네임>님의 블로그"`(닉네임도 없으면 `null`), `titleSaved: false`입니다. 편집 화면은 `titleSaved`가 `false`면 칸을 비워 두면 됩니다(기본 문구를 그대로 저장하면 닉네임을 바꿔도 이름이 안 따라감).
- **보낸 칸만 바꿉니다.** 앞뒤 공백을 지우고 `title` 1~25자, `intro` 0~200자(빈 글 허용), 글자 단위로 세서 이모지도 1자입니다. 빈 본문·모르는 칸·글자 아닌 값은 400입니다. 블로그 이름을 다시 "정하지 않음"으로 되돌리는 값은 아직 없습니다.
- **사진 네 칸(#376):** `image`(프로필 사진 = 블로그 설정의 블로그 사진)·`cover`(커버)·`icon`·`favicon`은 사진 id(`POST /api/media/images`의 `id`) 또는 `null`(빼기)입니다. 응답도 같은 이름에 id 또는 `null`이고, 화면은 `/api/media/<id>`로 그립니다. **내가 올린 사진(`IMAGE`)만** 받습니다: 남의 사진·없는 id·파일은 모두 400 "사진을 찾을 수 없어요. 다시 올려 주세요."(글 저장과 같은 문구), id 모양이 아니면 다른 입력 오류처럼 400 "입력값을 확인해 주세요."(`fields`에 그 칸과 "사진 id 형식이 맞지 않아요.") 확인은 `blog_profiles` 쓰기 문장 안에서 해서, 그 사이에 정리 작업이 사진을 지우면 저장이 안 되고 400입니다.
  - 프로필에 쓴 사진은 `media.ts`의 `USED_OUTSIDE_POSTS`에 들어가 **누구나 볼 수 있고 정리 작업(#201)이 지우지 않습니다.** 바꾸거나 뺀 옛 사진은 글에도 안 쓰였으면 7일 뒤 지워집니다.
  - 표는 `0017_blog_profiles_media.sql`(`avatar_media_id`·`cover_media_id`·`icon_media_id`·`favicon_media_id`, 칸마다 인덱스). 블로그 초기화는 내 사진을 모두 지우므로 네 칸도 비웁니다.
- **전화번호(#390, 개인정보):** `phone`은 앞뒤 공백을 지운 뒤 숫자·하이픈(`-`)·띄어쓰기와 맨 앞 `+`만, 숫자 8~15개, 20자까지이고 쓴 모양 그대로 저장합니다. 아니면 400 "입력값을 확인해 주세요."(`fields`에 `phone`과 "전화번호 형식이 맞지 않아요.")
  - 번호를 저장하는 요청(`phone`이 글자)에는 같은 요청에 `phoneConsent: true`("개인정보 수집 및 이용 안내" 동의)가 있어야 합니다. 없거나 `false`면 400 "전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요." 저장할 때 동의 시각(`phone_consented_at`)을 남기고, `phoneConsent`만 보내면 바꿀 칸이 없어 400입니다.
  - `phone: null`은 번호·공개 여부·동의 시각을 모두 비웁니다.
  - `phonePublic`(처음 `false`)을 `true`로 켜려면 저장 뒤 번호가 있어야 합니다. 없으면 400 "저장된 전화번호가 없어요."
  - 남이 보는 `GET /api/blogs/:userId`의 `phone`은 공개로 켰고 소개 영역(`intro`)이 보이기일 때만 번호, 아니면 `null`입니다. `phonePublic`은 주지 않습니다.
- **영역 보이기/숨기기(#390):** `sections: [{ key, visible }]`, `key`는 `intro`(소개)·`popular`(인기글/대표글)입니다. 보낸 영역만 바뀌고, 응답은 항상 두 영역을 `intro`·`popular` 순서로 줍니다(저장 전 모두 `true`). 같은 `key` 두 번·모르는 `key`·빈 배열·`visible`이 참/거짓이 아님·다른 칸(`order` 등)은 400입니다. 숨긴 영역의 글은 응답에서 지우지 않고 화면이 그리지 않습니다(전화번호만 서버가 뺌).
- **기본 보기(#390):** `defaultView`는 `grid`·`list`·`card`(저장 전 `card`, 화면 기본값과 같음), 다른 값은 400(`fields`에 "기본 보기는 grid·list·card 중 하나로 보내 주세요.").
- **콘텐츠 공유·대표글(읽기만):** `contentShare: { noRightClick, source, ccl }`은 주인의 `share` 설정(오른쪽 버튼 금지·자동 출처·CCL, 저장 전 `false·true·false`)으로 글 보기 화면이 그 블로그 글에 적용한다. `featuredPostIds`는 홈편집에서 고른 대표글 id(순서대로, 최대 3개)이고 화면은 보는 사람이 읽을 수 있는 글만 그린다.
- **이웃 수·카테고리 표시 설정(#400, 읽기만):** `neighborCount`는 이 블로그 주인을 이웃으로 추가한 사람 수(`neighbors`의 `target_id` 줄 수)로, 이웃목록 "나를 추가한"·통계 구독자 수와 같은 기준입니다(서로이웃도 1명). `categoryDisplay: { nameLength, showCount }`는 주인의 블로그 설정 `category`(`blog-settings-schema.ts`의 `withDefaults`, 저장 전 27·`true`)이고, 바꾸는 곳은 지금처럼 `PATCH /api/blog/settings { category }`입니다. 둘 다 로그인 없이 같은 값이고 프로필을 읽는 문장 하나에서 함께 읽습니다. `PATCH /api/blog`로 보내면 모르는 칸 400입니다.
- 주소(`address`)·커버 스타일·영역 순서는 2026-12-11 팀장 결정으로 만들지 않습니다(보내면 모르는 칸 400).
- **동시 수정:** `revision`은 네 사진 칸까지 모든 칸을 함께 지킵니다. 처음 저장 전에는 1이고, 옛 `If-Match`는 409(`latestRevision`)입니다. 닉네임(`users`)과 이름·소개(`blog_profiles`)는 한 묶음으로 저장되어, 409·실패면 둘 다 안 바뀝니다. 같은 `Idempotency-Key`를 다시 보내면 첫 응답을 그대로 돌려줍니다.
- 본인 것만 고칩니다(주소·본문의 사용자 id를 받지 않고 로그인한 사람만). 주소의 사용자 id가 형식에 안 맞으면 400 "사용자 id가 올바르지 않습니다."
- 라우터는 각 주소 자체(`/`)만 받아 `/api/blogs/:userId/posts`·`/tags`·`/categories`와 `/api/blog/settings` 등 다른 영역과 겹치지 않습니다. 8-5의 나머지 칸(`todayViews`·`totalViews`)은 통계 작업에서 `BlogProfile`에 더합니다. 8-5 예시의 `avatar`는 보내는 이름과 같게 `image`입니다(#376).
- 표는 `migrations/0014_blog_profiles.sql`(`blog_profiles`, 사용자마다 한 줄)·`0017_blog_profiles_media.sql`(사진 네 칸)·`0018_blog_profiles_home.sql`(`phone`·`phone_public`·`phone_consented_at`·`sections`·`default_view`), 타입은 `/api/blog-profile.ts`입니다.
<!-- [자리] post (글·임시저장) -->

### 글·임시저장 (`src/routes/posts.ts`, `post-document.ts`, `posts-schema.ts`, 최성원 — #31 인계)

- 글 본문은 `src/routes/post-document.ts`의 `PostDocument`(zod)로 검증합니다. 노드·마크 종류뿐 아니라 **노드·마크마다 받는 값(attrs) 이름과 모양**도 정해 두었습니다(`ATTRS`, `button_action.md` 0-1 표). 새 값을 쓰는 에디터 기능을 넣으면 이 표와 `ATTRS`를 함께 고칩니다. 임시저장(`posts.ts`)과 발행·수정(`feat/backend-post-publish`)이 같은 함수를 씁니다. 허용하는 노드·마크와 한도는 `front/button_action.md` 0-1절입니다.
- 같은 파일의 `plainText(doc)`가 검색용 `plain_text`를 만듭니다.
- 임시저장 글은 완전 삭제하고, `posts.deleted_at`은 발행한 글의 휴지통용입니다(`button_action.md` 0-2).
- 임시저장은 `posts` 표의 `status='DRAFT'` 행입니다(`migrations/0002_posts.sql`). API는 `button_action.md` 1-1·1-2·1-4절.

### 글 발행·읽기·고치기·지우기 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #75)

`button_action.md` 1-3, 8-1, 8-4. 같은 `posts` 행을 `status='DRAFT'`에서 `'PUBLISHED'`로 바꿉니다(새 표 없음).

| 동작 | API | 성공 |
| --- | --- | --- |
| 발행 | `POST /api/posts/:id/publish` (`If-Match`, `Idempotency-Key`) | 200 `{ data: { id, url }, revision }` |
| 글 읽기 | `GET /api/posts/:id` | 200 글 전체(공개 글이거나 본인 글) |
| 고치기용 불러오기 | `GET /api/posts/:id?for=edit` | 200 글 전체 + `revision`(본인만) |
| 발행한 글 고치기 | `PATCH /api/posts/:id` (`If-Match`, `Idempotency-Key`) | 200 `{ data: { id, url }, revision }` |
| 지우기(휴지통) | `DELETE /api/posts { ids }` (`Idempotency-Key`) | 200 `{ data: null }` |
| 글 휴지통 목록 | `GET /api/manage/trash?page=&q=` | 200 `PostTrashPage` `{ items: [{ id, title, kind(post·notice·page), deletedAt, purgeAt }], total, page, pageSize(20) }` 지운 때 최근 순 (`post-trash.ts`) |
| 글 휴지통에서 읽기 | `GET /api/manage/trash/:id` | 200 `PostTrashDetail` 목록 칸 + `doc`(본문). 내 휴지통 글이 아니면 404 |
| 글 휴지통 복구 | `POST /api/manage/trash/restore { ids }` (`Idempotency-Key`) | 200 `{ restored }`. 하나라도 내 휴지통 글이 아니면 아무것도 안 바꾸고 404 |
| 글 휴지통에서 완전 삭제 | `DELETE /api/manage/trash { ids }` (`Idempotency-Key`) | 200 `{ purged }`. 30일을 기다리지 않고 바로 지우며 되돌릴 수 없다. 하나라도 내 휴지통 글이 아니면 아무것도 안 지우고 404 |
| 30일 뒤 완전 삭제 | 1시간 예약 작업 `purgeOldTrash` | 약관 제9조. 지운 지 30일 지난 글과 그 글의 댓글·공감·태그·사진 연결·이력·북마크·읽음·알림 줄을 지운다(한 번에 50개). 사진·파일은 media-cleanup이 R2에서 지운다 |

- 공개 규칙(8-1)은 서버에서 거릅니다. 남의 비공개 글·임시저장 글·휴지통 글·없는 글은 모두 404(있다는 것도 알리지 않음).
- `visibility`는 `public`·`neighbor`·`mutual`·`private`를 받습니다(#245). `protected`(보호, #254)는 아래 "보호 글" 절, `publishAt`은 아래 "예약 발행" 절
- 발행·고치기 묶음(`saveOnce`): `replaceTagWrites`(태그) → 마지막에 `UPDATE posts`. 마지막 줄은 글 주인·상태·revision과 함께 **고른 카테고리가 아직 내 것으로 있는지**(`categoryId`가 있을 때 `EXISTS`)를 확인합니다. 그래서 검사 뒤 카테고리가 지워져도 없는 카테고리를 가리키는 글이 남지 않고 묶음 전체가 되돌려집니다(반대 방향은 #73의 `NOT EXISTS`가 막음). 0줄이면 무엇 때문인지 다시 읽어 404·409·400으로 나눕니다.
- `published_at`은 처음 발행할 때만 `YYYY-MM-DDTHH:MM:SS.sssZ`로 넣고, 고칠 때는 그대로 둡니다. 블로그 카테고리 목록의 `hasNew`가 이 글자를 비교합니다.
- `slug`는 아직 비워 두고 `url`은 `/blog/p/<id>`입니다(최성원 `feat/backend-seo-url` 뒤에 바꿈). 수정 이력·예약 발행·`publish-defaults`는 이번 범위가 아닙니다. 본문 사진이 내 `media`인지는 #136에서 확인합니다(`[자리] media`).
- 지우기는 1~100개를 `json_each`로 한 번에 처리하고, 하나라도 지울 수 없으면 아무것도 지우지 않고 404입니다.

### 글 목록·글 관리·일괄 변경 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #76)

`button_action.md` 8-1, 8-5, 8-13 "글 관리". 과제 명세 (1)-필수1 "목록 화면(페이지네이션, 정렬 포함)".

| 동작 | API | 성공 |
| --- | --- | --- |
| 블로그 글 목록 | `GET /api/blogs/:userId/posts?category=&tag=&sort=&cursor=` | 200 `{ data: [{ id, title, excerpt, categoryId, coverPhotoId, isNotice, visibility, publishedAt }], nextCursor }` |
| 글 관리 목록 | `GET /api/manage/posts?state=&category=&page=&sort=&field=&q=` | 200 `{ data: { items, total, page, pageSize } }`(본인만) |
| 일괄 변경 | `PATCH /api/posts/bulk { ids, visibility?, categoryId? }` (`Idempotency-Key`) | 200 `{ data: { count } }` |

- 정렬 `sort`는 `latest`(기본)·`oldest`, 발행 시각(`published_at`) 기준이고 같은 시각은 id로 순서를 정합니다. 다른 값은 400.
- 블로그 목록은 cursor(공통 `http/cursor.ts`, 20개씩), 글 관리는 화면이 페이지 번호라 `page`(20개씩)입니다. 임시저장·휴지통 글은 두 목록 모두에서 빠집니다.
- 공개 규칙(8-1, #245): 작성자는 모두, 남은 공개 글 + 작성자를 이웃으로 추가했으면 이웃공개 글 + 서로 이웃이면 서로이웃공개 글. 못 보면 404. 규칙은 `posts-schema.ts` 한 곳: 글 하나는 `canRead`(쿼리에서 `neighborColumns`로 이웃 관계 두 칸을 같이 읽음 — 안 읽으면 이웃 글은 못 보는 쪽), 목록·글 수는 같은 규칙의 SQL `readableSql`. 이웃 관계는 저장하지 않고 읽을 때마다 `neighbors`(0022, 외래 키 없음)를 봐서 이웃을 끊으면 바로 못 봅니다. 댓글(`comments.ts`)·신고(`reports.ts`)도 같은 `canRead`를 씁니다. 글 관리는 본인 글만.
- 일괄 변경은 1~100개를 한 `UPDATE`로, 개수 확인과 카테고리 확인을 같은 문장 안에 두어 하나라도 안 맞으면 아무것도 바꾸지 않습니다(404, 남의 카테고리 400). `visibility`는 `public`·`private`만.

### 관리자 잠금 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #190)

신고 조치로 관리자가 비공개로 바꾼 글을 작성자가 다시 공개하지 못하게 합니다(#156 팀장님 결정). 표는 `migrations/0007_posts_admin_lock.sql`(`posts.admin_locked` 0·1).

- 고치기 `PATCH /api/posts/:id`, 일괄 변경 `PATCH /api/posts/bulk`에서 `visibility`가 `private`가 아니고(`public`·`neighbor`·`mutual`·`protected`, #245·#254) 잠긴 글이 섞이면 403 `FORBIDDEN` "관리자가 비공개로 바꾼 글이라 공개할 수 없어요."(아무것도 안 바뀜). 확인은 마지막 `UPDATE` 조건 안에 있어 확인과 쓰기 사이 틈이 없습니다.
- 비공개인 채로 고치기·카테고리 바꾸기·휴지통은 됩니다. 고치기 실패 순서: 404 → 409(revision) → 403(잠금) → 400(카테고리) → 400(사진·파일).
- `GET /api/posts/:id?for=edit`와 글 관리 목록 줄에 `adminLocked`. 남이 보는 글 읽기·블로그 목록에는 없습니다.
- 잠금 켜기는 신고 조치(`reports.ts`, 팀장님), 풀기는 관리자 화면 작업 때입니다.

### 발행 기본값 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #341)

1-3 "이 설정을 기본값으로 유지". 표는 `0009`의 `user_publish_defaults`(#335에서 만듦). 마이그레이션 없음.

- **저장:** 발행(`POST /:id/publish`, 예약 포함)에 `keepDefault: true`면 `keepDefaultWrites`가 batch의 마지막 `UPDATE` **앞에서** 카테고리·주제·공개 범위·옵션을 사용자당 한 줄로 덮어씁니다(`ON CONFLICT DO UPDATE`). 발행이 실패하면 함께 되돌아갑니다. 보호는 기본값으로 두지 않아 공개 범위만 이전 값(처음이면 `public`)을 씁니다. 글(`kind = 'post'`)만 저장합니다.
- **읽기:** `GET /api/posts/publish-defaults`(`GET /:id`보다 먼저 등록). 저장한 적이 없으면 공개 범위는 블로그 설정 `contents.defaultState`(`visibilityOfDefaultState`), 지워진 카테고리는 `null`(`toPublishDefaults`).

### 수정 이력 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #332)

명세 (1)-선택2. 표는 `migrations/0009_post_revisions_publish_defaults.sql`의 `post_revisions`(기본 키 `(post_id, revision)`). 같은 파일의 `user_publish_defaults`는 발행 기본값 PR이 씁니다(정민성 마지막 번호에 묶음, 팀장님 결정).

- **남기기:** 고치기(`PATCH /:id`)와 되돌리기의 batch에서 마지막 `UPDATE posts` **앞에** `keepRevisionWrites`(지금 제목·본문을 지금 revision으로 `INSERT … SELECT`, 50판 넘는 오래된 판 `DELETE`)를 둡니다. 고치기가 0줄이면 `saveOnce`가 이력 쓰기까지 되돌립니다. 일괄 변경·예약 발행·임시저장은 남기지 않습니다.
- **보기:** `GET /:id/revisions`(본문 없이 최신순), `GET /:id/revisions/:rev`. 로그인 필요(401), 작성자의 발행 글이 아니면(남·휴지통·없는 글) 404 — 글 읽기와 같이 있다는 것도 알리지 않습니다.
- **되돌리기:** `POST /:id/revisions/:rev/restore`(`If-Match`). 그 판의 제목·본문·`plain_text`와 사진 묶음(`post_media`)을 바꾸고, 대표 사진도 그 판의 사진 중에서 맞추며(`withCover`와 같은 규칙, #335 리뷰), 사진·파일 확인(`MEDIA_OK`)은 고치기와 같습니다. 실패 원인은 `whySaveFailed`(404 → 409 → 400 사진·파일).
- 블로그 초기화(`blog-reset-schema.ts`)는 `post_revisions`(글보다 먼저)와 `user_publish_defaults`도 지웁니다.
- 이전 판의 사진은 묶지 않습니다(지금 본문만 `post_media`). 정리 작업(#201)이 지운 사진이 든 판으로 되돌리면 400입니다(범위 밖).

### 예약 발행 (`src/routes/posts.ts`, `src/scheduled-publish.ts`, 정민성 — #318)

명세 (1)-선택2. 마이그레이션 없음(`posts.publish_at`은 `0002`).

- **예약하기:** `POST /api/posts/:id/publish`에 `publishAt`(ISO 8601) → `scheduleAt`이 5분 뒤 ~ 1년 안인지 보고 UTC 밀리초(`toISOString`, 예약 작업이 글자로 비교)로 바꿔 `publish_at`에 저장. 같은 마지막 `UPDATE`라 카테고리·사진·revision 확인은 바로 발행과 같고, `status`만 `DRAFT` 그대로입니다.
- **발행:** `scheduled.ts`가 5분마다(`/wrangler.jsonc` `*/5 * * * *`) `publishDuePosts`를 부릅니다. `publish_at <= 지금`인 임시저장 글(서식 제외, 한 번에 100개)을 `PUBLISHED`·`published_at = publish_at`·`publish_at = NULL`·revision + 1. 지워진 카테고리는 비웁니다.
- **취소:** `DELETE /api/posts/:id/schedule`(`If-Match`). 예약 없음 404, 옛 revision 409. 예약 작업과 동시에 와도 같은 `UPDATE` 조건(`publish_at IS NOT NULL`)이라 한쪽만 됩니다.
- **보이는 곳:** 임시저장 목록·불러오기의 `publishAt`, 글 관리 `state=scheduled`(줄의 `publishedAt`은 `null`, `publishAt` 값). 발행 전이라 남에게는 안 보입니다.

### 보호 글 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #254)

글마다 비밀번호를 거는 티스토리식 보호 글입니다. 표는 `migrations/0008_posts_password_kind_media_unused.sql`(`ADD COLUMN`만 — `posts`를 다시 만들면 `post_tags`가 `ON DELETE CASCADE`로 지워짐). 0008에는 3번 작업의 `posts.kind`와 #201의 `media.unused_since`도 같이 있습니다(정민성 번호대를 한 파일에 묶음, 팀장님 결정).

- **저장:** DB `visibility`는 `'private'` 그대로, `password_hash`(bcrypt, `auth-password.ts`의 `hashPassword`·`checkPassword` 재사용)가 있으면 보호. API에서만 `"protected"`(`storedVisibility`). 비밀번호 확인을 빠뜨린 쿼리가 있어도 비공개라 본문이 새지 않습니다. 비밀번호·해시는 어떤 응답에도 없습니다.
- **입력:** 발행·고치기 `visibility: "protected"` + `password`(4~30자, 그리고 bcrypt가 앞 72바이트만 읽으므로 로그인과 같은 `PASSWORD_MAX_BYTES` 72바이트 — 한글 24자 — 까지, #254 세웅님). 고치기에서 `password`를 빼면 기존 해시 유지(`CASE WHEN … THEN password_hash`), 원래 보호가 아니던 글이면 마지막 `UPDATE`가 0줄 → 400 "보호 글 비밀번호를 입력해 주세요."(실패 순서 404 → 409 → 403 잠금 → 400 비밀번호 → 400 카테고리 → 400 사진·파일). 다른 공개 범위로 바꾸면 해시를 지웁니다. 일괄 변경으로 보호는 400.
- **남이 볼 때:** 글 읽기는 본문 없이 `toProtectedPreview`, 블로그 목록은 제목만(`listedSql` = `readableSql` + `protectedShownSql`, 요약·대표 사진은 `toBlogPostPage`가 비움), 카테고리 글 수 포함, 태그 목록·`?tag=` 목록 제외. 사진·파일은 `reader`(`private, no-store`). 댓글·신고는 `canRead` 그대로라 작성자만.
- **잠금 풀기:** `POST /api/posts/:id/unlock { password }`(로그인 필요) → 맞으면 글 전체, 틀리면 403 "비밀번호가 틀렸어요.". 횟수 제한은 `/wrangler.jsonc` `ratelimits`의 `UNLOCK_RATE_LIMITER`(키 `unlock:<사용자 id>`, 1분 10번, 넘으면 429) — 전체 요청 제한(1분 120번)과 따로 셉니다.
- 글 관리 `state=protected`는 `password_hash IS NOT NULL`, `state=private`은 `IS NULL`인 비공개 글.
- 관리자 잠금 글은 보호로 바꿀 수 없고(403), 해시가 남아 있어도 남에게는 비공개(목록·미리보기·잠금 풀기 없음).

### 링크 카드 미리보기 (`src/routes/link-preview.ts`, `link-preview-schema.ts`, 정민성 — #342)

`button_action.md` 2-7. `POST /api/link-preview { url }`(`[자리] post`에 `app.use` 한 줄) → `{ title, description, image, siteName }`, 못 읽으면 200 `{ status: "unavailable" }`. 서버가 남의 서버에 대신 접속하므로(SSRF) 접속 전·리다이렉트마다 같은 검사를 합니다.

- **주소:** `openableUrl` — http·https, 포트 80·443, `user:pass@`·`localhost`·`.local`·`.internal` 거절.
- **IP:** Workers에는 DNS 조회 함수가 없어 DoH(`cloudflare-dns.com/dns-query`, A·AAAA)로 조회하고, 답한 주소가 **전부** 공개(`isPublicIp`)일 때만 접속. IP 주소 그대로면 조회 없이 같은 판정.
- **가져오기:** `redirect: "manual"`로 3번까지(#307: Workers는 `"error"` 미지원), 전체 5초(`AbortController`), 앞 64KB만 스트림으로 읽기, `text/html`만.
- **뽑기:** `extractPreview` — og 태그 → `<title>`·description, `cleanText`로 글자만(100·300·100, 본문 `oglink` 검사와 같은 UTF-16 단위로 세고 이모지는 반으로 안 자름), 이미지는 http·https 절대 주소로.
- **횟수:** `/wrangler.jsonc` `ratelimits`의 `LINK_PREVIEW_RATE_LIMITER`(키 `link-preview:<사용자 id>`, 1분 20번, 넘으면 429).
- **본문:** `post-document.ts`에 `oglink` 노드(`url` 필수·`title`·`description`·`image`·`siteName`·`align`, 안에 내용 없음). 저장 때 모양만 보고 다시 가져오지 않으며, 제목·설명은 `plain_text`(검색)에 들어갑니다.
- 한계: DoH 조회와 실제 접속 사이에 DNS 답이 바뀌는 경우(DNS rebinding)는 막지 못합니다. Cloudflare Workers의 `fetch`는 사설망에 닿지 않아 실제 위험은 작습니다.

### 글 종류·공지·페이지·서식 관리 (`src/routes/posts.ts`, `posts-schema.ts`, 정민성 — #317)

`posts.kind`(`post`·`page`·`template`, #255의 `0008`)를 씁니다. 마이그레이션 없음.

- **종류는 처음 임시저장 때 한 번:** `POST /api/posts/drafts`의 `kind`(기본 `post`, `DraftCreateBody`). 이후 본문(`PostDocument`·`PublishBody`·`PostEditBody`)은 `kind`를 받지 않아 바뀌지 않으므로, 발행·고치기는 `refuseByKind`가 먼저 읽어 서식 발행(400)·페이지의 카테고리·태그·공지(400)를 막습니다.
- **`post`만 나오는 곳:** 블로그 글 목록, 글 관리, 태그·카테고리 글 수, 피드(`feed.ts`)·홈(`home.ts`)·검색(`search.ts`)·통계(`stats.ts`의 인기 글·최근 글, 팀장님 파일에 — 팀장님 확인 2026-12-10, `p.kind = 'post'` 한 줄씩). 임시저장 목록·개수는 `template`만 뺍니다. 공감·책갈피·댓글·글 읽기는 페이지에도 됩니다.
- **서식:** 임시저장(`DRAFT`)으로만, `TEMPLATES_MAX`(50)는 INSERT 조건 안에서 셉니다.
- **관리 API:** `/api/manage/notices`·`/pages`·`/templates`(`[자리] post`에 `app.use` 세 줄). `GET ?page=&q=`(`parseManageListQuery`, 제목 `instr`), `DELETE { ids }`는 공지·페이지 휴지통(`trashManaged`), 서식 영구 삭제(`post_media` 함께) — 모두 "전부 아니면 전부 안 함" 404.

### 태그 (`src/routes/tags.ts`, `tags-schema.ts`, 정민성 — #74)

`button_action.md` 1-3 "태그". 글 하나의 태그는 `post_tags` 표(`migrations/0003_post_tags.sql`)에 한 줄씩 있습니다.

| API | 본문·주소 | 비고 |
| --- | --- | --- |
| `GET /api/tags` | `?sort=popular\|name` | 내 블로그 태그와 글 수 `[{ tag, count }]`. 로그인 필요 |
| `GET /api/blogs/:userId/tags` | `?sort=popular\|name` | 그 블로그의 태그. 남이 보면 그 사람이 읽을 수 있는 글만 셉니다(8-1). 로그인 없어도 됨 |

- 발행한 글(`status='PUBLISHED'`, `deleted_at IS NULL`)만 셉니다. `popular`(기본)는 글 수가 많은 순, `name`은 이름순이고 100개까지입니다.
- 태그 입력 검사는 `Tags`(zod): 앞의 `#`·앞뒤 공백을 지우고 같은 태그는 하나로 합칩니다. 30개까지, 한 개 1~30자, 안에 띄어쓰기·쉼표·`#`가 있으면 400.
- 발행·수정 API는 `replaceTagWrites(postId, tags)`가 주는 문장 2개(지우기·넣기)를 `saveOnce` 묶음 **앞쪽**에 넣고, 글 주인·revision을 확인하는 `UPDATE posts`를 마지막에 둡니다. 태그 수와 상관없이 값 3개만 묶습니다(`json_each`, D1 쿼리당 값 100개 한도). 없는 글이면 태그를 넣지 않으므로 외래 키 오류(500) 대신 마지막 `UPDATE`가 0줄이 되어 404가 됩니다.

<!-- [자리] category (카테고리) -->
### 카테고리 (`src/routes/categories.ts`, `categories-schema.ts`, 정민성 — #73)

| 동작 | API | 성공 |
| --- | --- | --- |
| 내 카테고리 트리(발행 창·블로그 관리) | `GET /api/categories` | 200 `{ data: [{ id, name, children: [{ id, name }] }], revision }` |
| [변경사항 저장] | `PUT /api/categories { tree: [{ id?, name, children? }] }` | 200 저장된 트리(새 카테고리 id 포함) + 다음 `revision` |
| 함께 쓰는 이름(발행 창) | `GET /api/categories/shared` | 200 `{ data: { names } }`(많이 쓰는 순, 500개까지) |
| 직접입력 [저장] | `POST /api/categories { name }` (`Idempotency-Key`) | 201 새 카테고리 `{ id, name }`, 내게 이미 있으면 200 |
| 삭제 안내 [확인] | `DELETE /api/posts/:id/category-notice` | 200(작성자 것만 지움) |
| 운영자 목록 | `GET /api/admin/categories` | 200 `{ items, removals }` |
| 운영자 삭제 | `POST /api/admin/categories/delete { name, reason }` (`Idempotency-Key`) | 200 `{ postCount }`, 없으면 404 |
| 블로그 카테고리 창·왼쪽 메뉴 | `GET /api/blogs/:userId/categories` | 200 `{ data: [{ id, parentId, name, count, hasNew }] }` |

- 내 트리 조회·저장은 로그인 필수(`requireUser`). 저장은 `Idempotency-Key`와 `If-Match`(revision)가 필요합니다. 한 번도 저장하지 않은 사람은 빈 트리, revision 1입니다.
- 저장은 **트리 전체**를 화면 순서대로 보냅니다. `id`가 없으면 새 카테고리, 있으면 이름 변경·이동이고, 보내지 않은 id는 지웁니다.
- 입력 규칙(400): 2단까지(하위 카테고리 아래에 또 있으면 "카테고리는 2단까지 만들 수 있어요."), 위·하위 합쳐 500개, 이름 1~40자(앞뒤 공백 제거), 같은 id 두 번, 남의·없는 id, 모르는 칸.
- 함께 쓰는 카테고리(`src/routes/shared-categories.ts`, 팀장 2026-12-16): 줄은 그대로 회원마다 있고 같은 이름(대소문자 무시)을 한 카테고리로 봅니다. 운영자가 이름을 지우면 모든 블로그의 줄을 지우고 글은 `category_id = NULL`로 남기며, `category_removals`(기록)와 `post_category_notices`(작성자 안내, 0045)에 사유를 남깁니다.
- 표: `0004_categories.sql`의 `categories`(사용자·위 단·이름·순서)와 `category_trees`(사용자별 revision). 줄은 `json_each`로 한 번에 묶어 500개도 값 몇 개로 저장합니다(D1 쿼리당 값 100개 한도).
- 삭제(409): 지우는 카테고리에 휴지통 밖 글(공개·비공개·임시저장)이 있으면 409. 휴지통 글만 있으면 지우고, 그 글의 `category_id`를 같은 `saveOnce` 묶음에서 NULL로 바꿉니다(되살려도 없는 카테고리를 가리키지 않게). 검사 뒤 그 카테고리에 글이 들어오면 마지막 revision 줄이 0줄이 되어 묶음 전체가 되돌려지고 같은 409입니다.
- 블로그 목록: 로그인 없어도 됩니다. 화면 순서(위 단 → 그 하위)로 펼치고, `count`는 그 카테고리에 직접 넣은 발행 글(휴지통 제외) 수입니다. 주인은 모든 발행 글, 남은 그 사람이 읽을 수 있는 글만 셉니다(8-1 이웃 규칙 포함, 태그 목록과 같음). `hasNew`는 그중 새 글 기간 안에 발행한 글이 있으면 `true`(8-5 빨간 N).
- 새 글 기간(#100): 그 블로그 주인의 카테고리 설정 `category.newDays`(1~7일, 저장한 적 없으면 3일)이고, `category.showNew`가 `false`면 모두 `false`입니다. 설정은 블로그 설정 API(`PATCH /api/blog/settings { category }`, `blog-settings-schema.ts`의 `[자리] category`)로 저장합니다. 기간 계산은 `categories-schema.ts`의 `newSince`.
<!-- [자리] media (사진·파일) -->

### 사진·파일 올리기·보기 (`src/routes/media-upload.ts`, `media.ts`, `media-image.ts`, `media-file.ts`, 정민성 — #125·#149)

`button_action.md` 3-1, 3-2. 과제 명세 (1)-선택1 "에디터 내 이미지 업로드".

| 동작 | API | 성공 |
| --- | --- | --- |
| 사진 올리기 | `POST /api/media/images` (multipart, 필드 `file`, `Idempotency-Key`, 편집한 사진은 글자 칸 `editedFrom`) | 201 `{ data: { id, width, height, editedFrom } }`(로그인 필요) |
| 사진 보기 | `GET /api/media/:id` | 200 사진 바이트(`Content-Type`, 누구나 보는 사진은 오래 캐시). 비공개 글에만 쓰인 사진은 주인만, 남은 404 |
| 휴대폰용 작은 사진 | `GET /api/media/:id?size=small` (#629) | 가로 800px 이하 WebP. 볼 수 있는 사람은 원본과 같다. 처음 볼 때 Cloudflare Images(`env.IMAGES`)가 한 번 만들고 R2 `small/<storage_key>.webp`에 둔다(`src/routes/media-small.ts`). 무료 한도(한 달 새 변환 5,000번)를 넘거나 만들지 못하면 원본을 1시간만 캐시하게 준다. 원본을 지울 때 함께 지운다. 다른 `size`는 400 |

- **서버는 사진을 디코딩·변환하지 않습니다**(`sharp`는 Workers에서 안 되고 디코딩은 CPU를 많이 씀, 팀장님 2026-12-07 결정). 회전·크기 줄이기·WebP 변환과 사진 편집은 화면이 canvas로 하고 올립니다.
- 서버는 파일 앞부분 바이트만 읽습니다: 형식(JPG·PNG·WebP), 10MB 이하, 머리의 가로·세로 1920 이하. 그 뒤 메타데이터 덩어리(JPEG `APP1`·`APP13`·`COM`, WebP `EXIF`·`XMP `, PNG `eXIf`·`tEXt`·`zTXt`·`iTXt`)를 바이트 단위로 잘라 내고 R2에 씁니다. JPEG 방향 값만 작은 EXIF로 남깁니다.
- 형식 판별·크기 읽기·잘라 내기는 Workers를 쓰지 않는 `media-image.ts`의 순수 함수라 단위 테스트합니다.
- **사진 편집 저장(#347):** 편집기(3-2)는 편집한 사진을 같은 주소로 새 사진으로 올리면서 `editedFrom=<원본 id>`를 보냅니다. 내 사진(`IMAGE`)만 되고, 남의 사진·파일·없는 id·빈 값은 같은 400 "편집할 원본 사진을 찾을 수 없어요."(R2에 올리기 전에 거절). 사본을 다시 편집하면 `media.edited_from`에는 맨 처음 원본을 적어 한 단계만 생깁니다(정리 작업 #201이 "마지막 사본이 지워질 때 원본도"를 한 단계로 봄). 편집 내용(JSON)은 저장하지 않습니다(열 없음, 실행 취소·원본으로는 화면 상태). `editedFrom`은 보낼 때만 중복 저장 키 지문에 들어갑니다.
- **사진 올리기는 Express를 거치지 않습니다**(팀장님 2026-12-07). Express가 10MB 본문을 읽는 데 CPU 150~440ms를 써서, `src/index.ts`가 `POST /api/media/images`만 `media-upload.ts`로 보내고 Workers `Request.formData()`로 바로 읽습니다. 그래서 요청 입구(같은 출처 403 → 로그인 → 요청 수 제한 429 → 401)와 `Idempotency-Key` 저장을 같은 규칙으로 그 파일에서 다시 합니다(`http/idempotency.ts`와 SQL을 같게 유지). 중복 저장 키의 지문은 본문 전체가 아니라 파일 이름·크기·앞뒤 64KB입니다(multipart 경계는 보낼 때마다 바뀌고, 10MB 전체 해시는 CPU를 많이 씀). 보기(`GET`)는 `media.ts`(Express)입니다.
- **요금제:** 10MB 가까운 사진 올리기는 Express 밖에서도 CPU 27~146ms(보통 ~70ms)라 무료 플랜 한도(요청당 10ms)를 넘습니다. **운영은 Workers 유료 플랜(월 5달러, 요청당 CPU 기본 30초)으로 가정**하고, 배포 전에 팀장님이 요금제만 바꿉니다(2026-12-07). 측정값은 PR #129.
- 저장 위치는 서버가 정합니다: `editor-media/<사용자 id>/<무작위 UUID>-<정리한 파일 이름>`. 표는 `migrations/0005_media.sql`(`media`), 타입은 `/api/media.ts`입니다.
- **글에 사진 묶기(#136):** 임시저장·발행·고치기 때 본문 `photo:<id>`로 `post_media`(`migrations/0006_post_media.sql`)를 갈아끼웁니다(`media.ts`의 `replaceMediaWrites`, 태그와 같은 방식, 사진·파일 id는 한 번씩). 마지막 글 쓰기가 `MEDIA_OK`(본문 사진·파일이 모두 내 것인지)를 카테고리 확인과 함께 보고, 아니면 묶음 전체가 되돌려져 400 "사진을 찾을 수 없어요." 같은 사진을 여러 글에 쓸 수 있어 `media.post_id`는 쓰지 않습니다.
- **보기 권한(#136):** ① 글 밖에서 쓰는 사진(`USED_OUTSIDE_POSTS` = 블로그 프로필의 사진 네 칸, #376) → 누구나, ② 글에 쓰인 사진 → 그 글 중 하나라도 읽을 수 있는 사람(이웃공개·서로이웃공개 글은 `neighborReadableSql`로 이웃 규칙, #245 — 파일 내려받기도 같음), ③ 안 쓰인 사진 → 누구나. 판단은 `media-image.ts`의 `photoAccess`(테스트). 주인·이웃만 보는 사진은 `private, no-store`.
- **파일 올리기·내려받기(#149, 3-5):** `POST /api/media/files`(multipart `file`, `Idempotency-Key`) → 201 `{ id, fileName, bytes }`, `GET /api/media/:id/download`. 사진과 같은 입구·같은 Express 밖 경로(`media-upload.ts`). 10MB, 실행 파일은 확장자와 앞부분 바이트(`MZ`·`ELF`·Mach-O)로 거부(`media-file.ts`의 순수 함수, 테스트). `mime`은 `application/octet-stream` 고정, 내용은 그대로 저장.
- 본문 `file:<id>`도 `post_media`에 묶고 마지막 쓰기에서 "모두 내 파일"을 확인합니다(`MEDIA_OK`, 사진·파일을 함께 보고 아니면 400). 내려받기는 글에 쓰인 파일이면 그 글을 읽을 수 있는 사람, **안 쓰인 파일은 주인만**, 그 밖은 404. `Content-Disposition: attachment; filename*=UTF-8''…`.
- **정리 작업(#201, `src/media-cleanup.ts`):** 매시 정각 예약 작업(`scheduled.ts`)이 ① 다시 쓰이게 된 줄의 `media.unused_since`(0008)를 비우고 ② 처음 안 쓰인 줄에 지금 시각을 적고 ③ 7일 지난 줄을 오래된 순으로 500개까지 D1에서 지운 뒤(`DELETE … RETURNING storage_key`, 한 문장이라 그 사이 글이 묶으면 안 지움) R2에서 지웁니다. "안 쓰임" = `post_media` 줄 없음 + 수정 이력(`post_revisions.doc`)에 `photo:<id>`·`file:<id>`로 없음(#374, `REVISION_MEDIA_IDS`) + `USED_OUTSIDE_POSTS`가 거짓. 휴지통 글의 이력도 남아 있어 그 사진은 안 지우고, 이력이 지워지는 블로그 초기화(또는 글마다 50판을 넘김) 뒤 다음 정리부터 대상이 됩니다. 임시저장·휴지통 글의 사진은 줄이 남아 안 지웁니다. 편집 사본(`edited_from`)이 남은 원본은 남기고, 사본을 지운 실행에서 한 번 더 돌아 원본을 지웁니다. 남으면 다음 정각에 이어서, 지운 수는 로그 `media: deleted N unused rows`. R2 지우기가 실패하면 줄 없는 파일만 남습니다(로그).
  - **글 밖에서 사진을 쓰는 새 기능(프로필 사진 등)은 같은 PR에서 그 표를 `media.ts`의 `USED_OUTSIDE_POSTS`에 더해야 합니다.** 안 더하면 그 사진이 7일 뒤 지워집니다.
  - 로컬에서 돌려 보기: `pnpm dev --test-scheduled` 후 위 Idempotency-Key 절의 정각 실행 요청(`time`은 밀리초). 7일은 로컬 DB에서 `unused_since`를 8일 전으로 바꿔 확인합니다.
<!-- [자리] editor (링크 카드·장소·맞춤법) -->
<!-- [자리] seo (SEO — 최성원) -->
<!-- [자리] perf (성능 — 최성원) -->
### 블로그 첫 화면 새 글 (`src/routes/feed.ts`, 최성원)

타입은 `/api/feed.ts`. `GET /api/feed`는 모든 블로그의 발행된 공개 글(`kind = 'post'`, 휴지통 아님) 30개를 새것부터 `{ items: [{ id, author, title, excerpt(150자), coverUrl, publishedAt }] }`로 줍니다. **로그인 없이도 읽힙니다**(#416): 로그인하지 않은 사람도 블로그 첫 화면(/blog)을 보기 때문이고, 공개 글 화면에 이미 나오는 것만 줍니다. `GET /api/users/:id`(회원 이름)는 로그인해야 합니다.
<!-- [자리] search (검색 — 최성원) -->
<!-- [자리] reaction (공감·북마크 — 최성원) -->

### 검색 (`src/routes/search.ts`, `search-schema.ts`, 최성원)

타입은 `/api/search.ts`. 표는 따로 없고 `posts`·`post_likes`(0026)를 읽습니다.

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/search?q=&topic=&sort=&cursor=` | 탐색·위 막대 검색. 로그인 필요. 공개·발행·휴지통 아님·검색허용 켠 글만 → `[{ id, author, title, excerpt, coverUrl, publishedAt, topic, likeCount }]` 20개씩, `nextCursor` |

- `q`: 100자까지, 제목·본문에서 대소문자 무시(`instr(lower())` — D1의 LIKE는 긴 검색어에서 오류라 쓰지 않음). 없으면 전체.
- `topic`: 30자까지, 발행 때 고른 주제와 같은 글만. `sort`: `latest`(기본, 발행 시각) · `popular`(♡ 수, 같으면 최신).
- 두 번 보낸 값·이상한 `sort`·`cursor`·너무 긴 값은 400.

### 글 공감 ♡ (`src/routes/post-likes.ts`, `post-likes-schema.ts`, 최성원)

타입은 `/api/likes.ts`, 표는 `migrations/0026_post_likes.sql`(`post_likes`, 한 사람이 한 글에 한 줄).

| 요청 | 하는 일 |
| --- | --- |
| `POST /api/posts/:id/like` | 공감. 로그인·`Idempotency-Key` 필요, 본문 없음 → `{ liked: true, likeCount }` |
| `DELETE /api/posts/:id/like` | 공감 취소 → `{ liked: false, likeCount }` |
| `GET /api/post-counts?ids=a,b,c` | 글 여러 개(50개까지)의 `{ postId, likeCount, liked, commentCount, bookmarked }`를 보낸 순서대로(목록·피드의 ♡·💬 수). `commentCount`는 지우지 않은 댓글·답글 수. 로그인 없어도 됨(liked는 false) |
| `GET /api/avatars?ids=a,b,c` | 회원 여러 명(50명까지)의 프로필 사진 `{ items: [{ userId, image }] }`를 보낸 순서대로. `image`는 사진 id(`GET /api/media/:id`), 사진을 올리지 않은 회원은 빠짐. 로그인 없어도 됨 |

- 글 읽기 규칙(`canRead`)을 그대로 따릅니다. 없는 글·임시저장·휴지통·못 읽는 글은 404, 목록에서는 빠집니다.
- 두 번 누르기·없는 공감 취소는 오류가 아니라 지금 상태를 200으로 돌려줍니다. 동시에 두 번 눌러도 한 줄만 생깁니다.
- 발행 창의 공감 허용(`options.like`)을 끈 글은 새 공감이 403 "공감을 허용하지 않은 글이에요."입니다. 이미 한 공감의 취소는 됩니다.
- 공감 알림(`kind: "like"`)은 글쓴이에게 한 사람·한 글마다 한 번만 갑니다(취소 후 다시 눌러도 더 안 감). 내 글에 내가 누르면 알림 없음.

### 북마크(책갈피) (`src/routes/bookmarks.ts`, `bookmarks-schema.ts`, 최성원)

타입은 `/api/bookmarks.ts`, 표는 `migrations/0027_bookmarks.sql`(`bookmarks`, 한 사람이 한 글에 한 줄). 모두 로그인 필요, 내 북마크만 다룹니다.

| 요청 | 하는 일 |
| --- | --- |
| `PUT /api/bookmarks/:postId` | 북마크. `Idempotency-Key` 필요, 본문 없음 → `{ bookmarked: true }`. 읽을 수 없는 글(남의 비공개·휴지통·없는 글)은 404 |
| `DELETE /api/bookmarks/:postId` | 해제 → `{ bookmarked: false }`. 글이 비공개·휴지통이 되었어도 내 줄은 지울 수 있음 |
| `GET /api/bookmarks?cursor=` | ☰ 북마크: `[{ postId, bookmarkedAt, post }]` 최근에 북마크한 것부터 20개씩, `nextCursor`. 지금 읽을 수 없는 글은 빠짐 |

- 두 번 누르기·없는 북마크 해제는 오류가 아니라 200입니다.
- 목록·피드의 책갈피 표시는 `GET /api/post-counts`의 `bookmarked`(로그아웃이면 false)로 같이 옵니다.

<!-- [자리] neighbor (이웃 — 최성원) -->

### 이웃 (`src/routes/neighbors.ts`, `src/routes/neighbor-groups.ts`, 최성원)

`button_action.md` 8-7·8-15절. `neighbors` 한 줄 = "user_id가 target_id를 이웃으로 추가". **서로이웃은 양쪽 줄이 다 있을 때**이고 따로 저장하지 않습니다.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/neighbors?direction=out\|in&cursor=` | — | `{ items: [{ userId, mutual, addedAt, groupId }], total }` 이웃추가순 50개, `nextCursor` |
| `GET /api/neighbors/requests` | — | 서로이웃 신청 `[{ userId, requestedAt }]` = 나를 추가했지만 내가 아직 추가하지 않은 사람 |
| `POST /api/neighbors/:userId` | — | 201 `{ userId, mutual }` (자기 자신 400, 이미 이웃 409) |
| `DELETE /api/neighbors/:userId` | — | `null` (이웃이 아니면 404) |
| `PATCH /api/neighbors/:userId` | `{ groupId }` (내 그룹 id, `null`이면 그룹 없음) | `{ groupId }` (내가 추가한 이웃이 아니면 404 "이웃이 아닙니다.", 내 그룹이 아니면 404 "그룹을 찾을 수 없습니다.") |
| `GET /api/neighbor-groups` | — | `[{ id, name, count }]` 만든 순서, `count` = 그 그룹의 내 이웃 수 (50개까지라 쪽 나눔 없음) |
| `POST /api/neighbor-groups` | `{ name }` (1~20자) | 201 `{ id, name }` (같은 이름 409, 50개까지 — 한도는 INSERT 안에서 확인해 동시에 만들어도 넘지 않음) |
| `PATCH /api/neighbor-groups/:id` | `{ name }` (1~20자) | `{ id, name }` (같은 이름 409, 내 그룹이 아니면 404) |
| `DELETE /api/neighbor-groups/:id` | — | `null`, 그 그룹의 이웃은 그대로 두고 그룹 없음으로 바꿈 (내 그룹이 아니면 404) |

- 쓰기는 `Idempotency-Key` 필수. 타입은 `/api/neighbors.ts`.
- 이름 검색(`q`)·이름순 정렬은 사용자 표(박세웅)가 생긴 뒤 지원합니다. 그전에는 보내면 400입니다(무시하지 않음).
- 상대 사용자가 실제로 있는지 확인은 이후 작업입니다.

<!-- [자리] notification (알림 — 최성원) -->

### 알림 (`src/routes/notifications.ts`, 최성원)

`button_action.md` 8-9·8-10절. 내 알림만 다룹니다(남의 알림은 404).

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/notifications?cursor=` | — | `{ items, unreadCount }` 최신순 20개, `nextCursor`(마지막 장이면 null) |
| `POST /api/notifications/read` | `{ ids? }` (없으면 전부, 1~100개. id 목록은 JSON 하나로 묶어 D1에 넘겨 D1의 "쿼리당 값 100개" 한도와 상관없음) | `null` |
| `DELETE /api/notifications/:id` | — | `null` (내 것이 아니거나 없으면 404) |
| `DELETE /api/notifications` | — | `null` (모두 삭제) |

- 쓰기는 `Idempotency-Key` 필수(알림은 revision이 없어 `If-Match`는 받지 않음). 읽을 것·지울 것이 없어도 성공(200)입니다.
- `nextCursor`는 주소에 그대로 붙여도 되는 값입니다(`?cursor=<값>`, base64url).
- 알림 한 줄: `{ id, kind: "like" | "comment" | "neighbor", actorId, postId, at, read }`. 보낸 사람 이름·사진은 사용자 API가 생기면 붙입니다. 타입은 `/api/notifications.ts`.
- 알림은 일이 생기는 곳에서 만듭니다: 댓글·답글은 `comments.ts`(댓글 쓰기), 공감은 `post-likes.ts`, 이웃 추가는 `neighbors.ts`.

<!-- [자리] stats (통계 — 최성원) -->
<!-- [자리] blog-setting (블로그 설정 — 최성원) -->

### 블로그 꾸미기·설정 (`src/routes/blog-settings.ts`, 최성원)

`button_action.md` 8-13·8-15절. 사용자마다 `blog_settings` 한 줄(설정 문서 JSON + revision)에 저장합니다. 저장한 적이 없으면 화면의 처음 값과 revision 1을 돌려줍니다.

| API | 본문 | 비고 |
| --- | --- | --- |
| `GET /api/blog/settings` | — | `{ data: BlogSettings, revision }` |
| `PATCH /api/blog/settings` | `{ sidebar?, mobile?, contents?, font?, share?, timezone?, featured? }` | 보낸 칸만 합침. 모르는 칸은 400. CCL은 `contents.ccl`·`share.ccl` 어느 쪽으로 보내도 둘 다 바뀐다. `featured`(대표글, 내 글 id 0~3개, 같은 글 두 번 400)는 통째로 바뀐다 |
| `PUT /api/blog/sidebar` | `{ modules }` | 사이드바 1에 놓을 모듈, 순서대로(아는 모듈만, 중복 불가) |
| `PUT /api/blog/menu` | `{ items }` | 메뉴 이름(1~20자, 30개까지) |
| `PUT /api/blog/links` | `{ items: [{ url, name }] }` | http·https 주소만, 100개까지 |
| `PUT /api/blog/plugins/:id` | `{ on }` | 모르는 플러그인은 404 |

- 저장은 모두 `Idempotency-Key`·`If-Match` 필수. 성공하면 바뀐 설정 전체와 새 revision을 돌려줍니다.
- 값은 화면의 선택지 글자 그대로입니다(예: `"사용 안 함"`, `"임의순"`). 타입은 `/api/blog-settings.ts`, 선택지·한도는 `src/routes/blog-settings-schema.ts`에 있습니다.
- 다른 담당의 설정 칸(댓글·차단 — 박세웅, 카테고리 표시 — 정민성 등)은 같은 문서에 칸을 더합니다. `blog-settings-schema.ts`의 `SettingsPatch`·`DEFAULT_SETTINGS`·`withDefaults`·`applyPatch`와 `/api/blog-settings.ts`의 `BlogSettings`·`BlogSettingsPatch`에 있는 **자기 `// [자리] <영역>` 줄 바로 밑에만** 그 칸을 씁니다(`app.ts`와 같은 방식, 어떤 순서로 병합해도 충돌 없음). 자리가 없는 영역은 이 파일 담당(최성원)에게 자리 추가를 요청합니다. 아직 추가하지 않은 칸도 이 API로 저장할 때 지워지지 않고 그대로 남습니다(`withDefaults`가 모르는 칸을 보존).

<!-- [자리] report (신고 — 최성원) -->

### 신고 (`src/routes/reports.ts`, 최성원)

`button_action.md` 8-2절 [신고하기], 명세 (2)-필수2 "댓글 신고". 글·댓글(나중에 1:1 대화까지) 신고를 한 표 `reports`(`migrations/0023_reports.sql`)에 모으고, 관리자(`role='admin'`)가 기각하거나 조치합니다. 타입은 `/api/reports.ts`.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `POST /api/reports` | `{ targetType: 'post', targetId, reason, detail? }` | 201 `{ id, status: 'pending' }`. 처리 전 같은 대상을 다시 신고하면 200으로 첫 신고를 다시 줌 |
| `GET /api/admin/reports?targetType=&status=&user=&cursor=` | — | 관리자: 신고 최신순 20개 `{ items }`, `nextCursor`. `user`는 그 사람의 글에 대한 신고 |
| `GET /api/admin/reports/:id` | — | 관리자: `{ report, target }`. `target`은 글(제목·작성자·공개 범위·휴지통 여부) 또는 `{ kind: 'missing' }` |
| `POST /api/admin/reports/:id/resolve` | `{ action: 'dismiss'\|'act', reason }` | 관리자: `null`. 기각 또는 조치(글 → 비공개, revision + 1). 이미 처리한 신고는 409 |

- 사유 `reason`: `spam` 스팸·광고, `abuse` 욕설·괴롭힘, `sexual` 음란·선정적 내용, `privacy` 개인정보 노출, `copyright` 저작권 침해, `illegal` 불법 정보, `other` 기타(설명 `detail` 2자 이상 필수). `detail`은 500자까지, 처리 사유는 2~500자.
- 쓰기는 `Idempotency-Key` 필수. 로그인 안 함 401, 관리자 API에 일반 사용자 403(`requireAdmin`).
- 신고할 글은 신고한 사람이 읽을 수 있는 발행 글이어야 합니다. 남의 비공개 글·휴지통 글·없는 글은 404 "신고할 글을 찾을 수 없어요."(8-1, 글이 있다는 것도 알리지 않음), 내 글은 400. 신고당한 사람에게는 알리지 않습니다.
- 처리 기록은 신고 행에 남습니다(`resolved_by` 관리자 id, `resolved_at`, `resolve_reason`). 대상이 지워져도 신고는 남습니다.
- **문장 의견 신고(`targetType: 'opinion'`, #622)도 받습니다.** `reports.target_type`의 CHECK에 없는 종류라 `target_type = 'comment'`에 `is_opinion = 1`(`migrations/0047_report_opinions.sql`)로 저장하고, API에서는 `opinion`으로 주고받습니다. 조건과 조치는 댓글과 같고, 상세 `target`은 `{ kind: "opinion", opinionId, postId, postTitle, authorId, quote, text, deleted }`입니다. 댓글 관리(`/api/manage/comments`)와 차단된 글목록(`/api/blog/blocked`)도 문장 의견을 함께 다룹니다(SQL은 `src/routes/manage-comments-sql.ts`).
- **댓글 신고(`targetType: 'comment'`)도 받습니다**(#168, 박세웅). 대상 확인·`user` 거르기·상세·조치(댓글 지우기)는 위 `[자리] comment` "댓글 신고"를 봅니다. 1:1 대화 신고(`dm_room`·`dm_message`)는 대화 기능이 들어올 때까지 400("대화 신고는 1:1 대화 기능이 서버에 합쳐진 뒤 받을 수 있어요.")입니다. 표와 타입은 이미 이 종류를 받습니다.


### 장소 검색·지도 설정 (`src/routes/places.ts`, `places-schema.ts`, 최성원)

글쓰기 "장소"에서 쓴다(`/api/places.ts`). 검색 코드는 `vscodereader/harugil`의 네이버·구글 장소 검색을 옮겼다.

| 메서드 | 주소 | 로그인 | 설명 |
| --- | --- | --- | --- |
| GET | `/api/places/search?q=&provider=naver\|google` | 필요 | 2~100자. 네이버 지역 검색(최대 5개) 또는 Google Places Text Search(최대 10개). 결과는 `{ places: PlaceItem[] }` |
| GET | `/api/places/config` | 없음 | 브라우저 키 `{ naverMapKeyId, googleMapsKey, odsayUriKey }`, 설정 안 됐으면 `null` |
| GET | `/api/places/route?from=위도,경도&to=위도,경도&mode=transit\|driving\|walking&provider=naver\|google` | 필요 | 길찾기 한 가지. 결과는 `RouteResult`(시간·거리·요금·경로선·단계). 실패해도 200에 `status: "unavailable"`과 이유 |
| POST | `/api/places/transit-call` | 필요 | 브라우저가 ODsay를 부르기 전에 하루 한도를 센다. `{ ok }`, 한도면 `{ ok: false, error }` |

- 키는 `wrangler secret put`(운영)이나 `/.dev.vars`(로컬)에 둔다. 운영 키는 **팀장만 넣는다.**
  - 검색(서버 전용): `NAVER_SEARCH_CLIENT_ID`·`NAVER_SEARCH_CLIENT_SECRET`(NAVER API HUB 지역 검색), `GOOGLE_PLACES_API_KEY`(Places API (New), API 제한 키)
  - 지도(브라우저로 보냄): `NAVER_MAP_CLIENT_ID`(Dynamic Map, 허용 URL에 사이트 주소 등록), `GOOGLE_MAPS_BROWSER_KEY`(Maps JavaScript API, HTTP 리퍼러 제한 키)
- 키가 없으면 검색은 503 "… 검색이 아직 설정되지 않았습니다."를 준다.
- 외부 응답은 8초 안에 받고, 429는 429로, 그 밖의 실패는 502로 답한다. 링크는 네이버·구글 지도 `https` 주소만 남긴다.
- 외부 호출은 `redirect: "manual"`로 한다. Workers는 `redirect: "error"`를 지원하지 않아 호출이 바로 실패한다(#307). 리다이렉트(3xx)는 실패로 처리한다.

#### 길찾기 (`place-route-schema.ts`, `place-api-store.ts`, 마이그레이션 `0030_place_api.sql`)

`vscodereader/harugil`의 경로 기능(`naverDriving`·`tmapWalking`·`googleRoute`·`googleSteps`·`transit-browser.ts`·`store.ts`)을 옮겼다.

| 지도 | 자동차 | 도보 | 대중교통 |
| --- | --- | --- | --- |
| 네이버 | 네이버 Directions 5 (`NAVER_MAP_CLIENT_ID`·`NAVER_MAP_CLIENT_SECRET`) | SK TMAP 보행자 (`TMAP_APP_KEY`) | ODsay, **브라우저에서** URI 키(`ODSAY_URI_KEY`)로. 서버 키는 고정 IP가 필요한데 Workers는 IP가 고정이 아니다 |
| 구글 | Google Routes API (`GOOGLE_ROUTES_API_KEY`) | 같음 | 같음 |

- 하루·월 호출 한도(`place_api_usage`)는 하루길과 같다: 네이버 자동차 300/일·5,000/월, TMAP 900/일, ODsay 30/일, Google 경로 100/일·2,000/월, 네이버 검색 1,000/일, Google 검색 161/일·4,991/월. 하루는 한국 시각 0시(Google 검색은 미국 태평양 시각)에 바뀐다. 다 쓰면 429.
- 같은 출발·도착(소수 5자리)·수단의 성공한 경로는 `place_route_cache`에 7일 저장해 다시 쓴다.

## 과제 명세로 백엔드가 할 일 (2026-12-10 상태)

[공동작업규칙 1절 "과제 명세"](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)의 필수 항목 중 백엔드 몫입니다. 필수는 반드시 만들고, 자세한 API·표는 `front/button_action.md`의 해당 절에 있습니다. 상태는 2026-12-10 `main` 기준입니다.

| 할 일 | 명세 | 담당 | 상태 | `button_action.md` |
| --- | --- | --- | --- | --- |
| 이메일·비밀번호 회원가입·로그인(**bcrypt** 해시), **JWT** 발급·확인(HttpOnly 쿠키), 로그아웃 | (2)-필수1 | 박세웅 | 완료 | 0, 9 |
| Google 로그인(같은 JWT 발급) | (2)-필수1 추가 방식 | 최성원(2026-12-09부터) | 완료(#242) | 0, 9 |
| 프로필 수정 `PATCH /api/blog`·`PATCH /api/me` | (2)-필수1 | 박세웅 | 완료 | 8-6, 8-13 |
| 사용자 역할 `user`·`admin`, 작성자·관리자 권한 구분(역할은 요청마다 `users` 표에서 읽음) | (2)-필수2 | 박세웅 | 완료 | 0 |
| 댓글·답글(`parentId`) 작성·삭제(작성자·글 주인·관리자), 댓글 신고 | (2)-필수2 | 박세웅 | 완료 | 8-3 |
| 글 CRUD, 목록 페이지 나누기·**정렬 `sort`** | (1)-필수1 | 정민성 | 완료 | 8-5, 8-13 |
| **TipTap JSON** 본문 저장·검증·렌더링용 응답, 카테고리·태그 연결 | (1)-필수2 | 정민성 | 완료 | 0-1, 1-3 |
| **슬러그** 글 주소, 메타 태그(title·description·Open Graph), `sitemap.xml` (아래 "검색·공유", 0032) | (3)-필수2 | 최성원(`posts.slug`는 0002 칸 그대로, 트리거만 더함) | 완료(#339, 화면 #354) | 0-2, 1-3, 8-0 |
| 스키마·인덱스 최적화, 캐싱, **개선 전후 응답 시간 비교**(PR 검증 절에 표) | (3)-필수1 | 최성원 | 완료 — 글 목록 인덱스(0024)·공개 글 인덱스(0031)·첫 화면 60초 캐싱, 전후 비교는 #334 | 0-2 |

- 선택 항목: 예약 발행(이슈 #318)·공지·페이지·서식(이슈 #317)은 정민성이 진행 중이고, 수정 이력은 남음. 관리자 신고 처리 API(`/api/admin/reports`)와 사용자 목록·역할 변경 API(`/api/admin/users`, #258·#331)는 완료. Lighthouse 보고는 (3)과 함께 뒤로 미룸.

## 바인딩

코드에서는 `import { env } from "cloudflare:workers"`로 꺼내 씁니다.

| 이름 | 종류 |
| --- | --- |
| `env.DB` | D1(`blog-cms-db`) |
| `env.MEDIA` | R2(`blog-cms-media`) |
| `env.ASSETS` | 화면 파일(`front/dist`) |
| `env.API_RATE_LIMITER` | 요청 수 제한(1분 600번) |
| `env.ALLOWED_ORIGINS` | 같은 출처 확인에서 추가로 허용할 주소 |

비밀 값은 저장소 맨 위 `/.dev.vars`(커밋 금지)에 둡니다. `/wrangler.jsonc`와 같은 위치여야 wrangler가 읽습니다. 키 이름만 `/.dev.vars.example`에 값 없이 적습니다.

<!-- [자리] dm (1:1 대화 — 최성원) -->

### 1:1 대화 (`src/routes/dm.ts`, `src/realtime/`, 최성원)

설계: `docs/dm-chat-design.md`. 표는 `migrations/0025_dm.sql`(`dm_rooms`·`dm_messages`·`user_blocks`·`dm_admin_log`), 타입은 `/api/dm.ts`입니다.

| API | 본문 | 응답 `data` |
| --- | --- | --- |
| `GET /api/dm/rooms?cursor=` | — | `{ items }` 내 대화 목록(숨긴 방·메시지 없는 방 제외) 20개, `nextCursor` |
| `GET /api/dm/unread` | — | `{ total }` 배지 숫자 |
| `POST /api/dm/rooms` | `{ targetUserId }` | `{ id }` 두 사람 방은 하나(id = `작은 id:큰 id`). 나 자신 400, 없는 회원 404 |
| `GET /api/dm/rooms/:id/messages?before=&limit=` | — | `{ room, items, otherLastReadAt }` 오래된 순, `nextCursor`는 더 오래된 쪽. 남의 방 403 |
| `POST /api/dm/rooms/:id/messages` | `{ items: [{kind:'post',postId}?, {kind:'text',body}] }` | 201 `{ items }` 카드 → 메시지 순서. 차단 403, 카드는 받는 사람의 공개 발행 글만(아니면 404), 1분 10개 넘으면 429 |
| `POST /api/dm/rooms/:id/read` | `{ upTo }` | `null` 읽음 기준선은 앞으로만 |
| `POST /api/dm/rooms/:id/hide` | — | `null` 내 목록에서만 숨김, 새 메시지가 오면 다시 보임 |
| `GET /api/dm/users?q=` | — | `{ items }` 닉네임·아이디 앞부분, 10명(나·나를 차단한 사람 제외) |
| `PUT`·`DELETE /api/users/:id/block` | — | `null` 회원 차단·해제 |
| `GET /api/admin/dm/rooms?tab=all\|flagged&q=&cursor=` | — | 운영자: 모든 방, 신고됨·차단됨·삭제됨 |
| `GET /api/admin/dm/rooms/:id/messages?before=` | — | 운영자 열람(읽음 안 바뀜, `dm_admin_log`에 view) |
| `POST /api/admin/dm/rooms/:id/block` | `{ blocked, reason }` | 운영자 차단·해제(사유 2자 이상) |
| `DELETE /api/admin/dm/rooms/:id` | `{ reason }` | 운영자 완전 삭제(신고 기록은 남음) |

- 쓰기는 `Idempotency-Key` 필수. 운영자 API는 `requireAdmin`(사용자 표의 role).
- **실시간:** `GET /api/dm/socket`(WebSocket)은 사진 올리기처럼 Express보다 먼저 `src/index.ts`에서 받습니다(`src/realtime/socket.ts`: 같은 출처 → 로그인 쿠키 확인). 회원 한 명당 Durable Object `UserHub` 하나(`src/realtime/user-hub.ts`, WebSocket Hibernation, `{"type":"ping"}`은 깨우지 않고 `pong`). 저장이 끝난 뒤 `src/realtime/notify.ts`가 `waitUntil`로 두 사람의 UserHub에 이벤트를 넘깁니다. 이벤트 모양은 `/api/dm.ts`의 `DmSocketEvent`.
- `/wrangler.jsonc`에 `durable_objects`(`USER_HUB`)와 `migrations`(`v1-user-hub`)를 추가했습니다. UserHub는 SQLite 저장 Durable Object라 무료 플랜에서도 됩니다.
- 프로필 사진(`avatarUrl`)은 #108(블로그 프로필 수정)이 사진 위치를 정할 때까지 `null`입니다.

### 핫토픽 · 이달의 블로그 (`src/routes/home.ts`, `home-schema.ts`, 최성원)

타입은 `/api/home.ts`. 새 표는 없고, 운영자 고르기(`home_picks`) 대신 공개 글 수로 집계합니다. 로그인 없이 읽습니다.

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/home/hot-topics` | 최근 30일 공개 글이 많은 글 주제 5개까지(많은 순), 주제마다 글 4개(사진 있는 글 먼저, 그다음 최신). 운영자가 숨긴 주제(`hidden_topics` 0040)는 빠진다 |
| `GET /api/home/picks` | 운영자가 고른 오늘의 블로그·핫토픽 묶음·FOCUS 묶음(#434): `{ featured: [글], hot: [{ title, lead, posts }], focus: [...] }`. 글 모양은 핫토픽 카드와 같고, 공개가 아니게 된 글은 빠진다 |
| `GET /api/home/layout` | 블로그 홈 영역 순서·보이기와 주제 목록(#433·#434): `{ sections: [{ key, visible }], topics: [{ name, group, hidden }] }`. 정해 둔 것이 없으면 hot·popular·neighbor·focus 순서로 모두 보임 |
| `GET /api/support/threads` · `POST /api/support/threads` · `GET /api/support/threads/:id` · `POST /api/support/threads/:id/messages` | 문의하기(#435, 로그인, 내 문의만, 남의 것은 404): 목록, 새 문의 `{ subject, body }`(201), 대화(회원 읽음 표시), 답장 `{ body }`(닫힌 문의면 409) |
| `GET /api/issues?page=` · `GET /api/issues/:id` | blog's issue 목록(고정 글 먼저, 10개씩, #434)·글과 댓글(#433, `site_issues`·`site_issue_comments` 0040). 로그인 없이 읽힌다. `POST /api/issues/:id/comments`(로그인, 허용된 글만, 아니면 403) · `DELETE /api/issues/:id/comments/:commentId`(쓴 사람이나 운영자) |
| `GET /api/home/monthly-blogs?month=YYYY-MM` | 그 달(한국 시각, 없으면 이번 달)에 운영자가 고른 블로그(`monthly_blog_picks` 0039, 고른 순서), 고른 것이 없으면 공개 글을 많이 쓴 블로그 8개까지. 블로그 이름·소개·공개 글 수·그 달 글 수·사진 있는 최신 공개 글 3장. 모양이 다르면 400 |

- **캐싱(명세 (3)-필수1):** 두 목록은 누가 보든 같아서 60초 동안 Worker 메모리에 두고 다시 쓴다(`HOME_CACHE_SECONDS`, `src/http/memo.ts`, 같은 요청이 몰리면 D1을 한 번만 읽음). 새 글은 첫 화면 목록에 최대 60초 늦게 나온다. **비공개·삭제·신고 잠금은 바로 빠진다:** 답하기 전에 캐시의 글을 id로 다시 확인한다(기본 키 한 번). 그래서 브라우저 캐시(`Cache-Control`)는 쓰지 않는다. Cache API(`caches.default`)는 `*.workers.dev`에서 동작하지 않아 쓰지 않는다.
- **인덱스(`0031_posts_public_published_index.sql`):** 공개 글만 담은 부분 인덱스 `posts_public_published (published_at, id)`로 새 글(`GET /api/feed`)·핫토픽·이달의 블로그가 표 전체 대신 필요한 범위만 읽는다. 쿼리 WHERE에 `status = 'PUBLISHED' AND visibility = 'public' AND deleted_at IS NULL`이 글자 그대로 있어야 쓰인다. 한 블로그의 공개 글을 세는 쿼리는 `+p.visibility`로 0024 블로그 인덱스를 쓰게 한다. 같은 파일의 `posts_scheduled_publish`는 예약 발행(#318) 5분 작업용.
- 로컬 글 3만 개 기준 중앙값: 새 글 34 → 12ms, 핫토픽 58 → 11ms(캐시 + 다시 확인), 이달의 블로그 51 → 19ms(인덱스) → 10ms(캐시 + 다시 확인). 측정 방법은 #333 PR 검증 절.

### 검색·공유: 슬러그 · 메타 태그 · sitemap · SSR (`src/routes/seo.ts`, `seo-schema.ts`, 최성원)

명세 (3)-필수2, SSR은 (3)-선택2(#464). 타입은 `/api/seo.ts`, 슬러그는 `0032_posts_slug.sql`(표 모양은 그대로, `posts.slug`·`posts_slug`는 0002).

- **슬러그:** 처음 발행할 때 트리거가 정한다. 제목(소문자, 띄어쓰기·`_`는 `-`, 줄바꿈·탭도 `-`, 주소에 못 쓰는 기호는 뺌, 50자까지) + `-` + 글 id 앞 8자. 예) `첫-여행-후기-3f9a2c1b`. id가 붙어서 제목이 같아도 겹치지 않는다. 발행 API와 예약 발행 5분 작업(#318) 두 길 모두 트리거로 붙고, 이미 발행한 글은 0032가 채운다. **제목을 고쳐도 바꾸지 않는다**(퍼진 주소가 깨지지 않게). 그래서 제목에서 지운 말도 주소에는 남는다.
- 글 주소는 `/blog/p/<id>`와 `/blog/p/<슬러그>` 둘 다 열린다.
- **응답의 `slug`(#464):** 글 하나(`GET /api/posts/:id`), 블로그 글 목록, 글·공지·페이지 관리 목록, 피드, 검색 결과 줄에 `slug`가 있다(발행 전이면 `null`). 화면은 이것으로 링크와 [공유] 주소를 슬러그 주소로 만든다.
- **SSR(#464):** 글 페이지와 첫 화면(`/`, `/blog`)의 `index.html`에서 `<div id="root">` 바로 뒤에 `<div id="ssr">`를 넣는다. 글 페이지는 제목·작성자·날짜·본문·태그, 첫 화면은 사이트 이름·소개·새 글 30개(누구나 보는 글 중 '검색 허용', 슬러그 링크와 첫 줄, 60초 memo). 본문은 TipTap JSON을 HTML로 바꾼다(`docToHtml`: 글자·속성은 모두 이스케이프, 링크는 http(s)만 `rel="nofollow noopener"`, 사진은 `/api/media/<id>`에 width·height·`loading="lazy"`, 모르는 블록은 글자만). `<head>`의 한 줄 스크립트가 `<html>`에 `ssr-js`를 붙여 JavaScript가 도는 화면에서는 `#ssr`를 숨긴다(화면 흔들림 없음). 검색엔진·메신저 미리보기처럼 JavaScript를 돌리지 않는 쪽만 이 HTML을 읽는다. 기술 스택 추가 없음(Worker의 HTMLRewriter).

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/post-slug/:key` | id 또는 슬러그 → `{ id, slug }`. 슬러그로 물으면 발행한 글이면 id를 준다(글 읽기 권한은 그대로 `GET /api/posts/:id`). id로 물으면 슬러그(제목이 들어 있음)는 공개 글이거나 내 글일 때만, 아니면 `null`. 없거나 지운 글 404 |
| `GET /blog/p/:key` (화면 주소) | Worker가 먼저 받아(`/wrangler.jsonc` `run_worker_first`) 화면 `index.html`에 그 글의 `<title>`·`description`·`canonical`(슬러그 주소)·Open Graph(`og:title`·`og:description`·`og:url`·`og:image`=대표 사진)·`twitter:card`를 넣는다. **누구나 보는 글만**(공개·보호 아님·잠기지 않음). 아니면 `index.html` 그대로. '검색 허용'을 끈 글은 미리보기 태그는 넣되 `<meta name="robots" content="noindex" />`를 더한다 |
| `GET /sitemap.xml` | 첫 화면 + 누구나 보는 글 중 '검색 허용'인 글 최신 5000개(슬러그 주소, `lastmod`=고친 때). 1시간 캐시 |
| `GET /robots.txt` | `/api/`·`/blog/me`만 막고 sitemap 주소 |

### 방명록 (`src/routes/guestbook.ts`, `guestbook-schema.ts`, 최성원)

타입은 `/api/guestbook.ts`, 표는 `0029_guestbook.sql`.

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/blogs/:userId/guestbook?cursor=` | 누구나. 지우지 않은 방명록 최신순 20개(`nextCursor`). 줄마다 `canDelete`(쓴 사람·블로그 주인). 없는 블로그 404 |
| `POST /api/blogs/:userId/guestbook` | 로그인·`Idempotency-Key`, `{ text }`(앞뒤 공백 자르고 1~1000자) → 쓴 줄. 블로그 주인의 `comments.guestbookAudience`(public 누구나 · neighbor 쓰는 사람이 주인을 이웃 추가 · mutual 서로 · none 아무도, 처음 public)를 통과해야 함(아니면 403 "블로그 주인이 방명록 쓰기를 허용한 사람만 쓸 수 있어요."). 주인은 언제나 쓸 수 있다. 스팸 필터(댓글과 같은 목록·`spamToTrash`)에 걸리면 바로 주인의 방명록 휴지통으로 가고, 쓴 사람은 같은 응답을 받는다. |
| `DELETE /api/blogs/:userId/guestbook/:id` | 쓴 사람이나 블로그 주인(아니면 403) → 주인의 방명록 휴지통으로 |
| `GET /api/manage/guestbook?trash=1&q=&cursor=` | 내 블로그의 방명록 관리·휴지통, `q`는 본문 찾기(대소문자 무시) |
| `POST /api/manage/guestbook/trash` · `/restore`, `DELETE /api/manage/guestbook` | `{ ids }`(1~100) → `{ changed }`. 영구 삭제는 휴지통에 있는 것만. 내 블로그 것이 아니거나 그 상태가 아닌 id는 건너뜀 |

- 댓글·방명록 설정의 "방명록 허용 · 작성 권한"은 아직 서버 설정에 없어서(`[자리] comment`) 지금은 로그인한 사람 누구나 쓸 수 있습니다.

### 블로그 초기화 (`src/routes/blog-reset.ts`, `blog-reset-schema.ts`, 최성원)

타입은 `/api/blog-reset.ts`. 새 표는 없습니다.

| 요청 | 하는 일 |
| --- | --- |
| `POST /api/blog/reset` | 로그인·`Idempotency-Key`, 본문 `{ confirm: "블로그 초기화" }`(다르면 400) → `{ posts, media, comments, categories }`(지운 수) |

- 지우는 것: 내 글(임시저장·휴지통 포함)과 그 태그·사진 연결·댓글·알림, 내가 올린 사진·동영상·파일(D1 줄과 R2 파일), 카테고리, 블로그 설정(처음 값으로), 스팸 필터(`comment_spam_filters`, #329 ②). `post_likes`·`bookmarks`·`post_reads`·`comment_likes`는 표가 있을 때만 내 글 것을 지웁니다(아직 다른 PR에 있는 표라서).
- 남는 것: 계정·별명·블로그 이름·소개·전화번호·영역 보이기·기본 보기(#390), 내가 남의 글에 쓴 댓글·공감·북마크, 신고 기록.
- D1은 한 묶음(batch)이라 전부 지워지거나 하나도 안 지워집니다. R2 파일은 그 뒤에 1000개씩 지우고, 실패하면 기록만 남깁니다(가리키는 줄은 이미 없음).
- 블로그 프로필의 사진 네 칸(`image`·`cover`·`icon`·`favicon`)은 `NULL`로 비웁니다(가리키던 사진이 지워지므로, #376).

### 통계 (`src/routes/stats.ts`, `stats-schema.ts`, 최성원)

타입은 `/api/stats.ts`, 표는 `migrations/0028_post_reads.sql`(`post_reads`, 남의 글을 읽을 때마다 한 줄). 날짜는 모두 한국 날짜(UTC+9). 모두 로그인 필요, 숫자는 내 블로그 것만.

| 요청 | 하는 일 |
| --- | --- |
| `POST /api/posts/:id/read` | 글 보기 때 읽음 기록. `Idempotency-Key`, 본문 `{ referrer? }` → `{ counted }`. 내 글·30분 안에 같은 사람이 같은 글은 안 셈(동시에 여러 번 와도 한 줄). 못 읽는 글 404 |
| `GET /api/stats/summary` | 블로그관리 홈: 오늘·어제·누적 조회수/방문자, 구독자, 30일, 최근 7일 인기글 9개·유입 채널 %·키워드 10개, 최근 글 4개. `inflow`(방문 통계의 표, 최근 7일): 검색·SNS 이름별 수(0도 나옴), 기타 = 직접 유입 · 기타 유입, 디바이스 = PC · 모바일 %(기록된 읽기만, 합 100) |
| `GET /api/stats?metric=views\|visitors&period=day\|week\|month&to=&count=` | 기간마다 `{ label, total, follower, mutual, other }`(피이웃·서로이웃·기타). count 1~60(기본 21), 주는 월요일부터, 오늘 이후 400 |
| `GET /api/stats/referrers?days=&sort=latest\|count` | 유입 경로 `{ url, count, lastAt }` 50개까지, days 1~30(기본 3) |

- 방문자는 한 사람이 하루 한 번. 누적 방문자는 (사람, 날)의 수.
- `referrer`는 이 사이트가 아닌 http(s) 주소만 남깁니다(아이디·비밀번호 부분은 지움, 500자까지). 검색 사이트(구글·네이버·다음·빙 등)면 "검색", SNS면 "SNS", 나머지·없음은 "기타". 키워드는 검색 사이트 주소의 `q`·`query` 등.
- `0026`·`0027`은 글 공감·북마크 PR이 쓰고 있어서 `0028`입니다.
- 디바이스(`0033_post_reads_device.sql`, 2026-12-11): 읽을 때 User-Agent에 Mobi·Android·iPhone·iPad·iPod가 있으면 `mobile`, 아니면 `pc`, 없으면 NULL. `post_reads`(0028) 뒤 번호라 빈 DB에서도 순서대로 만들어집니다.

### 팀블로그 (`src/routes/blog-members.ts`, `blog-members-schema.ts`, 최성원)

타입은 `/api/blog-members.ts`, 표는 `migrations/0034_blog_members.sql`(`blog_members`, 블로그 주인이 초대한 사람 한 줄씩, 주인은 줄 없음). 모두 로그인 필요.

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/blog/members` | 내 블로그 팀: 소유자 → 활동 중 → 초대 중(각각 오래된 순). 줄마다 `{ userId, nickname, loginId, role: owner·manager·editor, status: invited·active, posts, invitedAt, joinedAt }` |
| `POST /api/blog/members/invite` | `Idempotency-Key`, `{ loginId, role? }`(아이디는 소문자로, 권한 기본 editor) → 201 초대 줄. 없는 아이디 404, 나 자신 400, 이미 초대·팀원 409, 초대 중 포함 20명 넘으면 409 |
| `PATCH /api/blog/members/:userId` | `{ role: manager·editor }` → 바뀐 줄. 내 팀에 없으면 404 |
| `DELETE /api/blog/members/:userId` | 팀원 내보내기·초대 취소 → `{ removed: true }` |
| `GET /api/me/teams` | 나를 초대했거나 내가 들어간 팀(초대 먼저) `{ blogId, title, ownerNickname, role, status, invitedAt, joinedAt }` |
| `POST /api/me/teams/:blogId/accept` | 초대 수락 → active. 초대가 없으면 404 |
| `DELETE /api/me/teams/:blogId` | 초대 거절·팀 나가기 → `{ removed: true }` |

- 권한은 팀 목록의 표시입니다. 팀원이 주인 블로그에 글을 쓰는 기능은 없습니다(2026-12-11 범위).

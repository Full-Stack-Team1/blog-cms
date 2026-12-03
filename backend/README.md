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
| `pnpm db:migrate:local` | 로컬 D1에 마이그레이션 적용 |

## 폴더

| 위치 | 내용 |
| --- | --- |
| `src/index.ts` | 시작 파일. Express 앱을 `cloudflare:node`의 `httpServerHandler`로 Workers에 연결 |
| `src/app.ts` | Express 앱. 영역별 라우터를 여기에 연결(`app.use("/api/posts", postsRouter)`) |
| `src/http/` | 공통 응답·오류·검증·요청 입구(같은 출처, 요청 수 제한) |
| `src/routes/` | 영역별 라우터 |
| `migrations/` | D1 마이그레이션 SQL. `pnpm exec wrangler d1 migrations create blog-cms-db <설명> --config ../wrangler.jsonc`로 만든다 |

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

- 오류 `error` 문구는 프론트가 그대로 화면에 띄우므로 한국어 문장으로 씁니다. `code` 목록은 `src/http/errors.ts`의 `ErrorCode`에 있습니다.
- `async` 핸들러에서 던진 오류도 Express 5가 공통 오류 처리(`src/http/error-handler.ts`)로 넘깁니다. 잘못된 JSON은 400, 1MB 넘는 본문은 413, 그 밖의 오류는 500으로 바뀝니다.
- `GET /api/health`만 연결 확인용이라 `{ ok, db, r2 }` 모양 그대로 둡니다.

### 요청 입구 (모든 `/api`에 자동 적용)

순서: 같은 출처 확인(403) → 로그인(401, **JWT** 확인. `feat/backend-auth-*`에서 `src/app.ts`의 표시된 자리에 추가) → 요청 수 제한(429) → 각 API

- **로그인 방식(과제 명세 필수, 2026-12-03):** 이메일·비밀번호 회원가입·로그인(비밀번호는 bcrypt 해시로만 저장)과 Google 로그인 모두 성공하면 서버가 **JWT**를 발급해 HttpOnly 쿠키로 보냅니다. 세션 쿠키·`sessions` 표는 쓰지 않습니다. 자세한 내용은 `front/button_action.md` 0절·9절.
- **로그인 사용자 id:** 로그인 미들웨어가 JWT를 확인해 `res.locals.userId`에 넣고, 모든 API는 이 값만 씁니다(요청 본문·주소의 id로 본인을 판단하지 않음, 2026-11-25 결정). auth가 병합되기 전에는 임시 id를 넣어 개발합니다.

- **같은 출처:** `Origin` 헤더가 서버 주소와 다르면 403 `CROSS_ORIGIN`. 프론트 개발 서버처럼 다른 주소를 허용하려면 맨 위 `/.dev.vars`에 `ALLOWED_ORIGINS=http://localhost:5173`처럼 적습니다.
- **요청 수:** 접속자(로그인 뒤에는 사용자)마다 1분에 120번. 넘으면 429 "요청이 많습니다. 1분 후 다시 시도해 주세요." 한도는 `/wrangler.jsonc`의 `ratelimits`.

## 과제 명세로 백엔드가 할 일 (2026-12-03)

[공동작업규칙 1절 "과제 명세"](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)의 필수 항목 중 백엔드 몫입니다. 필수는 반드시 만들고, 자세한 API·표는 `front/button_action.md`의 해당 절에 있습니다(이름은 제안, 담당자가 확정).

| 할 일 | 명세 | 담당 | `button_action.md` |
| --- | --- | --- | --- |
| 이메일·비밀번호 회원가입·로그인(**bcrypt** 해시), Google 로그인, **JWT** 발급·확인(HttpOnly 쿠키), 로그아웃. bcrypt 반복 횟수는 Workers CPU 제한 안에서 직접 재서 정함 | (2)-필수1 | 박세웅 | 0, 9 |
| 프로필 수정 `PATCH /api/blog`·`PATCH /api/me` | (2)-필수1 | 박세웅 | 8-6, 8-13 |
| 사용자 역할 `user`·`admin`, 작성자·관리자 권한 구분 | (2)-필수2 | 박세웅 | 0 |
| 댓글·답글(`parentId`) 작성·삭제(작성자·글 주인·관리자), 댓글 신고 | (2)-필수2 | 박세웅 | 8-3 |
| 글 CRUD, 목록 페이지 나누기·**정렬 `sort`** | (1)-필수1 | 정민성 | 8-5, 8-13 |
| **TipTap JSON** 본문 저장·검증·렌더링용 응답, 카테고리·태그 연결 | (1)-필수2 | 정민성 | 0-1, 1-3 |
| **슬러그** 글 주소, 메타 태그(title·description·Open Graph), `sitemap.xml` | (3)-필수2 | 최성원(`posts.slug`는 정민성과 협의) | 0-2, 1-3, 8-0 |
| 스키마·인덱스 최적화, 캐싱, **개선 전후 응답 시간 비교**(PR 검증 절에 표) | (3)-필수1 | 최성원 | 0-2 |

- 선택 항목(예약 발행·수정 이력, 관리자 페이지 API, Lighthouse 보고)은 필수를 끝낸 뒤 합니다.

## 바인딩

코드에서는 `import { env } from "cloudflare:workers"`로 꺼내 씁니다.

| 이름 | 종류 |
| --- | --- |
| `env.DB` | D1(`blog-cms-db`) |
| `env.MEDIA` | R2(`blog-cms-media`) |
| `env.ASSETS` | 화면 파일(`front/dist`) |
| `env.API_RATE_LIMITER` | 요청 수 제한(1분 120번) |
| `env.ALLOWED_ORIGINS` | 같은 출처 확인에서 추가로 허용할 주소 |

비밀 값은 저장소 맨 위 `/.dev.vars`(커밋 금지)에 둡니다. `/wrangler.jsonc`와 같은 위치여야 wrangler가 읽습니다. 키 이름만 `/.dev.vars.example`에 값 없이 적습니다.

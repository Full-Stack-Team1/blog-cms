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
| `src/routes/` | 영역별 라우터 |
| `migrations/` | D1 마이그레이션 SQL. `pnpm exec wrangler d1 migrations create blog-cms-db <설명> --config ../wrangler.jsonc`로 만든다 |

## 바인딩

코드에서는 `import { env } from "cloudflare:workers"`로 꺼내 씁니다.

| 이름 | 종류 |
| --- | --- |
| `env.DB` | D1(`blog-cms-db`) |
| `env.MEDIA` | R2(`blog-cms-media`) |
| `env.ASSETS` | 화면 파일(`front/dist`) |

비밀 값은 저장소 맨 위 `/.dev.vars`(커밋 금지)에 둡니다. `/wrangler.jsonc`와 같은 위치여야 wrangler가 읽습니다. 키 이름만 `/.dev.vars.example`에 값 없이 적습니다.

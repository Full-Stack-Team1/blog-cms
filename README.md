# blog-cms

Full Stack Team1의 **블로그 및 콘텐츠 관리 시스템**입니다.

- 작업 전에 공동작업규칙을 먼저 읽어 주세요: [Full-Stack-Team1/.github의 AGENTS.md](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)
- 기술 스택·브랜치·이슈·PR·리뷰 규칙은 모두 그 파일 한 곳에서 관리합니다.
- **과제 명세(필수·선택)는 그 파일 1절에 있고, 필수 항목은 모든 규칙보다 우선합니다.** 명세 항목별 진행 상태는 [front/README.md](front/README.md)와 [backend/README.md](backend/README.md)의 "과제 명세" 표에 있습니다.

| 폴더 | 내용 | 안내 |
| --- | --- | --- |
| `front/` | 화면(React + TypeScript + Vite). 배포본은 서버 API로 동작 | [front/README.md](front/README.md) — 실행 방법·주소·폴더 구조 |
| `backend/` | API(Express on Cloudflare Workers) + Cloudflare D1·R2 | [backend/README.md](backend/README.md) — 실행 방법·API·바인딩 |
| `api/` | 프론트·백엔드 공용 요청·응답 타입(타입만) | [backend/README.md](backend/README.md) "프론트·백엔드 공용 타입" |
| `docs/` | 설계서 | [docs/dm-chat-design.md](docs/dm-chat-design.md) — 1:1 대화 |

버튼마다 지금 동작과 서버와 연결할 때 할 일은 [front/button_action.md](front/button_action.md)에 있습니다.

## 배포

- 화면(`front/dist`)과 API를 Cloudflare Workers 하나(`blog-cms`)로 함께 배포합니다. 설정은 맨 위 [`/wrangler.jsonc`](wrangler.jsonc) 하나입니다.
- 운영 주소는 Cloudflare 기본 주소(`blog-cms.<계정>.workers.dev`)이고, 따로 정한 도메인은 아직 없습니다. 주소는 팀 채널에서 확인합니다.
- **자동 배포(2026-12-12~):** `main`에 머지되면 Cloudflare Workers Builds(Git 연결, Worker `blog-cms` → Settings → Builds)가 빌드하고 배포합니다. 빌드 명령 `cd front && npx -y pnpm@11.3.0 install --frozen-lockfile && npx -y pnpm@11.3.0 build && cd ../backend && npx -y pnpm@11.3.0 install --frozen-lockfile`, 배포 명령 `cd backend && npx wrangler deploy --config ../wrangler.jsonc`, 빌드 변수 `NODE_VERSION=22`. Cloudflare 빌드 환경에는 쓰는 Node 버전에 pnpm이 없을 수 있어 `npx`로 `packageManager`와 같은 pnpm을 받습니다. 결과는 Worker의 Deployments → Build history에서 봅니다.
- 손으로 배포할 때: `front`에서 `pnpm build` → `backend`에서 `pnpm exec wrangler deploy --config ../wrangler.jsonc`. 배포는 Cloudflare 배포 권한이 있는 사람이 팀장 승인 없이 할 수 있고, 운영 D1 마이그레이션(`--remote`)은 자동 배포에 들어 있지 않아 팀장 승인 후 팀장이 손으로 합니다(공동작업규칙 4·6절). 마이그레이션이 필요한 변경은 마이그레이션을 먼저 적용한 뒤 `main`에 머지합니다.
- 비밀 값 이름은 [`/.dev.vars.example`](.dev.vars.example)에 있습니다. 운영 값은 `wrangler secret put <이름> --name blog-cms`로 넣고, 값은 채팅·문서·커밋에 남기지 않습니다.

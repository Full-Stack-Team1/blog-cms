# blog-cms 프론트엔드

Full Stack Team1의 **블로그 및 콘텐츠 관리 시스템 프론트엔드** 안내입니다. 작업 전에 팀 공동작업규칙 [AGENTS.md](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)를 먼저 읽어 주세요.

| 폴더 | 내용 | 기술 |
| --- | --- | --- |
| `front/` | 화면(블로그·글쓰기 편집기(TipTap)·블로그 관리·설정·북마크·1:1 대화·방명록). 배포본은 **서버 API**(`/api/…`)로 동작합니다 | React 19 + Vite + react-router, TipTap, Tailwind CSS v4 + shadcn/ui(차차 전환) |

## front 실행

Node.js 22.14 이상, pnpm 11이 필요합니다. 아래 명령은 저장소 루트에서 시작합니다. 이미 `front` 폴더에 있다면 `cd front`는 생략합니다.

```powershell
cd front
pnpm install
pnpm dev        # http://localhost:5173 (첫 화면 /blog)
pnpm check      # 타입 검사
pnpm test       # 화면 테스트 (하드코딩 검사 포함)
pnpm build      # 배포용 빌드 (front/dist)
pnpm e2e        # 브라우저 자동 테스트 (아래 "브라우저 자동 테스트")
```

### 화면만 볼 때와 서버까지 볼 때

| 방법 | 주소 | 로그인·데이터 |
| --- | --- | --- |
| `front`에서 `pnpm dev` | http://localhost:5173 | **화면 전용 로그인**(`src/utils/local-auth.ts`): 회원가입·로그인이 늘 성공하고 계정은 브라우저에만 남습니다. 서버가 없어도 되는 화면 작업용이며, 서버가 필요한 부분은 `src/dummy/` 예시 데이터를 씁니다. 배포 빌드에서는 쓰이지 않습니다 |
| `front`에서 `pnpm build` → `backend`에서 `pnpm dev` | http://localhost:8787/blog | 실제 서버 API와 로컬 D1·R2(내 컴퓨터). 이메일 회원가입·로그인, 글 저장·발행 등 서버 동작을 확인할 때 씁니다. 장소·지도·길찾기는 `/.dev.vars`에 키가 있어야 합니다(`/.dev.vars.example`) |

- `pnpm dev`에서 `VITE_AUTH_MODE=api`로 실행하면 화면 전용 로그인을 끄지만, Vite에는 `/api` 중계 설정이 없어 서버 응답을 받으려면 위 두 번째 방법을 씁니다.

### 브라우저 자동 테스트 (E2E, #612)

`pnpm e2e` 하나로 빌드하고, 로컬 서버를 띄우고, 실제 Chrome으로 유저 시나리오를 차례로 해 봅니다. 1분 남짓 걸립니다.

- **필요한 것:** `front`와 `backend`에서 각각 `pnpm install`, 설치된 Chrome. 8799 포트가 비어 있어야 합니다.
- **하는 일:** 회원가입 → 로그인(틀린 비밀번호 포함) → 글쓰기와 발행 → 댓글과 답글 → 휴지통과 복구 → 남의 글 권한 → 신고와 관리자 숨김 → 휴대폰 크기에서 댓글.
- **데이터:** 돌릴 때마다 `front/e2e/.data`에 로컬 D1을 새로 만들고 마이그레이션을 모두 적용합니다. 개발용 `.wrangler` 데이터와 `/.dev.vars`의 키, 운영 사이트는 쓰지 않습니다.
- **실패하면:** 그때 화면과 기록이 `front/e2e/.results`에 남습니다. 기록은 `pnpm exec playwright show-trace <trace.zip>`으로 봅니다.
- 시나리오는 `e2e/stories.e2e.ts`, 화면에서 하는 동작은 `e2e/pages.ts`에 있습니다. 앞 시나리오의 글을 뒤에서 이어 쓰므로 하나가 실패하면 나머지는 돌지 않습니다.

## 주소

| 주소 | 화면 |
| --- | --- |
| `/blog` | 블로그 첫 화면 (넓은 화면: 블로그 홈 · 휴대폰: 홈 피드) |
| `/blog/explore` · `/blog/notice` · `/blog/monthly` · `/blog/bookmarks` · `/blog/messages` | 주제별 보기(검색) · 알림 · 이달의 블로그 · 북마크 · 1:1 대화 |
| `/blog/me` · `/blog/u/:id` · `/blog/p/:slug` | 내 블로그 · 남의 블로그 · 글 보기(슬러그 주소, `/blog/p/:id`도 열리고 읽은 뒤 주소창이 슬러그로 바뀜) |
| `/blog/me/guestbook` · `/blog/u/:id/guestbook` | 방명록 |
| `/blog/me/stats` · `/blog/me/stats/detail` · `/blog/me/neighbors` · `/blog/me/comments` · `/blog/me/edit` | 통계 · 통계 자세히 · 이웃 · 내 글에 달린 댓글 · 블로그 홈 편집 |
| `/blog/manage/...` | 블로그 관리 (티스토리 관리 화면 기준) |
| `/blog/me/settings/...` | 설정 (네이버 블로그 관리 기준) |
| `/blog/write` | 글쓰기 편집기 (네이버 블로그 작성기 기준, 로그인 필요). `?id=`는 글 고치기 |
| `/login` · `/login?mode=signup` | 로그인 · 회원가입(같은 카드에서 바뀜, Google 로그인 버튼 포함) |
| `/onboarding` · `/terms` · `/privacy` | 회원가입 직후 사용법 안내(슬라이드 4장) · 이용약관 · 개인정보 처리방침 |

주소 목록은 `front/src/utils/blog-routes.ts`가 기준입니다. 화면 안에 주소 문자열을 직접 쓰지 말고 `blogHref`를 씁니다.

## front 폴더 구조

```text
front/
├── index.html, vite.config.ts, tsconfig.json, package.json
├── button_action.md        # 버튼마다 서버와 연결할 때 할 일(Express on Workers + D1 구현 방법)
├── public/                 # 더미 그림(dummy/), 편집기 글꼴(fonts/)
├── src/
│   ├── main.tsx, app.tsx   # 시작 파일, 주소 → 화면 연결
│   ├── screens/<화면>/      # 화면 하나 = index.tsx, 그 화면 전용 부품은 components/
│   ├── components/         # 여러 화면이 같이 쓰는 부품(blog/, chat/ 1:1 대화, map/ 장소 지도·길찾기, ☰ 메뉴), ui/ = shadcn/ui 부품(Tailwind)
│   ├── contexts/ hooks/    # 공유 상태(테마·블로그 상태), 훅(use-*.ts)
│   ├── dummy/              # 화면 전용 모드(pnpm dev)의 예시 데이터는 전부 여기(기능별 한 파일)
│   ├── utils/              # 서버 호출(api.ts·server-data.ts), 주소·보기 규칙, TipTap 본문(editor-doc.ts·rich-doc.ts), 지도 SDK·길찾기
│   ├── ui/                 # 공통 부품(Dialog·IconButton·Segmented), tokens.css(디자인 토큰), theme.ts, lib/cn.ts(Tailwind 클래스 합치기)
│   └── styles/             # 화면 스타일(값은 tokens.css의 var(--…)만), tailwind.css(Tailwind 설정)
├── test/                   # 화면 테스트(vitest + jsdom)
└── e2e/                    # 브라우저 자동 테스트(Playwright, 로컬 D1 서버)
```

## Tailwind CSS + shadcn/ui (#128)

화면 스타일은 Tailwind CSS v4 + shadcn/ui로 화면 단위로 차차 옮긴다(공동작업규칙 1절). 운영자 페이지를 먼저 만들고, 기존 블로그 화면은 고칠 때 옮긴다.

- **설정:** `src/styles/tailwind.css`(운영자 화면과 `components/ui/alert-dialog.tsx`가 불러옴 → 블로그 첫 화면은 받지 않는다 #611, 기존 CSS는 Tailwind를 거치지 않는다). 블로그 화면을 옮기면 그 화면에서도 불러온다, Vite 플러그인 `@tailwindcss/vite`.
- **기존 화면 보호:** 초기화 CSS(preflight)는 넣지 않는다. 클래스는 `@source`로 적은 폴더(지금은 `src/components/ui`)에서만 만든다. 옮긴 화면은 그 폴더를 `@source`에 더하고, 바깥 요소에 `op-root` 클래스를 붙인다(테두리·여백 초기화가 그 안에서만 적용). 팝업(포털)은 `op-portal`.
- **우선순위:** Tailwind 클래스는 `!important`로 만든다(`important`). globals.css의 옛 요소 규칙(button·input·a …)이 덮지 못하게 하기 위해서다.
- **색·크기:** `@theme`의 색·둥글기는 `tokens.css`의 `--op-*`(→ `--dl-*` 기본 색)에 연결돼 라이트·다크를 그대로 따른다. `brand-*` = 블로그 강조색, `ink-*` = 본문 글자색. 임의 값(`w-[123px]`, `bg-[#fff]`)은 쓰지 않는다 — `test/no-hardcoded.test.ts`가 막는다. 새 값은 tokens.css와 tailwind.css `@theme`에 이름을 붙여 넣는다.
- **부품:** `src/components/ui/`(button, dialog, table, tabs, select …). 클래스 합치기는 `cn()`(`src/ui/lib/cn.ts`).

## 과제 명세로 프론트가 할 일 (2026-12-12 상태)

[공동작업규칙 1절 "과제 명세"](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)의 화면 몫입니다. 2026-12-09부터 화면 작업은 모두 최성원이 맡습니다(공동작업규칙 4절). 자세한 방법은 `button_action.md`의 해당 절에 있습니다.

| 할 일 | 명세 | 상태 | `button_action.md` |
| --- | --- | --- | --- |
| 글쓰기 편집기를 **TipTap**으로 바꾸기(툴바·블록 모양 유지, 무료 확장만) | (1)-필수2 | 완료(#300) | 0-1, 2-2, 6 |
| 로그인 화면에 **이메일(아이디)·비밀번호** 로그인과 **회원가입**(`/login?mode=signup`). Google 로그인 버튼 포함. 로그인 상태는 서버의 JWT 쿠키로만 관리 | (2)-필수1 | 완료 | 0, 9 |
| 글 관리 목록 **정렬**(최신순·오래된순)·페이지 나누기 | (1)-필수1 | 완료 | 8-13 |
| 블로그 글 목록 **정렬 선택**(최신순·오래된순, 주소 `?sort=oldest`) | (1)-필수1 | 완료(#326) | 8-5 |
| 댓글 ⋮ **[신고]**, 답글(대댓글 `parentId`) | (2)-필수2 | 완료 | 8-3 |
| 사진 **`loading="lazy"`** | (3)-필수1 | 완료(#464) — 모든 `<img>`에 `lazy` 또는 첫 화면 맨 위만 `eager`, `test/img-loading.test.ts`로 검사 | 6 |
| 글 보기 주소를 **슬러그**로(`utils/blog-routes.ts`) | (3)-필수2 | 완료(#353, #464) — 화면 안 링크·[공유]·주소창이 `/blog/p/<슬러그>`. 메타 태그·sitemap은 서버(#353) | 8-0, 1-3 |
| 검색엔진용 **SSR**(본문 HTML) | (3)-선택2 | 완료(#464) — 서버가 `index.html`에 `#ssr`로 글 본문·새 글 목록을 넣고, 화면에서는 숨김(`backend/README.md` 검색·공유) | — |
| 마크다운 미리보기 | (1)-선택1 | 완료(글쓰기 1행 "마크다운" 창, `markdown-layer.tsx`) | 2-2b |
| 관리자 화면(신고 처리·역할 변경) | (2)-선택1 | 완료 — 운영자 모드 신고 목록·상세(조치·기각, `moderator/reports`), 댓글 지우기·되살리기(`moderator/comments`), 사용자 상세의 운영자 지정·해제(`moderator/users/[id]`) | — |

## 아직 연결되지 않은 버튼

누르면 "아직 연결되지 않았어요 (button_action.md 절번호)"가 뜹니다(2026-12-10 `main` 기준).

| 화면 | 버튼 | 절 |
| --- | --- | --- |
| 블로그 홈 편집 `/blog/me/edit` | 커버 스타일, 프로필 사진 변경, 주소 검색, 영역 추가, 영역 순서 바꾸기 | 8-6 |
| 글쓰기 | 링크 카드 미리보기(서버 `POST /api/link-preview`가 아직 `main`에 없음, 정민성) | 2-7 |
| 글쓰기 사진 | 대표 사진 지정, 사진 편집 저장·클립 | 3-1, 3-2 |
| 글쓰기 속성 막대 | 일부 버튼 | 2 |

- 화면 테마(라이트/다크)는 로그인하면 계정에 저장됩니다(`PATCH /api/me`). 화면 전용 모드(`pnpm dev`)에서는 새로고침하면 라이트로 돌아갑니다.

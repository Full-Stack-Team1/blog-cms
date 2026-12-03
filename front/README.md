# blog-cms 프론트엔드

Full Stack Team1의 **블로그 및 콘텐츠 관리 시스템 프론트엔드** 안내입니다. 작업 전에 팀 공동작업규칙 [AGENTS.md](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)를 먼저 읽어 주세요.

| 폴더 | 내용 | 기술 |
| --- | --- | --- |
| `front/` | 화면(블로그·글쓰기 편집기·블로그 관리·설정·북마크). 지금은 **더미 데이터**로 동작하고 서버와 연결하지 않았습니다 | React 19 + Vite + react-router |

## front 실행

Node.js 22.14 이상, pnpm 11이 필요합니다. 아래 명령은 저장소 루트에서 시작합니다. 이미 `front` 폴더에 있다면 `cd front`는 생략합니다.

```powershell
cd front
pnpm install
pnpm dev        # http://localhost:5173 (첫 화면 /blog)
pnpm check      # 타입 검사
pnpm test       # 화면 테스트 (하드코딩 검사 포함)
pnpm build      # 배포용 빌드 (front/dist)
```

## 주소

| 주소 | 화면 |
| --- | --- |
| `/blog` | 블로그 첫 화면 (넓은 화면: 블로그 홈 · 휴대폰: 홈 피드) |
| `/blog/explore` · `/blog/notice` · `/blog/monthly` · `/blog/bookmarks` | 주제별 보기(검색) · 알림 · 이달의 블로그 · 북마크 |
| `/blog/me` · `/blog/u/:id` · `/blog/p/:id` | 내 블로그 · 남의 블로그 · 글 보기(과제 명세에 따라 글 보기는 슬러그 주소 `/blog/p/:slug`로 바뀜) |
| `/blog/me/stats` · `/blog/me/neighbors` · `/blog/me/comments` | 통계 · 이웃 · 내 댓글 |
| `/blog/manage/...` | 블로그 관리 (티스토리 관리 화면 기준) |
| `/blog/me/settings/...` | 설정 (네이버 블로그 관리 기준) |
| `/blog/write` | 글쓰기 편집기 (네이버 블로그 작성기 기준) |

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
│   ├── components/         # 여러 화면이 같이 쓰는 부품(blog/, ☰ 메뉴)
│   ├── contexts/ hooks/    # 공유 상태(테마·블로그 상태), 훅(use-*.ts)
│   ├── dummy/              # 더미 데이터는 전부 여기(기능별 한 파일)
│   ├── utils/              # 주소·보기 규칙 같은 순수 도우미
│   ├── ui/                 # 공통 부품(Dialog·IconButton·Segmented), tokens.css(디자인 토큰), theme.ts
│   └── styles/             # 화면 스타일(값은 tokens.css의 var(--…)만)
└── test/                   # 화면 테스트(vitest + jsdom)
```

## 과제 명세로 프론트가 할 일 (2026-12-03)

[공동작업규칙 1절 "과제 명세"](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)의 필수 항목 중 화면 몫입니다. 서버 API는 백엔드가 만들고, 화면은 프론트가 바꿉니다. 자세한 방법은 `button_action.md`의 해당 절에 있습니다.

| 할 일 | 명세 | `button_action.md` |
| --- | --- | --- |
| 글쓰기 편집기를 **TipTap**으로 바꾸기. 툴바·블록 모양은 지금 그대로, 본문 편집·저장 형식만 TipTap(무료 확장만) | (1)-필수2 | 0-1, 2-2, 6 |
| 로그인 화면(`/login`)에 **이메일·비밀번호 입력**을 더하고 **회원가입 화면**(`/signup`) 만들기. Google 버튼은 #45. 로그인 상태는 서버가 JWT 쿠키로 관리하므로 화면에서 토큰을 저장하지 않음 | (2)-필수1 | 0, 9 |
| 글 목록(블로그 글 목록·글 관리)에 **정렬 선택** 더하기, 페이지 나누기 | (1)-필수1 | 8-5, 8-13 |
| 댓글 줄에 **[신고]** 더하기, [답글]을 실제 답글(대댓글)로 연결 | (2)-필수2 | 8-3 |
| 사진에 **`loading="lazy"`**(첫 화면 맨 위 사진 제외) | (3)-필수1 | 6 |
| 글 보기 주소를 **슬러그**로(`utils/blog-routes.ts`) | (3)-필수2 | 8-0, 1-3 |

- 선택 항목(마크다운 미리보기, 관리자 페이지, Lighthouse 보고)은 필수를 끝낸 뒤 합니다.

## 지금 연결되지 않은 것

- 로그인·로그아웃, 글 저장·발행, 사진 업로드, 통계 등 서버가 필요한 동작은 모두 연결 전입니다. 버튼을 누르면 "아직 연결되지 않았어요" 같은 안내가 뜹니다. 할 일은 `front/button_action.md`에 버튼별로 적어 두었습니다.
- 화면 테마(라이트/다크)는 화면 안에서만 바뀝니다. 팀 규칙상 브라우저 저장소를 쓰지 않으므로 새로고침하면 라이트로 돌아갑니다. 계정 저장은 백엔드 연결 후에 합니다.

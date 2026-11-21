# blog-cms 프론트엔드

Full Stack Team1의 **블로그 및 콘텐츠 관리 시스템 프론트엔드** 안내입니다. 작업 전에 팀 공동작업규칙 [AGENTS.md](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md)를 먼저 읽어 주세요.

| 폴더 | 내용 | 기술 |
| --- | --- | --- |
| `front/` | 화면(블로그·글쓰기 편집기·블로그 관리·설정·북마크). 지금은 **더미 데이터**로 동작하고 서버와 연결하지 않았습니다 | React 19 + Vite + react-router |
| `backend/` | 백엔드 팀이 만듭니다. 아직 비어 있습니다 | Node.js + MariaDB |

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
| `/blog/me` · `/blog/u/:id` · `/blog/p/:id` | 내 블로그 · 남의 블로그 · 글 보기 |
| `/blog/me/stats` · `/blog/me/neighbors` · `/blog/me/comments` | 통계 · 이웃 · 내 댓글 |
| `/blog/manage/...` | 블로그 관리 (티스토리 관리 화면 기준) |
| `/blog/me/settings/...` | 설정 (네이버 블로그 관리 기준) |
| `/blog/write` | 글쓰기 편집기 (네이버 블로그 작성기 기준) |

주소 목록은 `front/src/utils/blog-routes.ts`가 기준입니다. 화면 안에 주소 문자열을 직접 쓰지 말고 `blogHref`를 씁니다.

## front 폴더 구조

```text
front/
├── index.html, vite.config.ts, tsconfig.json, package.json
├── button_action.md        # 버튼마다 서버와 연결할 때 할 일(Node.js + MariaDB 구현 방법)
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

## 지금 연결되지 않은 것

- 로그인·로그아웃, 글 저장·발행, 사진 업로드, 통계 등 서버가 필요한 동작은 모두 연결 전입니다. 버튼을 누르면 "아직 연결되지 않았어요" 같은 안내가 뜹니다. 할 일은 `front/button_action.md`에 버튼별로 적어 두었습니다.
- 화면 테마(라이트/다크)는 화면 안에서만 바뀝니다. 팀 규칙상 브라우저 저장소를 쓰지 않으므로 새로고침하면 라이트로 돌아갑니다. 계정 저장은 백엔드 연결 후에 합니다.

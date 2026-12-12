# 트러블슈팅

운영·개발 중 발견한 문제와 고친 과정을 모은다. 새 문제는 아래 양식으로 맨 위 목록에 더한다.

## 쓰는 법

문제 하나마다 다음 순서로 적는다.

1. **문제**: 어디서 무엇이 어떻게 잘못 보였는지, 재현 순서와 기대 동작
2. **원인**: 기존 코드가 어떻게 되어 있었고, 그래서 데이터가 어떤 흐름으로 움직여 문제가 됐는지
3. **수정**: 그 코드에서 어느 부분을 어떻게 바꿨고, 데이터 흐름이 어떻게 바뀌어 원하는 대로 동작하는지
4. **로컬 검증**: 로컬에서 어떻게 테스트했고 결과가 어땠는지(수정 전과 후 비교)
5. **배포 후 검증**: 배포한 뒤 운영에서 어떻게 확인했는지
6. **관련**: 이슈·PR·커밋

## 목록

| 번호 | 날짜 | 문제 | 상태 |
|---|---|---|---|
| [TS-1](#ts-1-블로그-홈-focus-카드의-공감댓글-수가-0으로-보임) | 2026-12-12 | 블로그 홈 FOCUS 카드의 ♡·💬 숫자가 모두 0 | 해결 (#438) |
| [TS-2](#ts-2-node-26에서-front-테스트-28개-실패-localstorage가-undefined) | 2026-12-12 | Node 26에서 front 테스트 28개 실패 | 해결 (#444) |
| [TS-3](#ts-3-로그아웃-블로그-홈이-처음-몇-초-동안-예시더미-데이터를-보임) | 2026-12-12 | 로그아웃 블로그 홈이 처음 몇 초 동안 예시(더미) 데이터를 보임 | 해결 (#448) |
| [TS-4](#ts-4-블로그-홈글-보기-화면이-그려진-뒤-칸이-밀려남-lighthouse-cls-0511) | 2026-12-12 | 블로그 홈·글 보기 화면이 그려진 뒤 칸이 밀려남 (CLS) | 해결 (#456) |
| [TS-5](#ts-5-cloudflare-자동-배포-첫-빌드-실패--빌드-환경에-pnpm이-없음) | 2026-12-12 | Cloudflare 자동 배포 첫 빌드 실패(pnpm 없음) | 해결 (#466·#467) |
| [TS-6](#ts-6-화면-요소가-다른-요소에-덮여-눌리지-않음화면-밖으로-나감-유저-시나리오-b) | 2026-12-12 | 화면 요소가 덮여 안 눌림·화면 밖 (5곳) | 해결 (#471) |
| [TS-7](#ts-7-저장은-되는데-어디에도-쓰이지-않던-설정-표시-시간기본-서체콘텐츠-공유ccl대표글) | 2026-12-12 | 저장만 되고 안 쓰이던 설정(시간대·서체·공유·CCL·대표글) | 해결 (#471) |
| [TS-8](#ts-8-댓글이웃-화면이-서버와-어긋남-답글지운-댓글이웃-수내-블로그-주소휴대폰-댓글스팸-댓글) | 2026-12-12 | 댓글·이웃 화면이 서버와 어긋남(8가지) | 해결 (#471) |
| [TS-9](#ts-9-서버-요청이-막히면429-내-블로그에-없는-글가짜-숫자가-보임) | 2026-12-12 | 429 때 내 블로그에 가짜 글·숫자 | 해결 (#471) |
| [TS-10](#ts-10-글-휴지통공지페이지서식중복-발행이-약속과-다름-유저-시나리오-a-후보) | 2026-12-12 | 글 휴지통·공지/페이지/서식·중복 발행 | 해결 (#471) |

아직 고치지 않은 문제는 [맨 아래](#아직-고치지-않은-문제)에 적는다.

---

## TS-1. 블로그 홈 FOCUS 카드의 공감·댓글 수가 0으로 보임

### 문제

- 화면: 블로그 홈 `/blog` 넓은 화면의 FOCUS 카드(운영자가 고른 글 묶음)
- 현상: 카드 아래 ♡ 공감 수와 💬 댓글 수가 **모든 카드에서 0**으로 보였다.
- 재현
  1. 운영자가 FOCUS 묶음에 공감이 있는 공개 글을 넣는다.
  2. `/blog`를 연다(로그인 여부와 상관없음).
  3. FOCUS 카드의 숫자를 본다.
- 확인한 사실: 운영 FOCUS 카드 15개가 모두 `0 0`이었다. 그런데 같은 글을 `GET /api/post-counts?ids=…`로 물으면 서버는 맞는 숫자를 줬다. 예를 들어 "한국 AI 기본법" 글은 `likeCount: 6`이었다.
- 기대 동작: 카드 숫자 = 서버의 post-counts 숫자

서버는 맞는 값을 주고 있었으니 **데이터가 아니라 프론트가 숫자를 받고 보관하는 흐름**이 문제라고 판단했다.

### 원인

카드(`/front/src/screens/blog-portal/components/portal-post-row.tsx`)는 숫자를 직접 묻지 않는다. 화면용 글 목록 `POSTS`에 들어 있는 글의 `likes` 값과 댓글 수 표(`COMMENT_TOTAL`)를 그대로 그린다. 두 값은 `/front/src/utils/server-data.ts`의 `loadLikes()`가 `GET /api/post-counts`의 답으로 채운다.

첫 화면이 열릴 때 데이터는 이 순서로 들어온다.

```text
loadFeed()  ── GET /api/feed ──▶ 피드 글을 POSTS에 넣음
            └─ loadLikes(피드 글 id) ── GET /api/post-counts ──▶ post.likes, COMMENT_TOTAL 채움
   ▼
loadHome()  ── GET /api/home/hot-topics, /api/home/picks ──▶ 핫토픽·FOCUS 글을 putListPost()로 POSTS에 넣음
            └─ (숫자를 묻지 않음)                           ──▶ changed() 로 다시 그림
```

여기서 두 가지가 겹쳐 0이 됐다.

1. **`loadHome()`이 `loadLikes()`를 부르지 않았다.**
   `/api/home/picks`의 카드 응답에는 제목·요약·사진·작성자만 있고 숫자는 없다. 피드는 글을 넣은 뒤 `loadLikes()`로 숫자를 받지만, 홈은 넣기만 했다. 그래서 **피드에 없던 FOCUS 글**은 처음부터 숫자가 없었다.
2. **`putListPost()`가 이미 아는 글의 숫자를 0으로 덮어썼다.**

   ```ts
   const post = toPost(id, userId, title, …);   // toPost는 likes: 0, shares: 0, reads: 0 으로 새로 만든다
   if (known) { post.category = known.category; post.photos = known.photos; post.files = known.files; }
   putPost(post);                                // 기존 글을 통째로 바꿈 → likes 0
   ```

   기존 글에서 카테고리·사진·파일은 옮겨 담았지만 `likes`·`shares`·`reads`는 옮기지 않았다. 그래서 **피드에서 이미 숫자를 받은 글**도 `loadHome()`이 뒤에 다시 넣는 순간 0으로 지워졌다. 운영에서 확인했을 때 FOCUS 카드 15개 중 9개는 피드의 post-counts 요청에 들어 있었는데도 0이었다. 이것이 두 번째 원인의 증거다.

댓글 수도 `COMMENT_TOTAL`을 채우는 곳이 `loadLikes()`라서 같은 이유로 0이었다.

### 수정

`/front/src/utils/server-data.ts` 한 파일에서 세 군데를 바꿨다. 서버 API·DB는 바꾸지 않았다.

1. `putListPost()`: 이미 아는 글이면 숫자도 옮겨 담는다.

   ```ts
   if (known) { …; post.likes = known.likes; post.shares = known.shares; post.reads = known.reads; }
   ```

   목록 응답에는 숫자가 없으니, 목록으로 다시 넣을 때 이미 받은 숫자를 지우지 않게 했다.

2. `applyHomePicks()`: 넣은 글 id를 모아 돌려준다. 운영자가 홈 글을 저장한 직후처럼 바로 다시 그릴 때(`redraw`)는 직접 `loadLikes()`도 부른다.

   ```ts
   export function applyHomePicks(p, redraw = true): string[] {
     …ids()가 넣은 글 id를 all에 모음…
     if (redraw) void loadLikes(all).then(changed);
     return all;
   }
   ```

3. `loadHome()`: 핫토픽과 고른 글(FOCUS 등)의 id를 모아, 다시 그리기 전에 `loadLikes()`로 숫자를 받는다.

   ```ts
   const shown: string[] = [];
   …핫토픽 글 id를 shown에…
   if (picks.ok) shown.push(...applyHomePicks(picks.data, false));
   await loadLikes(shown);
   …changed();
   ```

바뀐 흐름은 다음과 같다.

```text
loadFeed()  ── 피드 글 넣음 ── loadLikes(피드 글) ──▶ 숫자 채움
   ▼
loadHome()  ── 핫토픽·FOCUS 글 넣음(putListPost: 알던 숫자는 유지)
            └─ loadLikes(핫토픽·FOCUS 글) ── GET /api/post-counts ──▶ 숫자 채움
            └─ changed() ──▶ 카드가 post-counts 숫자로 그려짐
```

- 피드에 있던 글은 숫자가 지워지지 않는다(1번).
- 홈에서 처음 들어온 글은 그리기 전에 숫자를 받는다(3번).
- 운영자가 홈 글을 바꿔 저장한 뒤에도 숫자를 받는다(2번).
- `loadLikes()`는 이미 있던 함수라서 한 번에 50개씩 묻는 제한도 그대로 따른다.

### 로컬 검증

**1. 자동 테스트**

`/front/test/home-counts.test.tsx`를 새로 만들었다. 서버 응답을 흉내 내서 다음 상황을 만든다.

- 피드에는 글 1만 있다.
- FOCUS에는 글 1(피드에 있던 글)과 글 4(홈에서 처음 받는 글)가 있다.
- post-counts는 글 n에 ♡ `10×n`, 💬 `n`을 준다.

FOCUS 카드가 각각 ♡10·댓글 1개, ♡40·댓글 4개인지, 글 4의 id로 post-counts를 물었는지 확인한다.

| 실행 | 결과 |
|---|---|
| 수정 전 코드에 이 테스트만 실행 | 실패: `expected '0' to be '10'` (피드 글이 0으로 지워짐을 잡아냄) |
| 수정 후 코드에 실행 | 통과 |

**2. 전체 검사**

| 명령 (`/front`) | 결과 |
|---|---|
| `pnpm run check` | 통과 |
| `pnpm run test` | 281개 중 28개 실패. 수정 전 코드로 돌려도 **같은 28개**(login 23·operator 4·site-settings 1)가 실패해서, 이번 변경과 관계없는 기존 실패로 확인했다. 새로 생긴 실패는 없다. 아래 "아직 고치지 않은 문제" 참고 |
| `pnpm run build` | 통과 |

**3. 로컬 서버와 로컬 D1로 화면 비교**

- 기존 로컬 D1을 복사해 두 벌을 만들었다.
- 로컬 D1의 FOCUS 묶음에 공개 글 2개와 공감을 넣고, 한 글에 댓글 2개를 넣었다. 운영 DB는 쓰지 않았다.
- 같은 데이터로 서버 두 개를 띄웠다.
  - 수정 전 코드(`main`): `wrangler dev --port 8797`
  - 수정 후 코드: `wrangler dev --port 8796`
- 둘 다 로그아웃 상태로 `/blog`를 열어 비교했다.

| | 첫 FOCUS 카드 | 둘째 FOCUS 카드 | post-counts 요청 |
|---|---|---|---|
| 서버 응답 (`/api/post-counts`) | ♡8 · 💬2 | ♡4 · 💬0 | – |
| 수정 전 화면 (8797) | ♡0 · 댓글 0개 | ♡0 · 댓글 0개 | 0번 |
| 수정 후 화면 (8796) | ♡8 · 댓글 2개 | ♡4 · 댓글 0개 | FOCUS 글 id 포함 |

### 배포 후 검증

- 배포
  - `fix/front-home-counts` → `front` (#439)
  - `front` → `main` (#440, 커밋 `12870e9`)
  - `main`에서 `/front` 빌드 후 `/backend`에서 `wrangler deploy --config ../wrangler.jsonc`
- 운영 `https://blog-cms.choisw0404coconut.workers.dev/blog`를 로그아웃 상태로 열었다. FOCUS 카드마다 화면의 ♡·💬 숫자와, 같은 글 id로 바로 물은 `GET /api/post-counts` 값을 비교했다.

| 확인 | 결과 |
|---|---|
| FOCUS 카드 수 | 15 |
| 화면 숫자 = post-counts 숫자 | **15 / 15** |
| 예: 한국 AI 기본법 | 배포 전 화면 ♡0 → 배포 후 ♡6 (서버 6) |
| 예: 부산 영도 흰여울문화마을 | 배포 후 ♡12 (서버 12) |

- 확인하지 못한 것: 운영 FOCUS 글에는 아직 댓글이 없다. 그래서 운영에서는 💬가 0인 경우만 확인했다. 댓글 수가 0이 아닌 경우는 로컬에서 확인했다(위 표의 ♡8·💬2).

### 관련

- 이슈 #438
- PR #439 (`front`), #440 (`main`)
- 바뀐 파일
  - `/front/src/utils/server-data.ts`
  - `/front/test/home-counts.test.tsx`

---

## TS-2. Node 26에서 front 테스트 28개 실패 (localStorage가 undefined)

### 문제

- 어디서: `/front`에서 `pnpm run test` (Vitest + jsdom). 이 PC는 Node v26.14.0이다. `package.json`의 `engines.node`가 `>=22.14`라서 Node 26도 지원 범위다.
- 현상: 281개 중 28개가 실패했다.
  - `test/login.test.tsx` 23개
  - `test/operator.test.ts` 4개
  - `test/site-settings.test.ts` 1개
- 오류 메시지는 모두 `localStorage`에서 났다.
  - `TypeError: Cannot read properties of undefined (reading 'clear')`
  - `TypeError: Cannot read properties of undefined (reading 'setItem')`
  - 로그인 테스트 2개는 시간 초과였는데, 로그인 정보를 `localStorage`에 저장하지 못해 화면이 다음 단계로 넘어가지 않은 것이다.
- TS-1 작업 중 수정 전과 후 코드가 같은 28개로 실패해서, 화면 코드 문제가 아니라 원래 있던 실패로 분리해 두었다.

### 원인

실패한 테스트들은 로컬 로그인·운영자 판단·사이트 설정이 `localStorage`에 저장되는지 본다. 예를 들어 `beforeEach(() => localStorage.clear())`로 시작한다. 그런데 테스트 안에서 `localStorage` 자체가 `undefined`였다.

`localStorage`가 테스트 안에 들어오는 흐름은 다음과 같다.

```text
Node 프로세스 시작
 └─ (Node 25부터) Node가 자체 전역 localStorage·sessionStorage를 만든다
      └─ --localstorage-file 옵션이 없으면 값은 undefined
         (실행 시 "localStorage is not available because --localstorage-file was not provided" 경고)
Vitest jsdom 환경 준비
 └─ jsdom 창(window)의 전역 이름을 globalThis에 복사한다
      └─ 단, globalThis에 이미 있는 이름은 건너뛴다 → localStorage는 Node의 undefined가 그대로 남음
테스트 실행
 └─ localStorage.clear() → undefined.clear() → TypeError
```

확인한 사실

| 확인 | 결과 |
|---|---|
| Node 26에서 `node -e` 로 전역 확인 | `localStorage` 이름이 있고 값은 `undefined` |
| jsdom 테스트 안에서 `jsdom.window.localStorage` | `object` (jsdom 저장소는 정상) |
| 같은 테스트 안에서 전역 `localStorage`, `window.localStorage` | 둘 다 `undefined` (`window === globalThis`) |
| 코드 그대로 `NODE_OPTIONS=--no-webstorage`로 Node 저장소를 끄고 실행 | 30개 모두 통과 |

마지막 확인이 원인을 직접 보여 준다. Node가 전역 이름을 먼저 차지하지 않으면, 즉 Node 22와 같은 조건이면 코드를 바꾸지 않아도 통과한다. 그래서 Node 22를 쓰는 사람에게는 보이지 않고 Node 25 이상에서만 실패한다.

### 수정

테스트 설정만 바꿨다. 화면·서버 코드는 바꾸지 않았다.

1. `/front/test/setup-storage.ts`를 새로 만들었다. jsdom 환경이고 전역 `localStorage`·`sessionStorage`가 `undefined`일 때만 jsdom의 저장소를 연결한다.

   ```ts
   const dom = (globalThis as { jsdom?: { window: Window } }).jsdom;   // Vitest jsdom 환경이 넘겨주는 jsdom 객체
   if (dom) {
     for (const name of ["localStorage", "sessionStorage"] as const) {
       if (globalThis[name] === undefined) Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
     }
   }
   ```

2. `/front/vite.config.ts`의 `test.setupFiles` 맨 앞에 이 파일을 넣었다.

   ```ts
   setupFiles: ["test/setup-storage.ts", "test/setup-tokens.ts"],
   ```

바뀐 흐름은 다음과 같다.

```text
Vitest jsdom 환경 준비 (Node의 localStorage = undefined 가 남아 있음)
 └─ setup-storage.ts: undefined면 jsdom.window.localStorage 로 바꿔 줌
테스트 실행
 └─ localStorage.clear() → jsdom 저장소를 비움 → 테스트 진행
```

- Node 22처럼 Node 자체 저장소가 없으면 이미 jsdom 저장소가 들어 있다. 그래서 `undefined` 조건에 걸리지 않고 아무것도 바꾸지 않는다.
- jsdom이 아닌 테스트(`node` 환경)는 `jsdom` 객체가 없으니 건너뛴다.
- 다른 방법도 검토했다. Node 실행 옵션 `--no-webstorage`를 쓰면 Node 22에서 모르는 옵션이라 실행 자체가 실패할 수 있다. 그래서 Node 버전에 상관없는 설정 파일 방식을 골랐다.

### 로컬 검증

| 명령 (`/front`) | 결과 |
|---|---|
| 수정 전 `pnpm exec vitest run test/login.test.tsx test/operator.test.ts test/site-settings.test.ts` | 30개 중 28개 실패 |
| 수정 후 같은 명령 | 30 / 30 통과 |
| 수정 후 `pnpm run test` (전체) | 43개 파일, **282 / 282 통과** (TS-1에서 더한 테스트 1개 포함) |
| `pnpm run check` | 통과 |
| `pnpm run build` | 통과 |
| Node 22와 같은 조건(`NODE_OPTIONS=--no-webstorage`), 수정 전 코드 | 30 / 30 통과 → 원인이 Node 전역 저장소임을 확인 |
| 같은 조건, 수정 후 코드 | 30 / 30 통과 → Node 22 조건에서도 이번 설정이 해가 없음 |

- 확인하지 못한 것: 이 PC에 Node 22가 없어서 실제 Node 22로는 돌리지 않았다. Node 26에서 Node 자체 저장소를 끄는 옵션으로 같은 조건을 만들어 확인했다.

### 배포 후 검증

- 테스트 설정만 바뀌어서 화면·서버 결과물은 그대로다. 그래서 다시 배포하지 않았다.
- 수정 후 빌드한 `/front/dist/index.html`이 불러오는 파일이 `assets/index-BtBmy0if.js`다. 운영 `https://blog-cms.choisw0404coconut.workers.dev/blog`가 불러오는 파일도 같은 이름이라, 결과물이 바뀌지 않았음을 확인했다.

### 관련

- 이슈 #444
- PR #445 (`front`), #446 (`main`)
- 바뀐 파일
  - `/front/test/setup-storage.ts`
  - `/front/vite.config.ts`

## TS-3. 로그아웃 블로그 홈이 처음 몇 초 동안 예시(더미) 데이터를 보임

### 문제

- 어디서: 로그아웃 상태로 운영 블로그 홈 `/blog`를 열 때.
- 현상: 서버 데이터가 오기 전 잠깐 동안 실제 서비스에 없는 예시 데이터가 보이고, 몇 초 뒤 실제 데이터로 바뀐다.
  - 핫토픽: "가을 산책" (실제는 "IT·컴퓨터" 등)
  - 이달의 블로그: "하나의 여행 노트", "서연의 집밥 레시피", "민준의 개발 일지", "지호의 사진첩" (실제는 "테스터의 여행 블로그" 등)
- 2026-12-12 운영에서 페이지를 연 직후 화면 구조를 읽었을 때 위 예시 이름이 그대로 있었고, 4초 뒤 다시 읽으니 실제 데이터로 바뀌어 있었다.
- 로그인 상태에서는 보이지 않는다.

### 원인

화면이 쓰는 목록은 `/front/src/dummy/blog.ts`에 있고, 처음에는 화면 개발용 예시 값으로 차 있다.

| 목록 | 처음 값 (예시) | 쓰는 곳 |
|---|---|---|
| `POSTS` | h1, s1, j1 … 예시 글 | 인기글·새 글·핫토픽·FOCUS 카드 |
| `HOT_TOPICS` | "가을 산책", "오늘의 한 끼", "밤 풍경" | 핫토픽 |
| `MONTHLY_BLOGS` | hana, seoyeon, minjun, jiho | 이달의 블로그 |
| `FOCUS` | "주말에 떠나기 좋은 곳" | FOCUS |
| `FEATURED` | h2, s1, j1 | 오늘의 블로그 |

서버 데이터를 받으면 `/front/src/utils/server-data.ts`가 이 목록들을 서버 값으로 바꾼다. 문제는 **언제 화면을 그리느냐**였다.

```text
로그인 상태 (문제 없음)
 app.tsx SignedIn: state = "wait" → 아무것도 안 그림
  └─ loadSession(): /api/me 200 → loadFeed → loadHome … 모두 끝난 뒤 true
       └─ state = "in" → 이때 처음 그림 (목록은 이미 서버 값)

로그아웃 상태 (문제)
 app.tsx SignedIn: state = "wait" → 아무것도 안 그림
  └─ loadSession(): /api/me 401 → 바로 false
       └─ state = "out" + 주소가 /blog → 홈을 바로 그림  ← 목록은 아직 예시 값
            └─ 그 뒤에 loadGuestHome(): /api/feed → /api/home/* 가 오면 목록을 서버 값으로 바꾸고 다시 그림
```

로그아웃이면 401을 받자마자 홈을 그리고 서버 목록은 그 뒤에 받는다(#417, 로그인 없이 홈 보기). 그 사이에는 예시 목록이 그대로 화면에 나간다.

### 수정

`/front/src/utils/server-data.ts`만 바꿨다.

1. `dropStandIns()`를 새로 만들었다. 예시 글을 `POSTS`에서 빼고(서버 글은 남김), 자동 핫토픽 `autoHot`과 `HOT_TOPICS`·`MONTHLY_BLOGS`·`FOCUS`·`FEATURED`를 비운다.

   ```ts
   let standInsDropped = false;
   function dropStandIns() {
     if (standInsDropped) return;
     standInsDropped = true;
     for (let i = POSTS.length - 1; i >= 0; i -= 1) if (!isServerId(POSTS[i].id)) POSTS.splice(i, 1);
     autoHot = [];
     for (const list of [HOT_TOPICS, MONTHLY_BLOGS, FOCUS, FEATURED]) list.splice(0, list.length);
   }
   ```

2. `loadSession()`이 로그아웃(401)을 확인하는 줄에서, 화면에 알리기(`changed()`) **전에** 이 함수를 부른다.

   ```ts
   if (r.status === 401 || tries >= 5) { me = null; loading = null; dropStandIns(); changed(); return false; }
   ```

바뀐 흐름은 다음과 같다.

```text
로그아웃 상태
 loadSession(): /api/me 401 → dropStandIns() (예시 목록 비움) → false
  └─ 홈을 바로 그림: 목록이 비어 있으니 핫토픽·FOCUS·인기글 칸은 그리지 않고(빈 목록이면 숨기는 기존 코드),
     이달의 블로그는 제목만 보임
       └─ loadGuestHome()이 서버 목록을 채우면 그 내용으로 다시 그림
```

- 화면 쪽 코드는 그대로다. 빈 목록이면 칸을 숨기는 코드(`portal-feed.tsx`의 `length === 0 → null`)가 이미 있었다.
- **한 번만** 비운다. 로그아웃 사용자가 홈에 다시 오면 `/api/me`를 또 물어보는데, 그때 목록에는 이미 서버 값이 들어 있고 `loadGuestHome()`은 한 번만 서버에 묻는다. 처음 만든 코드는 매번 비워서, 다시 온 홈이 빈 채로 남았다. 기존 테스트 `guest-home.test.tsx`의 "핫토픽 쪽을 넘기면…"이 이것을 잡아서(시간 초과) `standInsDropped`를 더했다.
- 로컬 로그인(vite dev) 모드는 `loadSession()`을 거치지 않아 예시 데이터를 그대로 쓴다.

### 로컬 검증

| 명령 (`/front`) | 결과 |
|---|---|
| 새 테스트 `test/guest-standins.test.tsx`: `/api/me`는 401, 홈 목록 응답은 붙잡아 둔 채 화면 확인 → 풀어 준 뒤 다시 확인 | 수정 전 **실패** ("가을 산책" 핫토픽 제목이 화면에 있음), 수정 후 통과 |
| 처음 수정(한 번만 비우기 없음) 후 `pnpm run test` (전체) | `guest-home.test.tsx` 1개 실패 (홈에 다시 왔을 때 빈 화면) → 위 "한 번만" 수정 |
| 최종 수정 후 `pnpm run test` (전체) | 44개 파일, **283 / 283 통과** |
| `pnpm run check` | 통과 |
| `pnpm run build` | 통과 |

### 배포 후 검증

- `main` `69d4d47`에서 빌드해 배포했다 (Worker 버전 `045a1326`). 운영 `/blog`가 불러오는 파일이 로컬 빌드와 같은 `assets/index-BCBqrQyT.js`인 것을 확인했다.
- 문제를 찾을 때와 같은 방법으로 확인했다. 로그아웃 상태로 운영 `/blog`를 열고 **바로** 화면 구조를 읽었다.

| 확인 | 수정 전 (2026-12-12) | 수정 후 |
|---|---|---|
| 연 직후 "가을 산책" (예시 핫토픽) | 있음 | 3번 열어 3번 모두 없음 |
| 연 직후 "하나의 여행 노트" (예시 이달의 블로그) | 있음 | 없음 |
| 4초 뒤 핫토픽 | IT·컴퓨터 | IT·컴퓨터 |
| 4초 뒤 이달의 블로그 | 테스터의 여행 블로그, B5 수정 블로그 … | 같음 |
| 4초 뒤 FOCUS | 겨울에 떠나기 좋은 여행지 외 2개 | 같음 |

- 서버 데이터가 온 뒤 화면은 수정 전과 같고, 그 전에 예시 데이터만 사라졌다.

### 관련

- 이슈 #448
- PR #450 (`front`), #452 (`main`)
- 바뀐 파일
  - `/front/src/utils/server-data.ts`
  - `/front/test/guest-standins.test.tsx`

## TS-4. 블로그 홈·글 보기 화면이 그려진 뒤 칸이 밀려남 (Lighthouse CLS 0.5–1.1)

### 문제

- 어디서: 로그아웃 상태의 블로그 홈 `/blog`, 공개 글 보기 `/blog/p/<슬러그>`.
- 현상: 화면이 먼저 그려진 뒤 칸이 나타나거나 사진이 들어오면서 아래 내용이 밀려 내려간다.
- Lighthouse(명세 (3)-선택1) 개선 전 CLS가 블로그 홈 모바일 0.51·데스크톱 1.10, 글 보기 데스크톱 0.70이었다. 0.1 아래가 "좋음"이다. 이것 때문에 성능 점수가 70–76점이었다.

### 원인

밀림은 세 곳에서 났다. 운영 페이지에서 `PerformanceObserver`(`layout-shift`)로 어느 칸이 언제 얼마나 움직였는지 기록해 확인했다.

**① 블로그 홈: 그린 뒤에 받는 목록**

```text
/api/me 401 (로그아웃)
 └─ app.tsx: 바로 홈을 그림  ← 이때는 한 줄 소식·핫토픽·이달의 블로그가 아직 없음 (TS-3 이후 빈 칸은 숨김)
      ├─ loadGuestHome(): /api/feed → /api/home/* 도착 → 핫토픽 띠가 위에 나타남 → 아래 칸 전체가 밀림
      ├─ PortalIssueLine: 화면에 붙은 뒤 /api/issues 요청 → 맨 위 한 줄 소식이 나타남 → 또 밀림
      └─ useHomeLayout: 화면에 붙은 뒤 /api/home/layout 요청 → 기본 순서에서 운영자가 정한 순서로 바뀜 → FOCUS 칸이 자리를 옮김
```

로그인 상태는 `loadSession()`이 목록을 다 받은 뒤 처음 그려서 이 문제가 없었다. 단, 한 줄 소식과 홈 배치는 로그인 상태에서도 그린 뒤에 받았다.

**② 글 보기: 크기 없는 사진**

본문(TipTap JSON)의 사진 노드에는 `width`·`height`가 저장돼 있었다(운영 글 71개 모두). 그런데 `rich-doc-view.tsx`가 `<img>`에 넣지 않아, 브라우저는 사진이 올 때까지 높이를 0으로 두었다가 사진이 오면 그 높이만큼 아래 글을 밀었다.

**③ 글 보기: 짧은 불러오는 중 자리**

글을 불러오는 동안 "불러오는 중이에요…" 자리가 화면 높이의 60%(`60dvh`)였다. 그래서 푸터가 화면 안에 보이다가 글이 오면 화면 밖으로 밀려났다. 1차 수정(②) 후에도 데스크톱 CLS가 0.63으로 남아서 다시 기록해 찾았다.

### 수정

| 곳 | 바꾼 코드 | 바뀐 흐름 |
|---|---|---|
| ① `front/src/app.tsx` | 로그아웃 홈은 `loadGuestHome()`이 끝난 뒤에 그림(`guestReady`) | 401 → 목록 받기 → **다 받은 뒤 한 번에 그림** |
| ① `front/src/utils/issues.ts`, `portal-issue-line.tsx` | `loadHomeIssue()`로 미리 받아 두고, 화면은 받아 둔 값으로 바로 그림 | 한 줄 소식이 처음부터 자리에 있음 |
| ① `front/src/utils/home-layout.ts` | `loadHomeLayout()`(서버 배치를 한 번 읽는 Promise) | 처음부터 운영자가 정한 순서로 그림 |
| ① `front/src/utils/server-data.ts` | `loadGuestHome`·`loadSession`이 한 줄 소식·홈 배치도 함께 기다림 | 로그인·로그아웃 모두 같은 방식 |
| ② `front/src/components/blog/rich-doc-view.tsx` | `<img width={a.width} height={a.height}>` | CSS `height: auto`와 함께 사진 비율만큼 자리를 미리 잡음 |
| ③ `front/src/screens/guest-post/index.tsx`, `blog.css` | 불러오는 중 자리 `is-loading` = 한 화면 높이(`100dvh`) | 푸터가 처음부터 화면 밖 |

- ①은 처음 그리는 시점이 조금 늦어진다. 그 대신 칸이 한 번에 나타난다. 로그인 상태가 원래 이렇게 동작했다.
- TS-3 테스트(`guest-standins.test.tsx`)도 바꿨다. 이제 홈 목록이 오기 전에는 홈 자체를 그리지 않는다.

### 로컬 검증

| 확인 | 결과 |
|---|---|
| front `pnpm run check` | 통과 |
| front `pnpm run test` (1차·2차 각각) | 45개 파일 289 / 289 통과 (1차에서 토큰 테스트가 `24px`를 잡아 `var(--pe-s24)`로 고침) |
| front `pnpm run build` | 통과 |
| backend `pnpm run test` (canonical 변경 포함) | 50개 파일 578 / 578 통과 |

### 배포 후 검증

- 1차 배포(`main` `bdb8420`) 후 Lighthouse: 블로그 홈 모바일 CLS 0, 데스크톱 0.22, 글 보기 데스크톱 0.63이 남았다.
- 운영 페이지에서 `PerformanceObserver`로 남은 두 밀림을 기록했다.
  - 홈: `bp-box[data-section=focus]`가 약 1초 뒤 자리를 옮김 → 원인 ①의 홈 배치
  - 글: `lgl-main` 높이 760 → 872px, `lgl-footer`가 화면 밖으로 → 원인 ③
- 2차 배포(`main` `1efbf1a`) 후 같은 조건(3번 중앙값)으로 다시 쟀다. **CLS가 6개 측정 모두 0**이었다.

| 페이지 | 기기 | 개선 전 CLS | 개선 후 CLS | 성능 점수 |
|---|---|---|---|---|
| 블로그 홈 | 모바일 | 0.513 | 0 | 70 → 82 |
| 블로그 홈 | 데스크톱 | 1.102 | 0 | 75 → 99 |
| 글 보기 | 모바일 | 0.042 | 0 | 89 → 90 |
| 글 보기 | 데스크톱 | 0.698 | 0 | 76 → 100 |

전체 점수와 측정 방법은 [lighthouse.md](lighthouse.md)에 있다.

### 관련

- 이슈 #456
- PR #458 (1차, `front`) · #459 (`main`) · #460 (2차, `front`) · #461 (`main`)

---

## TS-5. Cloudflare 자동 배포 첫 빌드 실패 — 빌드 환경에 pnpm이 없음

### 문제

- 어디서: Cloudflare Workers Builds(Worker `blog-cms` → Settings → Builds, `main` 머지 때 자동 빌드·배포). 2026-12-12에 처음 Git을 연결했다.
- 현상: 연결 뒤 첫 `main` 머지(PR #466, `3b5488e`)의 빌드가 19초 만에 실패했다. 운영 사이트는 이전 버전 그대로였다.
- 기대: `main`에 머지하면 화면을 빌드하고 `wrangler deploy`까지 끝난다.

### 원인

빌드 기록(Deployments → Build history → View build)의 마지막 줄:

```text
Detected the following tools from environment: nodejs@22.24.0
Executing user build command: cd front && pnpm install --frozen-lockfile && ...
No preset version installed for command pnpm
... add one of the following versions ... nodejs 22.23.4 / nodejs 24.22.1
Failed: error occurred while running build command
```

- 빌드 변수 `NODE_VERSION=22`를 주자 Cloudflare가 Node 22의 최신판(22.24.0)을 설치했다.
- Cloudflare 빌드 이미지는 미리 깔아 둔 Node 버전(22.23.4, 24.22.1)에만 pnpm 실행 파일(asdf shim)을 붙여 두었다. 새로 설치한 22.24.0에는 pnpm이 없어서 빌드 명령의 첫 `pnpm`에서 멈췄다.
- 로컬과 손 배포는 각자 컴퓨터에 pnpm이 깔려 있어서 이 문제가 없었다.

### 수정

| 곳 | 전 | 후 |
|---|---|---|
| Cloudflare 빌드 명령 | `cd front && pnpm install --frozen-lockfile && pnpm build && cd ../backend && pnpm install --frozen-lockfile` | `cd front && npx -y pnpm@11.3.0 install --frozen-lockfile && npx -y pnpm@11.3.0 build && cd ../backend && npx -y pnpm@11.3.0 install --frozen-lockfile` |
| `README.md` 배포 절 | 손 배포 순서만 | 자동 배포 설정(빌드·배포 명령, `NODE_VERSION`)과 이유, D1 마이그레이션은 자동 배포에 없고 팀장이 먼저 적용 |

- `npx`는 Node에 늘 들어 있어서, Node 버전과 상관없이 `package.json`의 `packageManager`(`pnpm@11.3.0`)와 같은 pnpm을 받아 실행한다.
- 배포 명령(`cd backend && npx wrangler deploy --config ../wrangler.jsonc`)은 원래 `npx`라 그대로 두었다.

### 로컬 검증

- Cloudflare 빌드 환경 문제라 로컬에서는 재현할 수 없다. 로컬에서 같은 명령(`npx -y pnpm@11.3.0 …`)이 `pnpm`과 같은 결과(`--frozen-lockfile` 통과, build 통과)인지만 확인했다.

### 배포 후 검증

- 실패한 빌드에서 [Retry build] → 새 빌드(`bcf3188f`)가 바뀐 명령으로 설치(415개)·빌드·배포까지 성공했다.
- 그다음 `main` 머지 네 번(#468 `5ba843e`, #470 `63eb0ec`, #473 `820f083`, #474 `efd8074`)은 손대지 않아도 자동으로 빌드·배포됐다(Build history 네 줄 모두 성공 표시).
- 운영 `GET /api/health` 200 `{ ok, db, r2: true }`, 새 코드의 응답 칸(`/api/blogs/:id`의 `contentShare`·`featuredPostIds`)이 바로 보였다.

### 관련

- PR #466(첫 자동 빌드), #467·#468(README 배포 절)

---

## TS-6. 화면 요소가 다른 요소에 덮여 눌리지 않음·화면 밖으로 나감 (유저 시나리오 B)

### 문제

세웅 님 유저 시나리오 B(#447)에서 다섯 곳을 찾았다. 모두 보이는데 실제로 누르면 다른 것이 눌리거나, 화면 밖이라 누를 수 없었다.

| 시나리오 | 화면·폭 | 현상 |
|---|---|---|
| PC 블로그 사이드바 문제 1 | 블로그 홈을 내린 뒤 | 오른쪽 아래 [맨 위로]를 누르면 메시지 창이 열림 |
| PC 블로그 사이드바 문제 3 | 632–715px | 머리말 오른쪽(테마·로그아웃·메뉴)이 화면 밖, 계정 이름이 네 줄로 꺾임 |
| PC 블로그 사이드바 문제 4 | 640px 관리 홈 | "인기글" 칸이 60px로 줄고 "유입 채널" 카드가 제목을 덮음 |
| 스팸 필터 문제 1 | 932–1120px 관리 > 댓글·방명록 설정 | 스팸필터 × 와 [추가]가 옆 칸에 덮여 안 눌림 |
| 홈편집 문제 2 | PC 홈편집 | 계정 메뉴의 [통계]가 "취소·홈편집·적용" 막대 밑에 깔림 |

### 원인

다섯 곳 모두 "자리를 정하는 규칙이 겹침을 막지 않음"이 원인이었다(세웅 님이 `elementFromPoint`로 덮은 요소를 확인).

- **같은 자리·같은 층:** `.bl-floating`([맨 위로])과 `.bl-chat-launcher`(메시지)가 둘 다 `position: fixed`, 오른쪽 아래, `z-index: var(--pe-z-float)`. 나중에 그린 메시지 버튼이 위에 왔다.
- **줄어들지 않는 칸:** flex 안의 `.bp-search`는 `width: 314px`에 `min-width`가 기본값(`auto`, 내용 폭)이라 310px 밑으로 줄지 않았다. 그래서 오른쪽 버튼 묶음을 밀어냈고, `.bl`의 `overflow-x: clip` 때문에 밀어서 볼 수도 없었다.
- **고정 폭 옆 칸:** `.bm-split`은 `grid-template-columns: minmax(0, 1fr) minmax(0, 294px)`라 옆 칸이 먼저 294px를 가져가고, 인기글 칸은 남는 60px. 글 제목은 줄바꿈 없이 넘쳐 옆 카드 밑으로 들어갔다. 한 줄로 쌓는 규칙은 휴대폰(`.is-phone`)에만 있었다.
- **넘치는 grid 칸:** `.bm-filters`는 늘 4칸(`repeat(4, minmax(0, 1fr))`)인데 안의 입력칸·목록이 207px라, 칸이 155px가 되면 넘쳐 옆 칸 목록이 ×·[추가] 위를 덮었다.
- **같은 sticky 층:** 위 막대 `.bp-top`과 홈편집 막대 `.bl-edit-top`이 둘 다 `position: sticky; z-index: 10`. 계정 메뉴(`.bl-menu`)는 위 막대 안에서만 층이 높아서, 뒤에 그려진 홈편집 막대에 덮였다.

### 수정

| 곳 | 바꾼 코드 | 결과 |
|---|---|---|
| `front/src/styles/blog.css` | `.bl:has(.bl-chat-launcher) .bl-floating { bottom: 메시지 버튼 위 }` | 메시지 버튼이 있는 화면에서 [맨 위로]가 그 위에 뜸 |
| `blog.css` | `.bp-search { min-width: 0 }`, `.bp-me > button { white-space: nowrap }` | 검색 칸이 먼저 줄고 계정 이름은 한 줄 |
| `blog-manage.css`, `ui/tokens.css` | `.bm-split`을 flex-wrap으로, 인기글 칸 `flex: 999 1 var(--bm-split-main-min)`(400px) | 인기글 칸이 400px보다 좁아지면 옆 카드가 아래로 |
| `blog-manage.css`, `tokens.css` | `.bm-filters { repeat(auto-fit, minmax(min(100%, var(--bm-filter-min)), 1fr)) }`(220px), `.bm-filter { min-width: 0 }` | 칸이 좁으면 다음 줄로 |
| `blog.css` | `.bp-top:has(.bl-menu) { z-index: var(--pe-z-option) }` | 메뉴가 열려 있는 동안만 위 막대가 홈편집 막대 위. 늘 올리면 스크롤할 때 홈편집 막대가 위 막대 밑으로 숨어서 열린 동안만으로 했다 |

새 폭 값은 토큰(`tokens.css`)에 두었다(하드코딩 금지 테스트 `no-hardcoded.test.ts` 통과).

### 로컬 검증

`wrangler dev` + 빌드한 화면, Playwright로 실제 그 자리에 무엇이 있는지(`elementFromPoint`) 확인했다.

| 확인 | 수정 전(문서) | 수정 후 |
|---|---|---|
| [맨 위로] 가운데 점 | 메시지 버튼 | [맨 위로] |
| 머리말 오른쪽 끝 / 창 폭 (632·685·715px) | 716 / 632 | 612 / 632 · 665 / 685 · 695 / 715 |
| 640px 관리 홈 인기글 칸 폭 | 60px | 344px(옆 카드는 아래) |
| 1024px 스팸필터 4칸의 마지막 버튼 | 옆 칸 목록 | 4칸 모두 자기 버튼(2×2 배치) |
| 홈편집 계정 메뉴 [통계] | 홈편집 막대 | [통계] |

front check·test(297)·build 통과.

### 배포 후 검증

- 운영(`main` `820f083`)에서 로그아웃 상태로 `/blog` 머리말을 다시 쟀다: 632px 612/632, 685px 665/685, 715px 695/715, 1280px 1140/1280으로 모두 화면 안. 625px은 휴대폰 배치라 머리말 막대가 없다.
- 관리·홈편집 화면은 로그인이 필요해 운영에서는 재지 않았다(운영 데이터를 만들지 않기 위해). 같은 코드를 로컬에서 위 표처럼 확인했다.

### 관련

- 이슈 #471, PR #472(`front`) · #473(`main`)
- 시나리오: `docs/scenario_박세웅/scenario(PC 블로그 사이드바).md`, `scenario(스팸 필터와 차단).md`, `scenario(홈편집).md`

---

## TS-7. 저장은 되는데 어디에도 쓰이지 않던 설정 (표시 시간·기본 서체·콘텐츠 공유·CCL·대표글)

### 문제

| 시나리오 | 현상 |
|---|---|
| 관리 블로그 설정 문제 1 | 표시 시간을 UTC로 저장해도 글·목록 시각이 한국 시각 그대로 |
| 서체와 콘텐츠 공유 설정 문제 1 | 기본 서체·크기가 글쓰기에, 오른쪽 버튼 금지·자동 출처·CCL이 글 보기에 반영되지 않음 |
| 서체와 콘텐츠 공유 설정 문제 2 | 설정 > 콘텐츠 공유 CCL "사용" 저장 뒤 관리 > 콘텐츠 설정 "저작물 사용 허가"는 "표시하지 않습니다" |
| 홈편집 문제 1 | [+ 대표글] 탭에 "대표글을 골라 주세요."만 있고 고를 수 없음 |

### 원인

```text
설정 화면 ──PATCH /api/blog/settings──▶ blog_settings.settings(JSON) ✓ 저장됨
                                           │
            읽는 곳 없음 ◀──────────────────┘
  - 시각: blog-view.ts dotDateTime이 new Date().getHours() → 보는 사람 컴퓨터 시간대
  - 서체: 글쓰기 START_LOOK이 "나눔고딕 15" 고정
  - 공유: 글 보기는 작성자의 설정을 받을 길이 없음(GET /api/blog/settings는 내 것만, 공개 프로필에는 없음)
  - CCL: contents.ccl("표시합니다")과 share.ccl("사용")이 서로 다른 칸
  - 대표글: 화면에 탭만 있고 저장할 칸·그릴 코드가 없음
```

### 수정

| 곳 | 바꾼 코드 | 바뀐 흐름 |
|---|---|---|
| `front/src/utils/blog-view.ts` | `setDisplayTimeZone(zone)`, 날짜·시각을 `Intl.DateTimeFormat({ timeZone })`의 부분값으로 | 모든 `dotDate`·`dotDateTime`·`dashDateTime`이 그 시간대 |
| `front/src/utils/post-editor-config.ts` | `setStartFont(font, size)`가 `START_LOOK`을 바꿈 | 새 글·새 블록이 그 서체로 시작 |
| `front/src/utils/blog-settings.ts`, `server-data.ts` | 로그인 때 `loadMySettings()`(GET 한 번), 저장 성공 때 `applyMySettings(patch)` | 첫 화면부터, 저장하면 바로 적용 |
| `backend/src/routes/blog-profile-schema.ts`, `/api/blog-profile.ts` | 공개 프로필에 `contentShare: { noRightClick, source, ccl }` | 글 보기가 작성자 프로필에서 읽음 |
| `front/src/screens/blog-post/index.tsx` | 작성자 프로필을 읽고 `onContextMenu` 막기, `onCopy`에 "출처: 블로그 이름 글 주소" 붙이기, 글 아래 CCL 줄. 내 글에는 막기·출처 안 함 | 작성자 설정대로 |
| `backend/src/routes/blog-settings-schema.ts` `applyPatch` | `share.ccl`이나 `contents.ccl` 중 하나가 오면 둘 다 같은 뜻으로 | CCL이 한 설정 |
| 같은 파일, `/api/blog-settings.ts` | `featured`(내 글 id 0–3개, 같은 글 두 번 400) | 마이그레이션 없이 같은 JSON에 |
| `blog-profile-schema.ts` | 공개 프로필에 `featuredPostIds` | 블로그 홈이 읽음 |
| `front/src/screens/blog-home-edit/index.tsx`, `blog-home/components/blog-sections.tsx` | 대표글 탭에 내 공개 글 체크 목록(3개까지), [적용] 때 `PATCH { featured }`. 블로그 홈 소개 아래 "대표글"(보는 사람이 읽을 수 있는 글만) | 고르고 보임 |

- 표시 시간은 "내가 보는 시각의 기준"으로 적용했다. 남의 블로그 글도 내 설정 시간대로 보인다(설정 문장 "표시 시간은 ○○를 기준으로 설정합니다"와 같은 뜻).

### 로컬 검증

| 확인 | 결과 |
|---|---|
| `display-time-zone.test.ts`: 같은 시각 `07:05Z` | Asia/Seoul `16:05`, UTC `07:05`, 날짜도 바뀜(`20:30Z` → 서울 다음 날 `05:30`), 모르는 시간대는 오류 없이 이 컴퓨터 시간대 |
| `blog-settings-schema.test.ts` | CCL 두 칸 함께 저장 3가지, `featured` 3개까지·중복 400·형식 400·다른 칸 저장 때 그대로 |
| `blog-profile-schema.test.ts` | `contentShare` 기본값·저장값·깨진 JSON |
| 두 계정 Playwright | UTC 저장 뒤 글 시각이 `datetime`의 UTC 시각과 같음, 다른 계정 화면에 CCL 줄, 오른쪽 버튼 `defaultPrevented`, 관리 > 콘텐츠 설정 CCL "표시합니다", 대표글 고른 글이 휴대폰 남의 블로그 홈에 "대표글"로 보임 |

### 배포 후 검증

- 운영 `GET /api/blogs/<공개 블로그 id>` 응답에 `contentShare`와 `featuredPostIds`가 있음을 확인했다(배포 직후, `main` `820f083`).
- 설정을 바꾸는 확인은 운영 데이터를 바꾸므로 하지 않았다. 팀원 시나리오 재확인 때 본다.

### 관련

- 이슈 #471, PR #472 · #473
- 시나리오: `scenario(관리 블로그 설정 나머지 칸).md`, `scenario(서체와 콘텐츠 공유 설정).md`, `scenario(홈편집).md`

---

## TS-8. 댓글·이웃 화면이 서버와 어긋남 (답글·지운 댓글·이웃 수·내 블로그 주소·휴대폰 댓글·스팸 댓글)

### 문제

| 시나리오 | 현상 |
|---|---|
| 댓글과 답글 문제 1 | [답글]로 쓴 글이 첫 댓글 아래가 아니라 "@별명 …" 새 댓글로 맨 아래. 서버에도 `parentId` 없음 |
| 댓글과 답글 문제 2 | 이웃이 지운 댓글이 작성자 화면에서 "작성자 이름 / 삭제된 댓글이에요." |
| 댓글과 답글 문제 3 | 작성자가 `/blog/u/<자기 id>`로 열면 글 0개(같은 블로그 `/blog/me`는 23개) |
| 댓글 모음 문제 1 | 휴대폰 댓글 모음에서 줄을 누르면 주소는 `#comments`인데 글 맨 위만 보임 |
| 이웃 추가와 서로이웃 문제 1 | [이웃추가] 뒤 "0명의 이웃" 그대로, 새로고침해야 1명 |
| 이웃 추가와 서로이웃 문제 3 | 이달의 블로그에서 내 블로그에도 [+이웃추가] |
| 스팸 필터와 차단 문제 2 | 필터에 걸린 댓글이 쓴 사람 화면에서도 바로 사라져 걸린 것을 알 수 있음 |
| 스팸 필터와 차단 문제 3 | 방명록에는 스팸 필터가 안 걸림 |

### 원인

| 문제 | 기존 코드와 데이터 흐름 |
|---|---|
| 답글 | `comment-list/index.tsx`의 `reply(name)`이 입력칸에 `@name `만 넣고, `addComment(postId, text)`는 `parentId` 없이 보냄. 서버 `POST …/comments`는 `parentId`를 받을 수 있었음 |
| 지운 댓글 이름 | 서버는 지운 댓글의 `author`를 `null`로 줌 → `server-data.ts` `toComment`가 `author ? … : ME`로 **보는 사람**을 채움 |
| `/blog/u/내 id` | 화면은 내 글을 작성자 `ME`(`"me"`)로 들고 있음(`screenUser`) → 주소의 실제 id로 고르면 0개 |
| 휴대폰 `#comments` | 휴대폰 글 화면에는 아래 댓글 목록이 없고 댓글은 아래 창으로만 열림. `#comments`로 내려가는 효과가 `if (phone) return`으로 끝남 |
| 이웃 수 | "n명의 이웃"은 `GET /api/blogs/:id`의 `neighborCount`. 이웃추가는 이웃 목록·피드만 다시 읽고 프로필은 안 읽음 |
| 내 블로그 [이웃추가] | `monthly-blog.tsx`가 내 블로그인지 보지 않고 버튼을 그림(서버는 나를 이웃으로 추가하는 것을 막음) |
| 스팸 댓글 | 서버는 걸린 댓글도 201로 답하고(쓴 사람이 모르게) 휴지통에 둠 → 화면은 저장 뒤 목록을 다시 읽는데 목록에는 휴지통 댓글이 없음 |
| 방명록 | `guestbook.ts` 쓰기는 쓰기 권한만 보고 `caughtBy`(스팸 필터)를 안 부름 |

### 수정

| 곳 | 바꾼 코드 |
|---|---|
| `comment-list/index.tsx`, `comment-item.tsx` | [답글]이 그 댓글 id를 기억(`replyTo`)해 `addComment(postId, text, replyTo.id)`, 입력칸 위 "○○님에게 답글 [취소]". 답글·지운 댓글에는 [답글] 없음 |
| `server-data.ts` `toComment`, `comment-item.tsx` | 작성자 없으면 `userId: ""` → 이름·사진·메뉴 없이 "삭제된 댓글이에요."와 시각만 |
| `screens/blog/index.tsx` | 주소의 블로그 주인 id를 `screenUser()`로 바꿔 내 id면 `ME`로(`/blog/me`와 같은 화면) |
| `blog-post/index.tsx` | 휴대폰에서 `#comments`면 `setSheet({ kind: "comments" })`로 댓글 창(의존성은 바뀌지 않는 `setSheet`만, 창을 닫은 뒤 다시 열리지 않게) |
| `server-data.ts` `setNeighbor` | 성공 뒤 `loadProfile(userId)`도 함께 |
| `monthly-blog.tsx` | `id !== ME`일 때만 이웃 버튼 |
| `server-data.ts` `addComment` | 응답(서버가 만든 댓글)이 다시 읽은 목록에 없으면 이번 화면에만 넣어 둠. 다시 읽으면 사라짐(서버 약속 그대로) |
| `backend/src/routes/guestbook.ts` | 같은 `caughtBy`로 검사, 걸리면 `deleted_at`·`deleted_by = 주인`으로 넣어 주인의 방명록 휴지통에. 쓴 사람은 같은 응답 |

### 로컬 검증

두 계정(PC 1280 작성자, 휴대폰 375 이웃) Playwright로 시나리오 순서를 그대로 했다.

| 확인 | 결과 |
|---|---|
| 휴대폰 커버 [이웃추가] | "0명의 이웃" → 누르자 "1명의 이웃" |
| `/blog/monthly`를 주소로 바로 | 내 블로그 버튼 없음, 이웃인 블로그 "이웃" (문제 2는 지금 코드에서 재현 안 됨) |
| [답글] → 등록 | 서버 목록에서 그 댓글의 `replies`에 들어감, 답글에 [답글] 없음 |
| 이웃이 댓글을 지움 → 작성자 화면 | `.is-gone` 한 줄, 작성자 이름 없음 |
| `/blog/u/<작성자 id>` | 글 2개 모두 보임 |
| 휴대폰 `/blog/p/<id>#comments` | 댓글 창(입력칸) 열림 |
| 본문 필터 "광고" + 이웃이 "광고 댓글" | 이웃 화면에 그 댓글 남음 |
| 이웃이 "광고 방명록" | 응답 201, 작성자 방명록 목록에 없음(휴지통) |

backend test 593, front test 297 통과.

### 배포 후 검증

- 운영 배포(`main` `820f083`) 뒤 로그아웃 상태 화면과 API로 확인할 수 있는 것만 봤다(`/api/health`, 새 응답 칸). 댓글·이웃은 운영 데이터를 만들어야 해서 팀원 시나리오 재확인 때 본다.

### 관련

- 이슈 #471, PR #472 · #473
- 시나리오: `scenario(댓글과 답글).md`, `scenario(댓글 모음과 댓글 관리).md`, `scenario(이웃 추가와 서로이웃).md`, `scenario(스팸 필터와 차단).md`

---

## TS-9. 서버 요청이 막히면(429) 내 블로그에 없는 글·가짜 숫자가 보임

### 문제

- 어디서: 로그인 상태 `/blog/me` 사이드바·글 목록(세웅 님 시나리오 PC 블로그 사이드바 문제 2).
- 현상: 메뉴를 빠르게 옮겨 다닌 뒤 `/blog/me`를 열자 전체 382 · 오늘 28 · 어제 23, 분류 "게시판·여행·일상·개발", "바다가 보이는 작은 마을에서 보낸 주말" 같은 없는 글이 보였다. 그때 `/api/blogs/…/posts`·`/api/stats/summary`가 429.

### 원인

```text
loadSession()
 ├─ loadMyPosts(): 실패(429) → return   ← 연습용 dummy/blog.ts의 내 글이 그대로 남음
 ├─ loadStats():   실패(429) → return   ← DAILY_VIEWS(가짜 방문 수)가 그대로
 └─ loadCategories(): 실패 → return     ← CATEGORIES.me = ["게시판", "여행", "일상", "개발"] 그대로
```

연습용 데이터는 vite 개발 모드에서 화면을 그리려고 둔 것인데, 서버 로그인에서는 "서버에서 읽어 오면 바꿔 끼운다"는 방식이라 읽기가 실패하면 그대로 보였다.

### 수정

| 곳 | 바꾼 코드 | 바뀐 흐름 |
|---|---|---|
| `server-data.ts` `dropMyStandIns()` | 로그인 확인 직후, 읽기 전에 내 연습용 글·방문 수·유입·분류를 비움 | 실패해도 빈 블로그(가짜 없음) |
| `server-data.ts` `retrying()` | 내 글 목록·통계 요약·카테고리는 실패하면 1.5초·3초 뒤 두 번 더 | 잠깐 막힌 429는 다시 읽혀 채워짐 |

### 로컬 검증

- 새 계정으로 로그인한 뒤 `/blog/me`를 0.5초마다 12번(6초) 읽어, 연습용 글 제목("바다가 보이는 작은 마을", "꽃시장 다녀온 날")과 분류 "게시판"이 한 번도 나오지 않음을 확인했다(전에는 서버 글이 오기 전까지 보였음).
- front test 297 통과(연습용 데이터를 쓰는 vite 개발 모드 테스트는 그대로).

### 배포 후 검증

- 운영에서 429를 일부러 만들지는 않았다(운영 속도 제한을 건드리지 않기 위해). 코드 경로가 로그인 직후 무조건 비우는 방식이라 429 여부와 상관없이 가짜 데이터가 남지 않는다.

### 관련

- 이슈 #471, PR #472 · #473

---

## TS-10. 글 휴지통·공지/페이지/서식·중복 발행이 약속과 다름 (유저 시나리오 A 후보)

### 문제

민성 님 유저 시나리오 A(#425) 문서의 "코드로 미리 찾은 후보" 세 개를 로컬에서 재현했다.

| 시나리오 | 현상 |
|---|---|
| 글 삭제와 휴지통 | 약관 제9조는 "지운 글 30일 보관·그 안에 복구·지나면 자동 완전 삭제"인데, 지우면 `deleted_at`만 남고 휴지통 화면·복구 API·삭제 작업이 없음 |
| 공지·페이지·서식 | 관리에서 [공지 쓰기]·[페이지 쓰기]·[서식 쓰기](`/blog/write?type=…`)로 써도 모두 일반 글로 발행. 공지 관리·페이지 관리·서식 관리 목록에 안 들어감 |
| 글쓰기 기본 발행 | [발행]을 응답 전에 한 번 더 누르면 새 글이 두 개 |

### 원인

- 휴지통: `DELETE /api/posts`는 `deleted_at`만 적음. 읽는 API·화면·예약 작업이 없었다.
- 종류: 글쓰기 화면은 주소의 `edit`만 읽고 `type`은 읽지 않았다. 첫 저장 `POST /api/posts/drafts`에 `kind`를 안 보내 서버 기본값 `post`, 공지 표시(`isNotice`)도 안 보냄.
- 중복: [발행]은 임시저장이 없으면 `POST /api/posts/drafts`로 새 초안을 만들고 발행한다. 요청마다 새 `Idempotency-Key`라 두 번째 클릭도 새 초안을 만들었다.

### 수정

| 곳 | 바꾼 코드 |
|---|---|
| `backend/src/routes/post-trash.ts`(새), `post-trash-schema.ts`(새), `app.ts` | `GET /api/manage/trash?page=&q=`(지운 글·공지·페이지, 완전 삭제될 때 `purgeAt`), `POST /api/manage/trash/restore { ids }`(하나라도 내 휴지통 글이 아니면 아무것도 안 바꾸고 404) |
| 같은 파일 `purgeOldTrash`, `scheduled.ts` | 1시간마다 지운 지 30일 지난 글 50개씩: 댓글 공감·댓글·태그·사진 연결·공감·읽음·이력·예약 취소·북마크·알림 줄, 그리고 글. 모든 문장이 "아직 휴지통이고 30일 지남"을 다시 확인(한 batch = 한 트랜잭션)해서 사이에 복구된 글은 남음. 사진·파일 R2는 기존 media-cleanup이 지움 |
| `front/src/screens/blog-manage/components/manage-post-trash.tsx`(새) 등 | 관리 > 콘텐츠 > 글 휴지통(`/blog/manage/posts/trash`): 종류·지운 때·완전 삭제 때, 골라서 [복구] |
| `front/src/utils/drafts.ts`, `server-data.ts`, `post-editor/index.tsx` | `?type=`을 읽어 첫 저장에 `kind`(page·template), 공지는 `isNotice: true`로 발행, 페이지는 카테고리·태그 없이. 서식은 [발행]을 누르면 저장만 하고 서식 관리로 |
| `post-editor/index.tsx` | `publishing` ref: 보내는 중이면 다시 눌러도 "발행하는 중이에요…"만 |

### 로컬 검증

| 확인 | 결과 |
|---|---|
| 글 지우기 → 관리 > 글 휴지통 | 그 글이 보임, 골라 [복구] → `GET /api/posts/:id` 200 |
| `post-trash.test.ts` | 30일, `purgeAt` = 지운 때 + 30일, 1시간 작업의 기준 시각 |
| `/blog/write?type=notice`·`template`·`page`로 써서 [발행] | 공지 관리·서식 관리·페이지 관리에 각각 들어감, 서식은 서식 관리 화면으로 이동 |
| front check·test(297)·build, backend check·test(593) | 통과 |

### 배포 후 검증

- 운영 `GET /api/manage/trash` 로그인 없이 401(새 주소가 있음, 전에는 404).
- 완전 삭제 작업은 30일 지난 휴지통 글이 있어야 실제로 지운다. 배포 뒤 1시간 작업 기록(Workers 로그 `post trash: purged n posts`)으로 확인한다.

### 관련

- 이슈 #471, PR #472 · #473
- 시나리오: `docs/scenario_정민성/scenario(글 삭제와 휴지통).md`, `scenario(공지·페이지·서식).md`, `scenario(글쓰기 기본 발행).md`

---

## 아직 고치지 않은 문제

| 발견일 | 문제 | 확인 내용 |
|---|---|---|
| – | 없음 (2026-12-12에 적었던 front 테스트 28개 실패는 TS-2로 해결) | – |

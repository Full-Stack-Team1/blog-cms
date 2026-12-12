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

## 아직 고치지 않은 문제

| 발견일 | 문제 | 확인 내용 |
|---|---|---|
| – | 없음 (2026-12-12에 적었던 front 테스트 28개 실패는 TS-2로 해결) | – |

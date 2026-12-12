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

## 아직 고치지 않은 문제

| 발견일 | 문제 | 확인 내용 |
|---|---|---|
| 2026-12-12 | `/front`의 `pnpm run test`에서 28개 실패 | `test/login.test.tsx` 23개, `test/operator.test.ts` 4개, `test/site-settings.test.ts` 1개. `origin/front`(`4fd3f36`)에서도 같은 28개가 실패한다. 화면 코드가 바뀐 뒤 테스트가 따라오지 못한 것으로 보이며 원인은 아직 보지 않았다 |

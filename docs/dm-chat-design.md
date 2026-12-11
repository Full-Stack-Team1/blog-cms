# 회원 간 1:1 대화(DM) 설계서

> ## 먼저 지킬 것: 가져온 코드 바꾸기 규칙 (팀장 2026-12-09, 이 문서의 다른 내용보다 우선)
>
> 이 기능의 화면·코드는 다른 곳에서 가져온 코드를 바탕으로 블로그에 맞게 바꾼다. 바꾸는 동안 아래를 지킨다.
>
> 1. **가져온 코드는 바꾸는 동안 지우지 않는다.** 화면 구조·페이지·동작을 그대로 두고, 블로그에 맞게 바꿀 부분만 바꾼다.
> 2. **주석 표시 두 가지를 반드시 남긴다.**
>    - `// [원본] 원래 기능: …` — 가져온 그대로 두고 아직 안 바꾼 코드. 원래 무슨 기능이었는지 적는다.
>    - `// [바뀜] 원래: … → 블로그: …` — 블로그에 맞게 바꾼 코드. 원래 기능과 어떻게 바꿨는지(쓰는 API 포함) 적는다.
>    - 함수·부품·파일 단위로 붙인다. 한 파일 안에서 일부만 바꿨으면 바꾼 곳마다 `[바뀜]`, 나머지는 `[원본]`.
>    - 출처(가져온 프로젝트 이름)는 주석·문서·커밋·PR 어디에도 적지 않는다. 표시는 `[원본]`·`[바뀜]`만 쓴다.
> 3. **필요 없는 코드는 숨기지 않고 나중에 지운다.** 블로그에 짝이 없는 기능은 바꾸지 않고 `[원본]`으로 둔다.
>    이 문서에서 화면 일부를 "**숨김**"이라고 적은 곳(운영자가 글을 숨기는 기능 "운영자 숨김"과는 다름)도 같은 뜻이다: 지금은 `[원본]`으로 두고 정리 때 지운다.
> 4. **정리(바꾸기가 다 끝난 뒤):**
>    1. `grep -rn "\[원본\]"`으로 나온 코드(바꾸지 않은 코드)를 전부 지운다. 안 쓰게 된 부품·타입·파일도 같이 지운다.
>    2. `[바뀜]` 주석을 전부 지우고, 그 자리에 **블로그에서 이 코드가 어떻게 동작하는지**만 새 주석으로 적는다(원래 기능 이야기는 남기지 않는다).
>    3. 정리가 끝나면 `[원본]`·`[바뀜]`이 저장소에 하나도 없어야 한다.
> 5. 화면·기능은 앞으로도 계속 바뀐다. 바뀌면 바뀐 대로 이 문서와 코드를 고친다.

작성: 2026-12-08 · 상태: 기본값·신고 기능 확정, 지금 할 수 있는 범위 구현 끝(2026-12-08, 커밋 전 — 9장) · 대상 브랜치: 미정(이슈 먼저)

## 0. 한 줄 요약

로그인한 회원끼리 실시간으로 1:1 대화를 한다. 글 아래 **종이비행기** 버튼을 누르면 그 글의 작성자와 대화가 열리고,
글 카드가 대화 맨 위에 붙은 뒤 내가 쓴 메시지가 그 아래로 이어진다. 화면 어디서든 플로팅 버튼으로 대화 목록을 연다.
운영자는 모든 대화를 열람·차단·삭제할 수 있다.

---

## 1. 확정된 요구사항 (팀장 결정 2026-12-08)

| # | 내용 |
|---|---|
| R1 | 대화 상대: **로그인 회원 누구나** 누구에게나. 원치 않으면 상대를 차단한다. |
| R2 | 글 아래 버튼 줄: 지금의 종이비행기(공유) 아이콘을 **다른 공유 아이콘**으로 바꾸고, 그 옆에 **종이비행기(메시지 보내기)** 버튼을 새로 둔다. |
| R3 | 특정 글에서 종이비행기 → 받는 사람은 **그 글의 작성자**. 대화창에 글 카드가 먼저 보이고, 내가 보낸 메시지는 카드 아래로 쌓인다. |
| R4 | 특정 글 없이 대화를 시작할 때는 **받는 사람을 내가 고른다**(검색·이웃·최근 대화 상대). |
| R5 | 글 카드 모양: ① 작성자 프로필 사진 + 닉네임 / 구분선 / ② **글 대표 사진** / 구분선 / ③ 본문 앞부분, 일정 길이를 넘으면 `…` 으로 자름. 대표 사진이 없으면 ②를 뺀다. |
| R6 | 데스크톱: 화면 오른쪽 흰 여백에 **플로팅 버튼**. 누르면 애니메이션으로 **세로 직사각형 대화 상자**가 펼쳐진다. 어느 화면에서든 뜬다. |
| R7 | 휴대폰: 플로팅 버튼 대신 **하단 탭의 알림(종) 자리를 종이비행기 탭**으로 바꾼다. 누르면 **전체 화면 대화 목록**(인스타 DM 목록처럼)이 나온다. 안 읽은 수 배지는 이 탭 아이콘에 단다. (2026-12-08 변경: 처음엔 '내 프로필' 위 플로팅 버튼이었음) |
| R7-1 | 휴대폰 알림(종) 버튼은 **위쪽 머리줄의 테마 토글과 로그아웃 사이**(로그아웃 바로 왼쪽)로 옮긴다. 누르면 지금과 똑같이 알림 화면(`/blog/notice`)으로 간다. 화면은 그대로, 버튼 위치만 이동. |
| R8 | 대화 상자 첫 화면은 **카카오톡식 대화 목록**(상대 사진·닉네임·마지막 메시지·시각·안 읽은 수). |
| R9 | 상자를 접고 있을 때 메시지가 오면 플로팅 버튼 위에 **안 읽은 메시지 수** 배지. |
| R10 | 실시간 서버는 **Cloudflare Workers 유료 플랜** 기준으로 새로 짠다(Durable Objects). |
| R11 | 운영자: **모든 대화 열람**, 차단·차단 해제, 완전 삭제. 열람·조치는 모두 기록이 남는다. |
| R12 | **신고는 글 · 댓글 · 대화 공용**이다(2026-12-07 운영자 화면 정리에서 신고 = 글·댓글 신고 처리, 여기에 대화방·대화 메시지를 더함). 신고 테이블·API·운영자 신고 화면은 **하나**이고 대상 종류로 나눈다. 운영자 화면의 기존 기능('조치 대상' 탭, 신고됨·차단됨·삭제됨 배지, 신고 목록·상세, 기각/조치)은 빼지 않고 그대로 쓴다. |

## 2. 기본값 (팀장 확인 2026-12-08: 그대로 확정)

| # | 기본값 | 이유 |
|---|---|---|
| D1 | 두 사람 사이 대화방은 **하나**. 글에서 열든 그냥 열든 같은 방에 쌓인다(인스타 DM과 같음). | 같은 사람과 방이 여러 개면 목록이 지저분해진다. |
| D2 | 종이비행기를 누르면 글 카드는 입력창 위에 **'보낼 글'로 미리 떠 있고**, 내가 첫 메시지를 보낼 때 **카드 → 메시지 순서로 함께 전송**된다. 아무것도 안 보내고 닫으면 아무것도 안 간다. | 잘못 누른 것만으로 상대에게 카드가 가지 않게. |
| D3 | 내 글에는 종이비행기 버튼을 **숨긴다**(나에게 보낼 수 없음). | R3에 따라 받는 사람이 나 자신이 된다. |
| D4 | 글 카드 본문 미리보기는 **3줄**에서 자르고 `…`. 카드를 누르면 그 글로 이동한다. | 3번째 사진 비율. |
| D5 | 글이 지워졌거나 비공개로 바뀌면 카드는 "볼 수 없는 글이에요"로 바뀐다(카드 내용은 보낼 때 복사해 두지 않고 매번 글에서 읽는다). | 지운 글 내용이 대화에 남지 않게. |
| D6 | 이번 범위는 **글자 + 글 카드**만. 사진·파일 첨부, 연락처, 음성은 다음 단계. | 처음부터 넓히지 않는다. |
| D7 | 메시지 길이 **1000자**, 보내기 제한 **1분에 10개**. | 도배 방지. |
| D8 | '대화방 나가기' = **내 목록에서만 숨김**. 상대가 새 메시지를 보내면 다시 나타난다. 지난 대화는 그대로. | 한쪽이 나가도 상대 기록은 지켜진다. |
| D9 | 안 읽은 수 배지는 **9개 넘으면 `9+`**. | 두 자리면 동그란 버튼 밖으로 삐져나온다. |
| D10 | 플로팅 버튼을 **숨기는 곳**: 운영자 화면(`/moderator`), 로그인·회원가입 화면, 글쓰기 화면, 비로그인 상태. | 입력창·인증 카드를 가리지 않게. |
| D11 | 입력 중 표시("입력 중…")와 읽음 표시(내 마지막 메시지 아래 "읽음")를 넣는다. | 실시간 서버가 있으니 거의 공짜. |
| D12 | 신고 사유(블로그 기준, 2026-12-08 확정): **스팸·광고 / 욕설·괴롭힘 / 음란·선정적 내용 / 개인정보 노출 / 저작권 침해 / 불법 정보 / 기타**(기타는 설명 필수). 같은 사람이 같은 대상을 처리 전에 두 번 신고하면 한 건으로 친다. 신고해도 상대에게 알리지 않는다. | 블로그에 맞는 사유만 둔다. 같은 신고가 쌓여 목록을 덮지 않게. |

---

## 3. 화면 설계 (프론트, `front/src`)

### 3-1. 파일 구성 (새로 만드는 것)

```
front/src/
  contexts/chat-context.tsx          대화 상자 열림/닫힘, 현재 보기, '보낼 글' 상태. 앱 최상단에 한 번.
  components/chat/
    chat-launcher.tsx                플로팅 버튼 + 안 읽은 수 배지(D9). 위치는 데스크톱/휴대폰 분기.
    chat-panel.tsx                   펼쳐지는 상자(데스크톱 세로 상자 / 휴대폰 전체 화면) + 보기 전환.
    chat-room-list.tsx               대화 목록(R8).
    chat-room.tsx                    대화방: 머리줄, 메시지 목록, 입력창.
    chat-new.tsx                     받는 사람 고르기(R4): 검색칸 + 최근 대화 상대 + 이웃 목록.
    chat-message-bubble.tsx          말풍선 하나(내 것 오른쪽, 상대 왼쪽).
    post-share-card.tsx              글 카드(R5).
  hooks/
    use-chat-socket.ts               실시간 연결 하나를 앱 전체가 같이 씀. 끊기면 다시 붙음.
    use-chat-unread.ts               안 읽은 수 합계(배지용).
    use-chat-message-scroll.ts       메시지 영역 스크롤(새 메시지 따라 내리기, 위로 읽는 중엔 자리 지킴).
    use-older-chat-messages.ts       위로 올리면 이전 메시지 더 불러오기.
  utils/chat-grouping.ts             말풍선 묶기·날짜 칩·시각 표시 계산(순수 함수, 테스트 대상).
  api/chat.ts                        REST 호출 함수(4장 API 그대로).
```

고치는 것:

| 파일 | 변경 |
|---|---|
| `components/blog/post-actions.tsx` | 공유 버튼 아이콘 `Send` → `Share2`(lucide). 그 옆에 `Send`(종이비행기) 버튼 추가, `aria-label="메시지 보내기"`. 누르면 `chat.openWithPost(post)`. 비로그인이면 로그인 화면으로, 내 글이면 버튼 없음(D3). |
| `app.tsx` (또는 블로그 레이아웃) | `<ChatProvider>`로 감싸고 `<ChatLauncher/>` 한 번 둠. |
| `screens/blog/components/blog-bottom-tabs.tsx` | 4번째 탭 `Bell`(→ `/blog/notice`)을 `Send`(종이비행기, `aria-label="메시지"`)로 바꿈. 누르면 `chat.open()` → 전체 화면 대화 목록. 빨간 점 대신 안 읽은 수 배지(D9). 대화 화면이 열려 있으면 굵은 선(`STROKE_ON`). |
| 휴대폰 위쪽 머리줄(테마·로그아웃 버튼 있는 곳) | 테마 토글과 로그아웃 사이에 `Bell` 버튼 추가(→ `/blog/notice`, 새 알림 빨간 점 그대로). 데스크톱 머리줄은 이미 종이 있으므로 휴대폰 크기에서만 보이게. 375px 폭에서 머리줄이 넘치지 않는지 확인. |
| `ui/tokens.css`, `ui/theme.ts` | 상자 폭·높이·배지 크기·애니메이션 시간 토큰 추가(숫자 px 직접 쓰기 금지 테스트 때문). |

### 3-2. 재사용하는 코드와 고치는 점

| 새 파일 | 가져와 쓰는 코드 | 고칠 점 |
|---|---|---|
| `chat-launcher.tsx` | 문의 위젯의 런처 부분: `BADGE_CAP = 9`, 배지를 버튼 모서리에 `absolute -top-2 -right-2`로 얹는 방식, `open ? 3초 : 30초` 다시 불러오기, 숨김 판정(`hidden = 운영자 경로 ‖ 인증 화면 ‖ …`) 구조, 마운트 뒤에만 그리기(로그인 화면에서 한 프레임 비치는 문제 방지). | 문의(운영자 상대) → 회원 대화로 바꿈. 비회원 쿠키 발급·FAQ 홈 탭·운영자 계정 숨김 로직은 버림. 위치를 데스크톱 오른쪽 여백 / 휴대폰 '내 프로필' 위로 바꿈. 폴링은 실시간 연결이 끊겼을 때만. |
| `chat-panel.tsx` | 문의 위젯의 보기 전환(`view: list | room | new`), 패널 크기 `h-[70dvh] max-h-[34rem] w-80` 구조. | 홈·탭바 삭제. 열림 애니메이션 추가(3-4). 휴대폰은 전체 화면. |
| `chat-room-list.tsx` | 문의 위젯 메시지 목록(방 요약 타입 `{ id, lastMessageAt, lastMessagePreview, unreadCount }`, 빈 목록 문구). | 각 줄에 상대 프로필 사진·닉네임 추가, 시각을 오른쪽 위, 안 읽은 수를 오른쪽 아래 빨간 동그라미로(카카오톡 모양). '종료' 배지는 버림. 맨 위 '새 대화' 버튼 → `chat-new`. |
| `chat-room.tsx` | 문의 위젯 대화 보기: 뒤로·닫기 머리줄, 말풍선 좌우 정렬, 입력창(Enter 보내기 + **한글 조합 중 Enter는 무시**: `event.nativeEvent.isComposing`), 1000자 제한, 안 읽은 게 있으면 들어올 때 읽음 처리. | 머리줄 가운데에 상대 사진+닉네임. 3초 폴링 대신 실시간 이벤트. '종료됨' 분기 버리고 '차단됨'(내가 차단 / 상대가 차단 / 운영자 차단) 분기로. 맨 위 '보낼 글' 미리보기(D2). |
| `utils/chat-grouping.ts` | `annotateChatMessages`, `formatChatDateLabel`, `formatChatTimeLabel` 그대로(같은 사람이 같은 분에 보낸 건 한 묶음, 날짜 바뀌면 날짜 칩, 묶음 첫 줄에 사진, 끝 줄에 시각). | 카드로 그리는 종류를 `contact_request` → `post`로 바꿈(글 카드는 앞뒤 묶음을 끊는다). |
| `use-chat-message-scroll.ts` | `useChatMessageScroll` 그대로. | 없음. |
| `use-older-chat-messages.ts` | `useOlderChatMessages` 그대로(앞쪽 페이지 붙이기 전 스크롤 기준점 잡기). | 호출 함수만 우리 API로. |
| `use-chat-unread.ts` | `useUnreadMessageCount`(새 메시지·읽음 신호가 오면 서버 숫자를 다시 받아 중복 증감 방지). | 소켓 이벤트 이름만 바꿈. |
| `use-chat-socket.ts` | 소켓 하나를 모듈에서 한 번만 만들고 같이 쓰는 방식, 방 입장 후 일정 시간 뒤 나가기(`scheduleLeave`), 입력 중 보내기. | socket.io 대신 **브라우저 기본 WebSocket**(서버가 Durable Object라서). 끊기면 1·2·4·8초…최대 30초 간격으로 다시 붙고, 다시 붙으면 목록·열린 방을 새로 받음. |
| `post-share-card.tsx` | 없음(새로 만듦). | 3-3 참고. |
| `chat-new.tsx` | 없음(새로 만듦). | 검색칸(닉네임·아이디), 그 아래 최근 대화 상대, 이웃 목록. 고르면 방 열기(4장 `POST /api/dm/rooms`). |

규칙: 브라우저 저장소(localStorage·sessionStorage·쿠키 직접 쓰기) 사용 금지 — 쓰다 만 메시지·열림 상태는 메모리에만 둔다(공동개발규칙 6).
색·크기는 토큰만 쓴다(숫자 px·#색 금지 테스트).

### 3-3. 글 카드 (`post-share-card.tsx`)

```
┌───────────────────────────────┐
│ (●) 서연의 부엌                │  ① 작성자 프로필 사진 + 닉네임
├───────────────────────────────┤
│                               │
│        [ 글 대표 사진 ]         │  ② 대표 사진(없으면 이 칸 없음), 4:5 비율로 잘라 채움
│                               │
├───────────────────────────────┤
│ 10분 만에 만드는 한 그릇 비빔밥  │  ③ 제목(굵게 1줄)
│ 오랜만에 시간을 내서 다녀왔다.   │     본문 앞부분 3줄, 넘치면 …(line-clamp)
│ 생각보다 사람이 많지 않아서 …   │
└───────────────────────────────┘
```

- 폭은 말풍선 최대 폭(상자 폭의 80%)과 같다. 모서리 둥글게, 테두리 1줄.
- 누르면 그 글로 이동(데스크톱은 상자 열린 채로, 휴대폰은 상자를 닫고 이동).
- 볼 수 없게 된 글(D5): 같은 틀에 "볼 수 없는 글이에요" 한 줄.
- 내가 보낸 카드는 오른쪽, 받은 카드는 왼쪽(말풍선과 같은 정렬).

### 3-4. 펼치기 애니메이션

- 데스크톱: 상자는 플로팅 버튼 바로 위, 오른쪽 아래 모서리를 기준점(`transform-origin: bottom right`)으로
  `scale(0.6)·투명` → `scale(1)·불투명`, 0.2초 `ease-out`. 닫을 때 반대로.
- 휴대폰: 탭을 누르면 다른 탭처럼 화면이 바로 대화 목록으로 바뀐다(애니메이션 없음). 방에 들어갈 때만 오른쪽에서 밀려 들어오기 0.2초.
- `prefers-reduced-motion`이면 애니메이션 없이 바로.
- 바깥을 눌러도 닫히지 않는다(메시지 쓰다 날아가지 않게). 닫기는 X 버튼·Esc·플로팅 버튼 다시 누르기.

### 3-5. 휴대폰에서 여는 곳

- 휴대폰에는 플로팅 버튼을 **두지 않는다**. 하단 탭의 종이비행기(R7)가 입구다.
- 전체 화면 대화 목록 모양(인스타 DM 목록 참고): 맨 위 제목 "메시지" + 오른쪽 새 대화(연필) 버튼 → 검색칸 → 목록
  (줄마다 동그란 프로필 사진, 닉네임, 그 아래 "마지막 메시지 · 시각" 또는 "○시간 전에 읽음/보냄", 안 읽었으면 굵게 + 오른쪽 강조색(초록) 점).
  하단 탭은 그대로 보이고, 방에 들어가면 하단 탭을 숨기고 입력창을 맨 아래에 둔다.
- 하단 탭이 없는 화면(글쓰기 등)에서는 대화를 열지 않는다.
- **만든 것(2026-12-08, 커밋 전, 가짜 데이터):** 주소 `/blog/messages` → `screens/blog-messages/index.tsx`가 목록(`chat-room-list.tsx`의 인스타 모양)을 감싸고,
  줄을 누르면 같은 주소에서 방(`chat-room.tsx`)이 오른쪽에서 밀려 들어오며 아래 탭이 숨는다. 연필은 `chat-new.tsx`. 하단 탭 배지·위 막대 종(R7-1)·온보딩 ③도 맞춰 두었다.

---

## 4. 서버 설계 (`backend/`)

### 4-1. 테이블 (D1, 새 마이그레이션 `0023_dm.sql`, 신고는 `0024_reports.sql` — 최성원 번호 0020번대)

```sql
-- 두 사람 사이 방은 하나(D1). user_a_id < user_b_id 로 정렬해 저장한다.
CREATE TABLE dm_rooms (
  id TEXT PRIMARY KEY,
  user_a_id TEXT NOT NULL,
  user_b_id TEXT NOT NULL,
  last_message_at TEXT,                       -- 목록 정렬
  last_message_preview TEXT NOT NULL DEFAULT '' CHECK (length(last_message_preview) <= 100),
  a_hidden_at TEXT,                           -- D8: A가 목록에서 숨긴 시각(새 메시지가 오면 NULL로)
  b_hidden_at TEXT,
  a_last_read_at TEXT,                        -- 읽음 기준선(이 시각 이전 메시지는 읽음)
  b_last_read_at TEXT,
  admin_blocked INTEGER NOT NULL DEFAULT 0 CHECK (admin_blocked IN (0,1)),  -- R11 운영자 차단
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX dm_rooms_a_last ON dm_rooms (user_a_id, last_message_at);
CREATE INDEX dm_rooms_b_last ON dm_rooms (user_b_id, last_message_at);

CREATE TABLE dm_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES dm_rooms (id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text','post')),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
  post_id TEXT,                               -- kind='post'일 때만
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((kind = 'post') = (post_id IS NOT NULL)),
  CHECK (kind = 'post' OR length(body) >= 1)
);
CREATE INDEX dm_messages_room_created ON dm_messages (room_id, created_at, id);

-- 회원 차단(R1). 한쪽이라도 막으면 그 방에 서로 못 보낸다.
CREATE TABLE user_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- 신고(R12): 글·댓글·대화 공용 테이블 하나. 대화 기능에서 처음 만들고, 글·댓글 신고도 같은 테이블을 쓴다.
-- 대상이 지워져도 신고 기록은 남도록 FK를 걸지 않는다.
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('post','comment','dm_room','dm_message')),
  target_id TEXT NOT NULL,                    -- 글 id / 댓글 id / 대화방 id / 메시지 id
  room_id TEXT,                               -- 대화 신고일 때만: 메시지가 속한 방(운영자 대화 화면 '신고됨' 배지용)
  reason TEXT NOT NULL CHECK (reason IN ('spam','abuse','sexual','privacy','copyright','illegal','other')),
  detail TEXT CHECK (detail IS NULL OR length(detail) <= 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','dismissed','resolved')),
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((target_type IN ('dm_room','dm_message')) = (room_id IS NOT NULL)),
  CHECK (reason <> 'other' OR (detail IS NOT NULL AND length(detail) >= 2))   -- 기타는 설명 필수(NULL이면 CHECK가 통과해 버리므로 IS NOT NULL을 같이 씀)
);
CREATE INDEX reports_status ON reports (status, created_at);
CREATE INDEX reports_room ON reports (room_id) WHERE room_id IS NOT NULL;
-- D12: 처리 전 같은 사람·같은 대상 중복 신고 막기
CREATE UNIQUE INDEX reports_once ON reports (reporter_id, target_type, target_id) WHERE status = 'pending';

-- 운영자 열람·조치 기록(R11). 지운 방의 기록도 남아야 하므로 FK를 걸지 않는다.
CREATE TABLE dm_admin_log (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view','block','unblock','delete','report_dismiss','report_act')),
  reason TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 2 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX dm_admin_log_room ON dm_admin_log (room_id, created_at);
```

안 읽은 수 = 그 방에서 **상대가 보낸** 메시지 중 `created_at > 내 last_read_at` 인 개수.
메시지마다 읽음 행을 쌓지 않고 방마다 기준 시각 하나만 둔다(D1 쓰기 줄이기).

### 4-2. REST API (Express, `backend/src/routes/dm.ts`, 모두 로그인 필요)

쓰기 요청은 기존 규칙대로 `Idempotency-Key` 헤더를 받고(`idempotency_keys` 테이블), 응답 모양은 공통 응답 형식을 따른다.
요청·응답·실시간 이벤트 타입은 `/api/dm.ts`에 타입만 두고 프론트·백엔드가 같이 가져다 쓴다(규칙: `/api`에는 타입만).
화면·버튼 동작은 구현 전에 `front/button_action.md`에 적는다.

| 메서드·주소 | 하는 일 | 주요 오류 |
|---|---|---|
| `GET /api/dm/rooms?cursor=` | 내 대화 목록(숨긴 방 제외), 20개씩. 각 줄: 방 id, 상대 `{id, nickname, avatarUrl}`, 마지막 메시지 미리보기·시각, 안 읽은 수. | |
| `GET /api/dm/unread` | 안 읽은 메시지 합계(배지). | |
| `POST /api/dm/rooms` `{ targetUserId }` | 상대와의 방을 찾거나 만든다(D1). 숨겨 둔 방이면 다시 보이게. | 400 나 자신 · 404 없는 회원 |
| `GET /api/dm/rooms/:id/messages?before=&limit=30` | 메시지(최신 30개, 위로 올리면 `before`로 이전). `kind='post'`는 글 카드 정보 `{postId, title, excerpt, coverUrl, author{nickname, avatarUrl}}` 또는 `{unavailable: true}`(D5)를 붙여 준다. 상대의 읽음 기준선도 같이. | 403 내 방 아님 |
| `POST /api/dm/rooms/:id/messages` `{ items: [{kind:'post', postId}?, {kind:'text', body}] }` | 보내기. D2 때문에 글 카드+첫 메시지를 **한 번에** 받아 순서대로 저장(같은 트랜잭션). 저장 뒤 4-3의 실시간 알림. | 403 차단됨(내가/상대가/운영자) · 404 글 없음·볼 수 없음 · 429 1분 10개 초과 |
| `POST /api/dm/rooms/:id/read` `{ upTo }` | 읽음 기준선을 `upTo`(마지막으로 본 메시지 시각)로 올린다. 내리지는 않는다. | |
| `POST /api/dm/rooms/:id/hide` | 내 목록에서 숨김(D8). | |
| `GET /api/dm/users?q=` | 받는 사람 찾기: 닉네임·아이디 앞부분 일치, 10명. 나·나를 차단한 사람 제외. | |
| `PUT /api/users/:id/block` · `DELETE /api/users/:id/block` | 회원 차단·해제. | |
| `POST /api/reports` `{ targetType: 'post'|'comment'|'dm_room'|'dm_message', targetId, reason, detail? }` | **공용 신고**(R12, `backend/src/routes/reports.ts`). 대화 신고는 내가 그 방 사람일 때만. 처리 전 같은 신고가 있으면 그 건을 그대로 돌려준다(D12). 피드 ⋯ '신고하기'(`button_action.md`)도 이 주소를 쓴다. | 400 사유 없음·기타인데 설명 없음 · 403 내 방 아님 · 404 대상 없음 |

**운영자 API** (`role = 'admin'`만, 모든 호출을 `dm_admin_log`에 기록)

| 메서드·주소 | 하는 일 |
|---|---|
| `GET /api/admin/dm/rooms?tab=all|flagged&q=&cursor=` | 모든 대화방. 두 사람 닉네임, 메시지 수, 마지막 시각, `isReported`(그 방에 처리 전 신고 있음, `reports.room_id`로 셈)·`isBlocked`·`isDeleted`(두 사람 모두 목록에서 지운 방). `flagged`는 셋 중 하나라도 해당하는 방만. `q`는 닉네임 검색. |
| `GET /api/admin/dm/rooms/:id/messages?before=` | 대화 전체 열람(읽기 전용, 상대에게 읽음 처리 안 됨). 열 때마다 `view` 기록. |
| `POST /api/admin/dm/rooms/:id/block` `{ blocked, reason }` | 방 차단·해제(사유 2자 이상). 두 사람에게 `dm:room:updated`. |
| `DELETE /api/admin/dm/rooms/:id` `{ reason }` | 방과 메시지 완전 삭제(되돌릴 수 없음, 사유 2자 이상). 신고 기록(`reports`)은 남는다. |
| `GET /api/admin/reports?targetType=&status=&user=` | 신고 목록(글·댓글·대화 모두, 대상 종류로 거름). 기존 신고 화면이 읽는 모양 그대로: 대상 종류, 사유, 신고자, 상태, 시각. 이 API는 신고 기능 전체의 것이고 대화 기능에서 먼저 만든다. |
| `GET /api/admin/reports/:id` | 신고 상세: 대상 종류에 따라 글 / 댓글(+그 글 제목) / 신고된 메시지와 앞뒤 대화. 대화 신고를 열면 `dm_admin_log`에 `view` 기록. |
| `POST /api/admin/reports/:id/resolve` `{ action: 'dismiss'|'act', reason }` | 기각 또는 조치(사유 2자 이상). 조치는 대상마다: 글 → 강제 비공개, 댓글 → 숨김, 대화 → 방 차단. 결과는 `report_dismiss`/`report_act`로 기록. |

### 4-3. 실시간 (Durable Object, `backend/src/realtime/`)

**구조: 회원 한 명당 Durable Object 하나(`UserHub`)**

```
브라우저 ──WebSocket── Worker(로그인 확인) ──▶ UserHub[내 id]   (내 탭 여러 개의 소켓을 들고 있음)
                                              ▲
메시지 저장(REST) ── Worker ──────────────────┴─▶ UserHub[상대 id]  ("이 이벤트를 네 소켓들에 뿌려")
```

- 연결 주소: `GET /api/dm/socket` (WebSocket 업그레이드). **Express보다 먼저** `index.ts`의 `fetch`에서 잡는다
  (사진 업로드 경로를 Express 앞에서 처리한 것과 같은 방식). 로그인 쿠키(JWT)를 확인한 뒤 `env.USER_HUB.idFromName(userId)`로 넘긴다.
- `UserHub`는 **WebSocket Hibernation API**(`ctx.acceptWebSocket`)를 쓴다. 메시지가 없을 땐 잠들어서 요금이 거의 안 나온다.
- 메시지 저장은 REST(4-2)로 하고, 저장이 끝나면 Worker가 **보낸 사람·받는 사람의 UserHub** 두 곳에 이벤트를 넘긴다.
  소켓이 끊겨 있어도 메시지는 이미 D1에 있으므로, 다시 붙으면 목록·방을 새로 받아 빠진 것이 없다.
- 입력 중 표시: 브라우저 → 내 UserHub → 상대 UserHub로 바로 전달(저장하지 않음).
- 연결 유지: 30초마다 `ping`. Hibernation의 자동 응답(`setWebSocketAutoResponse`)으로 처리해 깨우지 않는다.

**이벤트 이름** (서버 → 브라우저, JSON `{ type, ... }`)

| type | 내용 | 받는 쪽이 하는 일 |
|---|---|---|
| `dm:message:created` | `{ roomId, message }` | 열린 방이면 말풍선 추가, 목록 맨 위로 올림 |
| `dm:unread:updated` | `{ total, roomId, roomUnread }` | 플로팅 버튼 배지·목록 숫자 갱신 |
| `dm:message:read` | `{ roomId, readerId, upTo }` | 내 메시지 아래 "읽음" |
| `dm:typing:started` / `dm:typing:stopped` | `{ roomId, userId }` | "입력 중…" 표시(5초 뒤 자동으로 꺼짐) |
| `dm:room:updated` | `{ roomId }` | 차단·삭제 반영(방 정보 다시 받기) |

브라우저 → 서버: `{ type: 'typing', roomId, on: true|false }`, `{ type: 'ping' }`.

**wrangler 설정 추가** (저장소 맨 위 `/wrangler.jsonc` 하나에 적는다)

```jsonc
"durable_objects": { "bindings": [{ "name": "USER_HUB", "class_name": "UserHub" }] },
"migrations": [{ "tag": "v1-user-hub", "new_sqlite_classes": ["UserHub"] }]
```

### 4-4. 보내기 규칙 (서버에서 확인)

1. 보낸 사람이 방의 두 사람 중 하나인가.
2. `admin_blocked = 0` 이고, 두 사람 사이 `user_blocks`가 어느 방향으로도 없는가.
3. 1분에 10개 이하(D7) — `dm_messages`에서 최근 60초 내 내 메시지 수로 센다.
4. `kind='post'`면 글이 `PUBLISHED`, 지워지지 않음, 그 글의 작성자가 받는 사람인가(R3).
5. 저장: 메시지 행 → `last_message_at`·`last_message_preview` 갱신(글 카드는 "글을 보냈어요") → 받는 사람 `*_hidden_at = NULL` → 보낸 사람 `*_last_read_at`을 방금 메시지 시각으로.

---

## 5. 운영자 화면

운영자 화면 전체 설계는 `docs/operator-design.md`. 이 장은 그중 대화·신고 부분이다.

> **운영자 화면은 앞으로도 계속 바뀐다(팀장 2026-12-08).** 이 장은 지금 기준으로 정해 둔 것이고, 운영자 화면 구성·메뉴·동작이 바뀌면 그 바뀐 내용대로 이 장과 운영자 API(4-2)를 고쳐서 적용한다.

이미 가져와 둔 `/moderator/chats` 화면을 이 대화용으로 바꾼다(로컬 운영자 콘솔, 프론트 전용 작업과 같은 방식).

| 화면 요소 | 지금 화면에서 쓰는 것 | 바꿀 점 |
|---|---|---|
| 탭·배지 | '전체 / 조치 대상' 탭, 행마다 신고됨·차단됨·삭제됨 배지 | **그대로 쓴다.** 신고됨 = 처리 전 신고 있음, 차단됨 = 운영자 차단, 삭제됨 = 두 사람 모두 목록에서 지운 방. |
| 검색 | 참여자 이름 | **두 사람 닉네임**으로만. |
| 행 동작 | 채팅 내역 열람 · 차단/해제 · 삭제 · 회원 상세 2개 | 그대로(회원 상세 = 두 사람 각각). |
| 사유 입력 창 | 사유 2자 이상, 확인 문구 | 그대로, 문구의 "채팅방"만 "대화방"으로. |
| 내역 열람 창 | 읽기 전용, 열람 기록 남김, 첨부 다운로드 | 첨부 대신 **글 카드**를 같은 모양(3-3)으로. |

**신고 화면** (`/moderator/reports`, `/moderator/reports/:id`)도 이미 가져와 둔 그대로 쓴다. 글·댓글·대화 신고가 **한 목록**에 모인다.

| 화면 요소 | 지금 화면에서 쓰는 것 | 바꿀 점 |
|---|---|---|
| 신고 목록 | 대상 종류·사유·상태 표시, 회원별로 좁히기(`?user=`) | 그대로. 대상 종류 이름: 글 · 댓글 · 대화방 · 대화 메시지. |
| 신고 상세 | 신고된 내용 보기, 기각 / 조치(사유 입력) | 그대로. 조치 = 글 강제 비공개 / 댓글 숨김 / 대화방 차단. 대화 신고는 대화 관리 화면의 내역 열람 창으로 바로 갈 수 있게 한다. |
| 신고 사유 | 사유 목록(`report-labels.ts`, `report-reasons.ts`) | **블로그 사유 7개로 바꿈(D12)**: spam 스팸·광고, abuse 욕설·괴롭힘, sexual 음란·선정적 내용, privacy 개인정보 노출, copyright 저작권 침해, illegal 불법 정보, other 기타. |

1:1 문의 화면(`/moderator/support-chats`)은 이번 범위에서 건드리지 않는다.

---

## 6. 작업 나누기 (이슈 1개 = PR 1개)

| 순서 | 이슈(가칭) | 범위 | 먼저 끝나야 하는 것 |
|---|---|---|---|
| 1 | DM 테이블·REST API | 4-1, 4-2(운영자 API 제외), 4-4, 테스트 | #120(auth→backend), #108(프로필 사진 주소) |
| 2 | DM 실시간 서버 | 4-3 UserHub, 소켓 주소, 이벤트 | 1 |
| 3 | 프론트 대화 상자 | 3장 전부(우선 가짜 데이터로 화면, 백엔드 연결은 팀장 지시 후) | 없음(화면만은 바로 시작 가능) |
| 4 | 글 아래 종이비행기·공유 아이콘 교체 | `post-actions.tsx` | 3 |
| 5 | 공용 신고 + 운영자 대화 관리 | `reports` 테이블, `POST /api/reports`, 운영자 신고 API(글·댓글·대화 모두), 5장(대화 관리, 신고 화면 사유·대상 이름 블로그용), 대화방 머리줄 ⋯ '신고하기'. 글·댓글의 '신고하기' 버튼 연결은 같은 API라 이 이슈에서 함께 하거나 따로 나눔(이슈 만들 때 정함). | 1 |

## 7. 테스트

- `utils/chat-grouping.ts`: 같은 분 묶기, 날짜 바뀜, 글 카드가 묶음을 끊는지.
- 안 읽은 수: 상대 메시지만 세는지, 기준선 이후만 세는지, 숨긴 방 제외.
- 보내기 규칙 4-4의 1~5 각각(차단 양방향, 운영자 차단, 1분 10개, 내 글 아닌데 작성자 아닌 사람에게 글 카드 → 거절).
- 같은 `Idempotency-Key` 두 번 → 메시지 한 번만 저장.
- UserHub: 두 탭에 모두 이벤트가 가는지, 끊긴 소켓 정리, 잠들었다 깨어나도 소켓 목록 유지(miniflare).
- 신고: 처리 전 같은 신고 두 번 → 한 건, 기각/조치 뒤에는 다시 신고 가능, 기타인데 설명 없으면 400, 남의 대화방 신고 403, 조치가 대상마다 맞게 되는지(글 비공개·댓글 숨김·방 차단), 대상을 지워도 신고 기록이 남는지.
- 화면: 한글 입력 중 Enter로 안 보내지는지, 배지 `9+`, 상자 열림 애니메이션이 reduced-motion에서 꺼지는지.

## 8. 아직 정하지 않은 것 (구현 전에 정함)

- 회원 프로필 사진의 실제 주소 필드: `users`에 없고 블로그 프로필 수정(#108, `PATCH /api/blog`)에서 오게 될 예정 → #108 명세 나오면 `avatarUrl` 출처를 확정.

---

## 9. 구현 현황 (2026-12-08, 전부 커밋 전)

### 9-1. 만든 것

**서버** — `origin/backend`에서 딴 작업본 `C:\KDT\kdtlog-dm`(브랜치 `feat/backend-dm`, 푸시 안 함). 로컬 연기 시험 53개 통과.

| 파일 | 내용 |
|---|---|
| `backend/migrations/0023_dm.sql` | `dm_rooms`, `dm_messages`, `user_blocks`, `dm_admin_log` (4-1) |
| `backend/migrations/0024_reports.sql` | 공용 `reports`(글·댓글·대화방·대화 메시지, 사유 7개, 기타는 설명 2자 이상, 처리 전 같은 신고 한 건) |
| `api/dm.ts`, `api/reports.ts` | 프론트·서버가 같이 쓰는 타입 |
| `backend/src/routes/dm-schema.ts`, `dm.ts` | 4-2 REST 전부(운영자 API 포함), 4-4 보내기 규칙 |
| `backend/src/routes/reports-schema.ts`, `reports.ts` | `POST /api/reports`, 운영자 신고 목록·상세·기각/조치(글 비공개, 대화방 차단) |
| `backend/src/realtime/` | `UserHub` Durable Object(4-3), `/api/dm/socket`, `push()` |
| `wrangler.jsonc`, `backend/src/index.ts`, `app.ts`, `README.md` | DO 바인딩·마이그레이션 태그, 소켓 주소, `[자리] dm`·`[자리] report` |
| `backend/test/dm-schema.test.ts`, `reports-schema.test.ts` | 순수 함수 시험 |

**프론트** — `front/src`(가짜 데이터, 서버에 안 붙임, 버튼 정리: `button_action.md` 10절).

| 파일 | 내용 |
|---|---|
| `contexts/chat-context.tsx`, `hooks/use-chat.ts` | 대화 상태(메모리만). `/blog` 레이아웃에서 한 번 만들어 페이지를 옮겨도 유지 |
| `components/chat/*` | 플로팅 버튼·상자(3-4 애니메이션)·목록 두 모양·방·새 메시지·말풍선·글 카드 |
| `hooks/use-chat-message-scroll.ts`, `utils/chat-grouping.ts` | 스크롤 따라 내리기, 말풍선 묶기·날짜·시각 |
| `components/blog/report-dialog.tsx`, `utils/report-reasons.ts` | 글·대화방 신고 창(D12 사유). 사유 목록은 운영자 화면과 한 곳에서 씀 |
| `components/blog/post-actions.tsx` | 공유 → `Share2`, 종이비행기 = 메시지 보내기(내 글엔 없음) |
| 운영자 화면 | 신고 사유·대상 이름을 블로그용으로(`report-labels.ts`, `report-reasons.ts`, 심각 사유 = 음란·개인정보·불법), '채팅' → '대화', 검색칸 = 회원 닉네임 |
| `test/chat.test.tsx`, `test/chat-desktop.test.tsx` | 묶기·시각·배지·신고 사유, 휴대폰·PC 흐름 |

### 9-2. 지금 못 하는 것 (이유)

| 항목 | 이유 · 언제 |
|---|---|
| 프론트 ↔ 서버 연결(`api/chat.ts`, `use-chat-socket.ts`, `use-chat-unread.ts`, `use-older-chat-messages.ts`) | 팀장 지시 전에는 프론트를 서버에 붙이지 않는다. 붙일 때 `use-chat.ts`의 가짜 데이터 자리를 4-2 API·4-3 이벤트로 바꾼다. |
| "입력 중…" 표시, 실시간 받기, 위로 올려 이전 메시지 더 받기 | 위와 같음(서버 쪽은 만들어 둠). |
| 회원 프로필 사진 `avatarUrl` | #108 명세 전(8장). 서버는 지금 `null`. |
| 댓글 신고 · 댓글 숨김 조치 | 댓글 테이블이 아직 서버에 없다. 서버는 댓글 신고를 400으로 돌려보낸다. 화면의 댓글 ⋯ 메뉴도 그대로. |
| 배포·D1 원격 마이그레이션 | 커밋·PR 전. |

### 9-3. 운영자 화면

운영자 화면은 앞으로도 계속 바뀐다(팀장 2026-12-08). 지금은 5장과 9-1의 이름 바꾸기까지만 했고, 바뀌면 그 내용대로 5장·4-2 운영자 API·이 표를 고친다.

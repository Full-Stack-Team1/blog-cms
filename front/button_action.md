# 글쓰기 화면 버튼 동작 명세 (button_action.md)

`/blog/write`(☰ 메뉴 **새 글 쓰기**, 블로그 화면의 **글쓰기**)의 화면은 네이버 블로그 작성기와 같은 UI로 만들어 두었다. 지금은 **화면 안의 상태만 바뀌고 서버에는 아무것도 보내지 않는다.** 이 문서는 버튼마다 서버와 연결할 때 해야 할 일과 Express on Cloudflare Workers + D1(SQLite)로 구현하는 방법을 적은 것이다. 실제 구현은 백엔드 담당 팀원이 한다.

- **화면 실측 근거:** 네이버 블로그 작성기를 직접 열어 잰 값(2026-11-19). 크기·색은 `front/src/ui/tokens.css`의 `--pe-*`에 있다.
- **남긴 기능의 기준(2026-11-20):** 네이버와 티스토리 **둘 다 있는 기능만** 남겼다. 수식·동영상·스티커·일정·라이브러리·크기·줄간격·머리글자·첨자·번역·⋮ 메뉴·도움말은 뺐다. 비교와 티스토리 버튼별 동작은 7절.
- **프론트 코드:** `front/src/screens/post-editor/`(화면 `index.tsx`, 부품 `components/`), 상태는 `front/src/hooks/use-post-editor.ts`, 스타일은 `front/src/styles/post-editor.css`, 토큰은 `front/src/ui/tokens.css`의 `--pe-*`.
- **참고 원본:**
  - 다른 저장소를 열 필요가 없게, 참고한 구현 방법은 이 문서 안에 그대로 풀어 적었다.
  - 그 밖의 구현 방법은 이 문서 안에 그대로 풀어 적었다(다른 저장소를 열 필요 없음).
- **"연결 전 안내" 표시:** 연결이 안 된 버튼은 누르면 화면 아래에 "아직 연결되지 않았어요 (button_action.md N-N)"가 뜬다. 괄호 안 번호가 이 문서의 절이다.

---

## 0. 공통 규칙 (모든 API)

| 항목 | 규칙 | 참고 |
| --- | --- | --- |
| 스택 | TypeScript + Express를 Cloudflare Workers에서 실행(`httpServerHandler`, `nodejs_compat`). DB는 Cloudflare D1(SQLite, 바인딩 `env.DB`), 파일은 R2(`env.MEDIA`), 입력 검증은 `zod`. 응답·오류·검증·요청 입구는 `backend/src/http/`의 공통 함수(`ok`, `ApiError`, `parseInput`)를 쓴다 | 설정은 저장소 맨 위 `/wrangler.jsonc`, 표 변경은 `/backend/migrations/`의 D1 마이그레이션. 사용법은 `backend/README.md` |
| 로그인 | 이메일·비밀번호 회원가입·로그인(비밀번호는 **bcrypt** 해시로만 저장) 또는 Google 로그인 뒤 서버가 **JWT**를 발급해 HttpOnly 쿠키로 보낸다(과제 명세 필수, 2026-12-03). 사용자 id·역할은 **JWT에서만** 꺼낸다(요청 본문의 id·역할은 무시). 로그인 미들웨어가 그 id를 `res.locals.userId`에 넣고, 모든 API는 이 값만 쓴다(2026-11-25 결정) | JWT 서명은 서버 비밀 키(운영 `wrangler secret`, 로컬 `/.dev.vars`)로 하고, 읽을 때 서명·만료를 확인해 하나라도 틀리면 로그인 안 된 것으로 본다. 만료 기간·갱신 방식과 bcrypt 반복 횟수(Workers CPU 제한 안에서 직접 측정)는 박세웅이 `feat/backend-auth`에서 정한다 |
| 권한 | **글마다 공개·비공개를 정한다**(8-1절, 사용자 결정 2026-11-20). 작성자는 자기 글을 모두, 다른 사람은 공개 글과 읽을 수 있는 이웃공개·서로이웃공개 글만 본다(8-1, #245). 수정·삭제는 작성자만(`author_id = res.locals.userId`). 읽을 수 없는 글(남의 비공개 글)과 남의 글 수정·삭제는 403이 아니라 **404**. 사용자 역할은 일반 `user`·관리자 `admin` 두 가지이고(`users.role`, 과제 명세 필수), 댓글 삭제·신고 처리처럼 관리자도 할 수 있는 일은 API마다 적는다 | 404를 쓰는 이유: 403이면 "그 글이 있다"는 사실이 드러난다 |
| 요청 입구 | 순서: 같은 출처 확인(403) → 로그인(401) → 요청 수 제한(429) → 처리 | 같은 출처: `Origin` 헤더가 있으면 서버 주소와 같아야 한다. 요청 수: 사용자마다 1분 창에서 개수를 세고 넘으면 429 "요청이 많습니다. 1분 후 다시 시도해 주세요." Express 미들웨어 하나로 모든 `/api`에 건다 |
| 쓰기 중복 방지 | 쓰기 요청은 `Idempotency-Key` 헤더를 받는다. 같은 키로 다시 오면 저장 없이 처음 결과를 돌려준다(키·사용자·응답을 `idempotency_keys` 표에 24시간 보관) | 저장과 키 기록을 `env.DB.batch([...])` 한 번으로 보낸다(D1은 `BEGIN`/`COMMIT` 대신 batch가 전부 성공 또는 전부 실패). 같은 키인데 요청 내용이 다르면 409 |
| 동시 수정 | 글마다 `revision` 숫자를 둔다. 수정 요청은 `If-Match: <revision>`. 다르면 **409**와 최신 revision을 돌려준다 | `UPDATE posts SET …, revision = revision + 1 WHERE id = ? AND author_id = ? AND revision = ?` → 바뀐 줄이 0이면 409 `{ latestRevision }` |
| 응답 형식 | 성공 `{ data, revision }`, 실패 `{ error: "한국어 문구", code: "NOT_FOUND" }` | 목록은 `{ data, revision, nextCursor }`. 앞단은 `error` 문구를 그대로 화면에 띄운다 |
| XSS | 본문은 TipTap JSON이라 HTML을 저장하지 않는다(0-1). 서버는 `zod`로 **0-1 표에 있는 노드·마크 종류만** 받고, 링크 `href`는 `http(s)://`만, 글자색·배경색은 색 값만 받는다. 화면에 그릴 때도 TipTap(읽기 전용 편집기 또는 TipTap이 만든 HTML)으로만 그리고 받은 HTML을 그대로 넣지 않는다 | 남이 심은 스크립트가 실행되지 않게 저장할 때와 그릴 때 모두 막는다 |
| 비밀 키 | 지도·검색 API 키는 운영은 `wrangler secret`, 로컬은 저장소 맨 위 `/.dev.vars`(커밋 금지)에만 두고 브라우저로 보내지 않는다 | 코드에서는 `import { env } from "cloudflare:workers"`로 꺼낸다 |

### 0-1. 글 본문 저장 형식 (TipTap JSON, 2026-12-03)

글쓰기 편집기는 **TipTap**으로 바꾼다(과제 명세 필수 "Quill 또는 TipTap 에디터 통합", 공동작업규칙 1절에서 TipTap으로 결정). 툴바·블록 모양은 지금 화면을 유지하고, 본문 편집과 저장 형식만 TipTap이 맡는다. 무료(MIT) 확장만 쓴다.

```json
{
  "title": "제목",
  "doc": {
    "type": "doc",
    "content": [
      { "type": "paragraph", "attrs": { "textAlign": "left" },
        "content": [{ "type": "text", "text": "본문", "marks": [{ "type": "bold" }, { "type": "textStyle", "attrs": { "color": "#d33", "fontFamily": "나눔고딕" } }] }] },
      { "type": "image", "attrs": { "src": "photo:<photoId>", "alt": "원본 파일명", "arrange": "doc", "align": "left" } }
    ]
  }
}
```

| 지금 블록(`Block.type`) | TipTap 노드·마크 | 확장 |
| --- | --- | --- |
| `text`(문단 서식·정렬·목록) | `paragraph`·`heading`·`bulletList`·`orderedList`·`listItem`, 줄바꿈 `hardBreak` | `StarterKit`, `TextAlign` |
| `quotation` | `blockquote` | `StarterKit` |
| `divider` | `horizontalRule` | `StarterKit` |
| `code` | `codeBlock` | `StarterKit` |
| `table` | `table`·`tableRow`·`tableHeader`·`tableCell` | `@tiptap/extension-table` |
| `image` | `image`(그릴 때 `loading="lazy"`) | `Image` |
| `place`·`file` | 직접 만든 노드 `place`·`file` | `Node.create` + React 노드 뷰 |
| 글자 서식(굵게·기울임·밑줄·취소선·인라인 코드·위/아래 첨자·글자색·배경색·서체·본문 링크) | 마크 `bold`·`italic`·`underline`·`strike`·`code`·`superscript`·`subscript`·`textStyle`(색·서체)·`highlight`·`link` | `StarterKit`, `TextStyle`, `Highlight`, `Superscript`, `Subscript` |

- 뺀 블록(동영상·스티커·일정·수식)은 노드로 만들지 않는다.
- **노드·마크마다 받는 값(attrs)도 정해 둔다(2026-12-03, 리뷰 반영).** 표에 없는 이름은 400이고, 모든 값은 `null`도 된다(TipTap이 정하지 않은 값을 `null`로 보낸다). 값이 `style`에 그대로 들어가는 칸(정렬·색·서체·크기)은 모양까지 검사해 CSS를 끼워 넣지 못하게 한다(예: `textAlign: "left;position:fixed"`는 400).

  | 노드·마크 | 받는 값 |
  | --- | --- |
  | `paragraph` | `textAlign`: left·center·right·justify |
  | `heading` | `level`: 1~6(필수), `textAlign` |
  | `orderedList` | `start`: 1~10000, `type`: 1·a·A·i·I |
  | `blockquote`·`horizontalRule`·`codeBlock`·`table` | `align`: left·center·right, `variant`: 영문 소문자·숫자·`-` 30자(화면의 인용구·구분선·코드·표 스타일), `codeBlock`은 `language`(영문·숫자·`+#-` 30자), `table`은 `border`(`variant`와 같은 모양) |
  | `table`만 더 | `width`: auto(내용 너비)·full(문서 너비) (표 너비 버튼, 2026-12-11) |
  | `tableHeader`·`tableCell` | `colspan`·`rowspan`: 1~100, `colwidth`: 0~5000 숫자 목록, `cellBg`: 색 |
  | `image` | `src`: `photo:<id>`(필수), `alt`·`title`: 180자, `width`·`height`: 1~10000, `align`, `arrange`: small·doc·side·inline(글자처럼, 2026-12-11) |
  | `file` | `src`: `file:<id>`(필수), `name`: 180자, `size`: 0 이상, `align` |
  | `place` | `id`: 100자, `name`: 100자, `address`: 200자, `lat`: -90~90, `lng`: -180~180, `provider`: naver·google, `mapType`: image·text, `align` |
  | `oglink`(링크 카드, #342) | `url`: http·https 2048자(필수), `title`: 100자, `description`: 300자, `image`: http·https 주소, `siteName`: 100자, `align`. 안에 `content` 없음. 검색 글자에 제목·설명이 들어간다 |
  | `listItem`·`tableRow`·`hardBreak`·`text` | 없음 |
  | 마크 `bold`·`italic`·`underline`·`strike`·`code`(인라인 코드, #606)·`superscript`·`subscript` | 없음 |
  | 마크 `textStyle` | `color`·`backgroundColor`: 색(`#fff`·`rgb()`·영문 색 이름), `fontFamily`: 글자·숫자·공백·`,'"-` 100자, `fontSize`: 숫자 + px·pt·em·rem·%, `lineHeight`: 숫자 + %·px·em 또는 숫자만 |
  | 마크 `highlight` | `color`: 색 |
  | 마크 `link` | `href`: `http(s)://`(필수), `target`: `_blank`, `rel`: 영문 소문자·공백 60자 |

- **글자로만 그린다:** 장소 이름·주소, 사진 `alt`, 파일 이름 같은 글자 값은 화면에 그릴 때 HTML이 아닌 글자로만 넣는다(React는 `{value}`로, `dangerouslySetInnerHTML` 금지). 서버는 길이만 보고 HTML 태그를 거르지 않기 때문이다.
- **`src` 저장 규칙:** 화면에서는 `blob:` 미리보기 주소다. **서버에는 업로드한 파일의 id(`photo:<id>`, `file:<id>`)로 바꿔서** 보낸다. 서버는 그 id가 이 사용자 것인지 확인한다.
- **검증:** 서버는 `zod`로 검증한다.
  - 맨 위가 `type: "doc"`이고, 노드·마크 종류는 위 표에 있는 것만
  - 맨 위 블록(`doc.content`) 수 최대 300
  - 문단 하나의 글자 최대 10,000자
  - 제목 최대 100자. 넘으면 400 "제목은 100자까지 쓸 수 있어요."
  - 본문 JSON 최대 200KB
- **검색용 글자:** 저장할 때 TipTap JSON의 `text` 노드 글자만 뽑아 `plain_text` 칸에 따로 저장한다(검색·요약·금칙어 검사용). 블록(문단·제목·목록 항목·표 칸 등, 안쪽 블록 포함) 사이와 `hardBreak`는 줄바꿈으로, 한 블록 안의 글자 조각은 붙여서 잇는다. 굵게 등으로 쪼개진 조각은 원래 한 단어이고, 블록 경계를 지우면 없던 단어가 붙어 생기기 때문이다. 본문 JSON이 깨져 있으면 400 "본문 형식이 올바르지 않습니다."
- **글 보기:** 저장한 JSON을 TipTap 읽기 전용 편집기로 그려 쓸 때와 같은 서식으로 보여 준다(과제 명세 필수 "서식 있는 본문 저장·렌더링").
- **프론트에서 바꿀 것:** `text-editable.tsx`(`contentEditable` + `document.execCommand`)를 TipTap `EditorContent`로 바꾸고, 툴바 버튼은 TipTap 명령(`editor.chain().focus().toggleBold().run()` 등)을 부른다. `front/src/utils/post-editor-config.ts`의 `Block` 타입은 TipTap JSON 타입으로 바꾼다.
- **명세 선택:** 사진 업로드는 3-1 API를 TipTap `image` 노드에 연결한다. 마크다운 미리보기는 필수를 끝낸 뒤 정민성·프론트가 방식을 정해 만든다.

### 0-2. D1 표 (제안 — 팀 ERD와 맞춰 조정)

D1은 SQLite다. 아래 SQL은 `/backend/migrations/`의 마이그레이션 파일에 넣어 적용한다(`backend` 폴더에서 `pnpm exec wrangler d1 migrations create blog-cms-db <설명> --config ../wrangler.jsonc`, 로컬 적용 `pnpm db:migrate:local`).

```sql
CREATE TABLE posts (
  id TEXT PRIMARY KEY,                    -- UUID 문자열(crypto.randomUUID())
  author_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 100),
  slug TEXT CHECK (slug IS NULL OR length(slug) <= 200),  -- 글 주소용(8-0). 처음 발행할 때 만든다, 임시저장 글은 NULL
  content TEXT NOT NULL CHECK (json_valid(content)),   -- 0-1 형식 JSON 문자열(TipTap)
  plain_text TEXT NOT NULL,               -- 검색용
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public','neighbor','mutual','private')),  -- 화면 값과 같은 소문자
  category_id TEXT,
  topic TEXT CHECK (topic IS NULL OR length(topic) <= 30),
  allow_comment INTEGER NOT NULL DEFAULT 1 CHECK (allow_comment IN (0,1)),
  allow_like INTEGER NOT NULL DEFAULT 1 CHECK (allow_like IN (0,1)),
  allow_search INTEGER NOT NULL DEFAULT 1 CHECK (allow_search IN (0,1)),
  allow_share INTEGER NOT NULL DEFAULT 1 CHECK (allow_share IN (0,1)),
  allow_external INTEGER NOT NULL DEFAULT 1 CHECK (allow_external IN (0,1)),
  is_notice INTEGER NOT NULL DEFAULT 0 CHECK (is_notice IN (0,1)),
  cover_photo_id TEXT,                    -- 대표 사진
  publish_at TEXT,                        -- 예약 발행(ISO 8601 UTC)
  published_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),  -- 수정할 때 UPDATE에서 직접 넣는다
  deleted_at TEXT
);
CREATE INDEX posts_author_status_updated ON posts (author_id, status, updated_at);
CREATE UNIQUE INDEX posts_slug ON posts (slug) WHERE slug IS NOT NULL;     -- 글 주소는 사이트 전체에서 하나
CREATE INDEX posts_author_status_published ON posts (author_id, status, published_at);  -- 글 목록 정렬(최신순·오래된순)

CREATE TABLE post_tags (                  -- 0003_post_tags.sql(정민성, #74)
  post_id TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 30),
  PRIMARY KEY (post_id, tag)
);
CREATE INDEX post_tags_tag ON post_tags (tag, post_id);                   -- 태그별 글·태그 목록 집계

CREATE TABLE media (                      -- 사진·동영상·파일 공통(파일 자체는 R2)
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  post_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('IMAGE','VIDEO','FILE')),
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  file_name TEXT NOT NULL CHECK (length(file_name) <= 180),
  storage_key TEXT NOT NULL,              -- R2 객체 키
  width INTEGER,
  height INTEGER,
  edited_from TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX media_owner_post ON media (owner_id, post_id);

CREATE TABLE categories (                 -- 0004_categories.sql(정민성, #73). 2단 트리, 사용자마다 500개까지
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  user_id TEXT NOT NULL,
  parent_id TEXT,                         -- NULL이면 위 단. 외래 키 없음(저장 API가 트리를 통째로 맞춤)
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  position INTEGER NOT NULL CHECK (position >= 0),  -- 같은 단 안의 순서(0부터)
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE category_trees (            -- 사용자별 트리 전체의 revision(If-Match). 줄이 없으면 1
  user_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE idempotency_keys (
  user_id TEXT NOT NULL,
  idem_key TEXT NOT NULL CHECK (length(idem_key) <= 80),
  response TEXT NOT NULL,                 -- 처음 응답 JSON 문자열
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, idem_key)
);
```

- **과제 명세로 더한 것(2026-12-03, 제안):**
  - `posts.slug`와 두 인덱스(위). `posts` 마이그레이션에 이미 `slug`가 없으면 새 마이그레이션 파일로 더한다(정민성, 검토 최성원).
  - `users`(박세웅): 이메일(겹치지 않음), bcrypt 비밀번호 해시(Google로만 가입하면 없음), Google 계정 id, 역할 `role`(`'user'` 기본·`'admin'`). 비밀번호 원문은 어디에도 저장하지 않는다.
  - `reports`(박세웅): 신고한 사람, 대상 종류(`post`·`comment`), 대상 id, 이유, 처리 상태.
  - `post_revisions`(최성원, 명세 선택): 글을 고칠 때마다 이전 제목·본문·revision을 남긴다.
  - **삭제 방식(2026-12-03 결정):** 임시저장 글은 완전 삭제(`DELETE`)한다. `posts.deleted_at`은 **발행한 글의 휴지통**용이다. 발행한 글 지우기(`DELETE /api/posts { ids }`)는 `deleted_at`에 시각을 넣고, 모든 조회는 `deleted_at IS NULL`인 글만 본다. 휴지통 비우기·복원은 그 API를 만들 때 정한다.
  - 인덱스를 넣거나 바꿀 때는 넣기 전과 후의 응답 시간을 같은 조건으로 재서 PR에 적는다(과제 명세 필수, 최성원).
- **임시저장:** 별도 표(`post_drafts`) 없이 `posts`의 `status='DRAFT'` 행으로 저장한다(2026-11-25 결정). 이미 발행한 글을 고치는 흐름은 `feat/backend-post-publish`에서 정한다.
- **MariaDB와 다른 점(SQLite):**
  - `ENUM` 대신 `TEXT` + `CHECK (... IN (...))`, 참·거짓은 `INTEGER` 0/1, JSON은 `TEXT` + `json_valid()`.
  - 날짜는 ISO 8601 UTC 문자열(`2026-11-25T05:30:00.000Z`)로 저장한다.
  - `ON UPDATE CURRENT_TIMESTAMP`가 없으므로 수정 쿼리에서 `updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`를 직접 넣는다.
  - 인덱스는 표 안 `INDEX (...)`가 아니라 `CREATE INDEX`로 따로 만든다.
  - 여러 쿼리를 함께 성공·실패시키려면 `env.DB.batch([...])`를 쓴다(`BEGIN`/`COMMIT` 직접 사용 불가).
  - 바뀐 줄 수는 `run()` 결과의 `meta.changes`로 본다.
- `visibility`는 화면 값과 같은 소문자로 저장하고 **`private`가 기본**이다. 보는 규칙은 8-1절(공개 글은 누구나, `neighbor`(이웃공개)는 작성자를 이웃으로 추가한 사람, `mutual`(서로이웃공개)은 서로 추가한 사람, 비공개 글은 작성자만). 서버는 네 값을 모두 받는다(#245, 아래 1-3). 보호 글은 따로 정한다.

---

## 1. 상단 바

### 1-1. 자동저장 문구 "자동저장 오후 HH:MM"

- **지금:** 화면에서 내용이 바뀐 시각을 보여 줄 뿐이고, 저장하지는 않는다(`use-post-editor.ts` `changedAt`).
- **할 일:** 마지막 변경 후 1.5초 동안 입력이 없으면 임시저장 API를 부르고, **성공한 시각**을 문구에 쓴다. 실패하면 문구를 "자동저장 실패"로 바꾼다.
- **API:** `PUT /api/posts/drafts/:draftId`
  - 본문: 0-1 JSON. 헤더: `If-Match`, `Idempotency-Key`
  - 처음 저장이면 `POST /api/posts/drafts`로 id를 받는다.
- **구현:** `backend/src/routes/posts.ts`(`app.use("/api/posts", postsRouter)`). 쓰기는 `backend/README.md` "쓰기 API" 방식 그대로다.
  - `POST /api/posts/drafts`: `idempotent` → 본문 검증(0-1) → `saveOnce`로 `INSERT`(revision 1) → 201 `{ id, savedAt }`
  - `PUT /api/posts/drafts/:id`: `idempotent` → `parseIfMatch` → 본문 검증 → `UPDATE posts SET … revision = revision + 1 WHERE id = ? AND author_id = ? AND status = 'DRAFT' AND revision = ?`를 `saveOnce`로 → 바뀐 줄이 없으면 없는 글·남의 글·발행한 글은 404, revision이 다르면 409 `{ latestRevision }`

- **자동 저장 흐름:** 입력이 멈춘 뒤 1.5초(`DRAFT_DELAY_MS = 1500`)가 지나면 임시저장 API를 한 번 부른다. 그 사이 또 입력하면 타이머를 다시 시작한다. 같은 글은 같은 임시저장 행을 덮어쓴다.

### 1-2. 저장 버튼 · 저장 개수

- **지금:** 저장을 누르면 안내만 뜬다. 개수는 늘 0이다(`editor-top-bar.tsx` `DRAFT_COUNT`).
- **할 일:**
  - 저장을 누르면 1-1과 같은 임시저장을 즉시 실행한다.
  - 성공하면 개수를 `GET /api/posts/drafts/count` 값으로 갱신한다(실측: 0→1, 알림창 없음).
- **이미 발행한 글을 고칠 때:** 저장 버튼과 개수를 숨기고 발행만 보인다(실측). 화면에 `postId`가 있으면 `EditorTopBar`에서 두 버튼을 그리지 않게 바꾸면 된다.

### 1-3. 발행 → 발행 설정 창의 [발행]

- **지금:** 창 안의 선택은 화면 상태만 바뀐다. 마지막 [발행]을 누르면 서버에 보내지 않고 **같은 탭에서 글 보기 화면(미리보기)**으로 바뀐다(`post-view.tsx`, 새로고침하면 사라짐). 글 보기의 [수정하기]로 쓰던 내용 그대로 편집기로 돌아온다.
- **글 보기 화면(연결 후 실제 글 주소 `/blog/p/:slug`에서 쓸 모양):**
  - 위: 카테고리, 제목, "작성자 · 방금 전 · 공개 범위", [URL 복사] [통계] [⋮ 수정하기·삭제하기]
  - 본문: 편집기 블록을 읽기 전용으로(`post-view-block.tsx`, 글자는 텍스트로만 그려 HTML을 넣지 않음). TipTap으로 바꾸면 TipTap 읽기 전용 편집기로 그린다(0-1). 사진은 `loading="lazy"`이고, 글머리(앞 글 400자 안)의 첫 사진만 바로 받는다. 공개 글은 HTML이 그 사진을 미리 받게 한다(#624). 사진 자리는 저장된 크기, 없으면 올린 크기(`photoSizes`)로 먼저 잡아 아래 글이 밀리지 않는다. 휴대폰 너비(30rem 이하)에서는 작은 사진(`/api/media/:id?size=small`, 가로 800px 이하)만 받고, 크게 보기를 열면 작은 사진을 먼저 보이다가 원본으로 바꾼다(#629). `<picture>`는 React가 원본까지 받게 해서 쓰지 않는다
  - 아래: 태그, 고정 줄 "첫 댓글을 남겨보세요" · 공유
  - 연결됨(#353, #464): 발행하면 `/blog/p/<id>`로 가고, 글을 읽은 뒤 주소창이 `/blog/p/<슬러그>`로 바뀐다(새 기록 없이). 슬러그 주소는 `GET /api/post-slug/:key`로 id를 찾아 연다. 목록에서 slug를 이미 받은 글은 묻지 않고 바로 연다.
- **글 수정 때 창의 시작 값(2026-12-09 수정):** `?edit=<id>`로 연 글은 발행 창(PC `publish-layer.tsx`·휴대폰 `mobile-publish-sheet.tsx`)이 그 글의 공개 설정·태그(`제주, 여행, 가을`)·카테고리로 시작한다. 카테고리가 없던 글은 "카테고리 없음"으로 시작해 `categoryId: null`로 보낸다(첫 카테고리로 옮기지 않음). 새 글은 전처럼 비공개·빈 태그·첫 카테고리. 전에는 수정 발행이 늘 비공개·태그 없음·첫 카테고리로 저장됐다.
- **창을 닫았다 다시 열 때(2026-12-09 2차):** 고른 공개 설정·태그·카테고리가 남는다(편집기 `index.tsx`가 마지막 값을 들고 있음). 글을 새로 불러오면 그 글의 값으로 다시 시작한다.
- **함께 쓰는 카테고리·직접입력(2026-12-16 팀장):** 목록은 **직접입력** · 내 카테고리 · 카테고리 없음 · 다른 회원이 만든 카테고리(`GET /api/categories/shared`, 많이 쓰는 순, 기존 것 포함) 순서다. 직접입력을 누르면 카테고리와 주제 사이에 이름 칸과 [저장]이 생긴다(휴대폰은 발행 시트의 카테고리 페이지와 위쪽 카테고리 메뉴). [저장] → `POST /api/categories { name }`: 내 블로그 카테고리 맨 끝에 생기고 바로 골라지며, 그때부터 모든 회원의 목록에 나온다. 같은 이름(대소문자 무시)이 내게 있으면 새로 만들지 않고 그것을 쓴다. 1~40자, 금칙어·활동정지 검사. 남의 카테고리를 골라 발행하면 같은 API로 내 블로그에 먼저 더한 뒤 발행한다.
- **카테고리 목록:** 내 실제 카테고리(`GET /api/categories`) 다음에 늘 **카테고리 없음**(`categoryId: null`)이 있다. 휴대폰 시트는 "카테고리 >"를 누르면 목록 페이지가 열린다. 카테고리가 하나도 없는 블로그에는 예전의 가짜 "게시판"이 더는 나오지 않는다. 카테고리 없는 글은 글 보기·내 블로그·글 관리 모두 "카테고리 없음"으로 보인다(전에는 블로그 쪽만 "게시판"). 휴대폰 글쓰기 위 막대 가운데 "카테고리 · 공개 범위 ▾"도 같은 목록·같은 값이다(예전 고정 "게시판 · 전체"는 뺐다). 여기서 고른 카테고리는 발행 시트에 그대로 이어진다.
- **보낼 값:**

  | 필드 | 출처 |
  | --- | --- |
  | `categoryId` | 카테고리 선택 상자 |
  | `topic` | 주제 설정에서 고른 값. "주제 선택 안 함"이면 `null` |
  | `visibility` | 공개 설정 라디오 |
  | `options` | 댓글·공감·검색·블로그/카페 공유·외부 공유 체크. 발행·수정 발행 때 그대로 보내고(2026-12-09 전에는 보내지 않아 늘 켜짐), 수정하기는 글의 값으로 창을 연다. 이웃·서로이웃공개는 #245가 들어올 때까지 비공개로 저장. 주제(`topic`)도 함께 보내고(안 고르면 null), 수정하기는 글의 주제로 창을 연다 |
  | `keepDefault` | "이 설정을 기본값으로 유지" |
  | `tags` | 태그 입력. 최대 30개, 띄어쓰기·쉼표·`#` 구분(`parseTags`). 칸에서 Enter는 발행하지 않고 `, `를 붙여 다음 태그로 넘어간다(한글 조합 중 Enter는 무시) |
  | `publishAt` | "현재"면 `null`, "예약"이면 날짜·시각(아래 "예약 발행 화면") |
  | `isNotice` | "공지사항으로 등록" |
  | `coverPhotoId` | 본문 사진 블록의 [대표](3절) 지정. 본문의 `photo:<id>` 중 하나, 안 고르면 첫 사진, 사진이 없으면 `null`. 서버는 이 글의 사진인지 확인해 `posts.cover_photo_id`에 넣는다(2026-11-25 추가, 정민성) |

- **예약 발행 화면(#428, 2026-12-12 팀장, 명세 (1)-선택2):** 서버(#328) 규칙 그대로 화면을 붙였다.
  - **발행 시간 줄:** PC 창과 휴대폰 시트 모두 [현재]·[예약]. [예약]을 고르면 날짜·시각 칸(`datetime-local`, 내 컴퓨터 시각 기준)이 나오고 처음 값은 1시간 뒤(10분 단위로 올림), 고를 수 있는 범위는 5분 뒤 ~ 1년 안이다. 마지막 버튼 글자는 [발행] → [예약 발행].
  - **보낼 때:** 칸의 시각을 `toISOString()`(UTC)으로 바꿔 `publishAt`에 넣는다. 칸이 비었거나 5분 뒤보다 이르거나 1년보다 늦으면 보내지 않고 "예약 시각은 5분 뒤부터 1년 안으로 정해 주세요."(서버 문구와 같음). 창을 연 채 시간이 지나 서버가 400을 주면 그 문구를 그대로 보인다.
  - **예약이 끝나면:** 글쓰기 화면에 그대로 남고 "12월 20일 오후 6:00에 발행하도록 예약했어요. 임시저장 글에서 보거나 취소할 수 있어요." 안내. 편집기는 그 임시저장 글(새 `revision`)을 계속 들고 있어 [저장]은 같은 글을 덮어쓰고, 다시 [예약 발행]하면 시각이 바뀌며, [현재]로 [발행]하면 바로 발행된다.
  - **예약된 글을 불러오면:** 발행 창이 [예약]과 그 글의 예약 시각으로 열린다(`GET /api/posts/drafts/:id`의 `publishAt`). 이미 지난 시각이면 1시간 뒤로 다시 채운다.
  - **이미 발행한 글 고치기(`?edit=`):** 발행 시간 줄을 보이지 않는다(서버도 임시저장 글만 예약).
- **API:** `POST /api/posts/:id/publish`(임시저장 글을 발행), `If-Match`, `Idempotency-Key`.
- **서버 처리 순서:**
  1. 본인 글인지 확인(아니면 404).
  2. revision 확인.
  3. 0-1 검증(노드·마크 종류, 링크 `http(s)`만).
  4. `visibility`는 `public`·`neighbor`·`mutual`·`private`·`protected`를 받는다(#245·#254). 그 밖의 값은 400 "공개 범위는 public·neighbor·mutual·private·protected 중 하나로 보내 주세요." `protected`(보호)는 `password`(4~30자, 공백도 글자로 셈, bcrypt가 앞 72바이트만 읽으므로 72바이트 — 한글 24자 — 까지. 넘으면 400 "보호 글 비밀번호가 너무 길어요(한글 24자까지).")와 함께 보낸다 — 발행에서 빠지면 400 "보호 글 비밀번호를 입력해 주세요.", 고치기에서 빠지면 기존 비밀번호를 그대로 쓴다(원래 보호가 아니던 글이면 같은 400). 보호가 아닌데 `password`를 보내면 400 "보호 글이 아니면 비밀번호를 보내지 않아요.", 보호가 아닌 값으로 바꾸면 비밀번호는 지워진다.
  5. 본문 블록의 `photo:` id가 모두 이 사용자가 올린 사진(`media`)인지 확인하고 `post_media`에 이 글의 사진으로 묶는다(#136). 남의 사진·없는 id가 하나라도 있으면 400 "사진을 찾을 수 없어요. 다시 올려 주세요."(남의 카테고리와 같은 400이라 남의 사진이 있는지 드러나지 않음). 확인은 카테고리처럼 같은 묶음의 마지막 줄에서 한다. `file:` id도 같은 방식으로 이 사용자가 올린 파일인지 확인하고 묶는다(#149, 아니면 400 "파일을 찾을 수 없어요. 다시 올려 주세요."). `video:`는 동영상을 빼서(3-4) 없다.
  6. 처음 발행이면 `slug`를 만든다(제목에서 만들고 겹치면 뒤에 짧은 id를 붙임, 규칙은 최성원 `feat/backend-seo-url`). `status='PUBLISHED'`, `published_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`(예약이면 `publish_at`만 넣고 스케줄러가 시간이 되면 발행).
  7. `post_tags` 갈아끼우기.
  8. 성공 응답에 글 주소 `/blog/p/:slug`를 넣고, 화면은 그 주소로 이동한다(실측: 발행 후 글 보기 화면).
- **#75 첫 구현에서 정한 것(정민성, 2026-12-07):**
  - 본문: 위 "보낼 값"에 지금 편집기의 `title`·`doc`를 더해 보낸다(임시저장 뒤 고친 내용도 같이 발행). `options`는 `{ comment, like, search, share, external }`(모두 `boolean`).
  - 성공: 200 `{ data: { id, url }, revision }`. `slug`는 최성원 `feat/backend-seo-url` 함수가 생기기 전까지 비워 두므로 `url`은 지금 화면 주소 `/blog/p/<id>`다.
  - `categoryId`: 내 카테고리 id 또는 `null`. 남의·없는 카테고리면 400. 검사 뒤 그 카테고리가 지워지면 같은 `saveOnce` 묶음의 마지막 줄이 0줄이 되어 전체가 되돌려지고 같은 400이다(#73 삭제 409와 반대 방향).
  - `coverPhotoId`: 본문 `image`의 `src` `photo:<id>` 중 `<id>` 하나. 본문에 없는 id면 400. `null`이면 본문 첫 사진, 사진이 없으면 `null`로 저장한다. 사진이 이 사용자 `media`인지는 5번에서 본문 전체와 함께 확인한다.
  - `publishAt`(예약 발행, 명세 (1)-선택2, #318 정민성 2026-12-10): 없거나 `null`이면 바로 발행. ISO 8601 시각(예 `2026-12-20T18:00:00+09:00`)이면 **예약**: 글은 `DRAFT` 그대로 모든 칸(제목·본문·카테고리·태그·공개 범위·옵션·대표 사진·보호 비밀번호)을 저장하고 `publish_at`에 UTC로 적는다. 응답 `{ id, url, publishAt }`. 지금보다 5분 뒤 ~ 1년 안만(아니면 400 "예약 시각은 5분 뒤부터 1년 안으로 정해 주세요.", 형식이 아니면 400 "예약 시각을 날짜와 시각(ISO 8601)으로 보내 주세요.").
  - 예약 작업(5분마다)이 시간이 된 글을 발행한다: `published_at` = 예약 시각, 그 사이 카테고리가 지워졌으면 카테고리 없이. 최대 5분 늦게 보인다. 서식은 예약·발행하지 않는다.
  - 바꾸기: 아직 임시저장이므로 같은 `POST /:id/publish`를 다시(새 시각, 또는 `null`이면 바로 발행). 취소: `DELETE /api/posts/:id/schedule`(`If-Match`·`Idempotency-Key`) → 임시저장 글로 남음, 예약이 없으면 404 "예약된 글을 찾을 수 없어요.". 임시저장 목록·불러오기와 글 관리 `state=scheduled`(예약 시각 빠른 순)에 `publishAt`.
  - `keepDefault`(#341, 정민성 2026-12-10): `true`면 그 발행(예약 포함)이 **성공할 때만** 카테고리·주제·공개 범위·옵션을 `user_publish_defaults`(0009)에 덮어쓴다. 보호는 기본값으로 두지 않는다(공개 범위만 이전 값 유지, 처음이면 `public`). 페이지는 저장하지 않는다. `false`·생략은 그대로. 고치기(`PATCH /:id`)에서는 무시.
  - `published_at`은 `YYYY-MM-DDTHH:MM:SS.sssZ`(밀리초·`Z`까지)로 넣는다. 블로그 카테고리 목록의 `hasNew`(8-5)가 이 글자를 그대로 비교한다.
  - 임시저장 글만 발행한다. 이미 발행한 글·남의 글·없는 글은 404, revision이 다르면 409(`latestRevision`).
- **"이 설정을 기본값으로 유지":** `user_publish_defaults` 표(사용자당 한 줄)에 저장하고, 다음에 창을 열 때 `GET /api/posts/publish-defaults`로 채운다.
  - (#341) `GET /api/posts/publish-defaults`(로그인 필요) → `{ data: { categoryId, visibility, options, topic } }`. 저장한 적이 없으면 공개 범위는 콘텐츠 설정 "기본 글 상태"(공개 → `public`, 비공개 → `private`, 보호 → `protected`), 카테고리·주제 없음, 옵션 전부 켬. 저장한 카테고리가 그 뒤 지워졌으면 `categoryId: null`. 블로그 초기화는 기본값도 지운다.
- **수정 이력(명세 선택):** 발행한 글을 고칠 때마다 이전 내용을 `post_revisions`(0-2)에 남긴다. 필수를 끝낸 뒤 한다(정민성). **화면(연결됨, #332):** 내 글 ⋯ → [수정 이력] → 판 목록(제목·"고치기 전" 시각, 최신순) → 판을 누르면 제목·본문 → [이 판으로 되돌리기](확인 창, 지금 내용도 이력에 남음). 그사이 글이 바뀌었으면 "그사이 글이 바뀌었어요. 다시 시도해 주세요."(`components/blog/revisions-dialog.tsx`).
- **카테고리 목록:** `GET /api/categories`(본인 것만). 지금 화면은 "게시판" 하나만 고정으로 보여 준다.
- **태그(#74, 명세 (1)-필수2):**
  - 보낼 모양: `tags: string[]`(화면이 쉼표·`#`·띄어쓰기로 나눈 결과). 서버는 앞의 `#`와 앞뒤 공백을 지우고, 같은 태그는 하나로 합친다. 30개까지, 한 개 1~30자, 태그 안에 띄어쓰기·쉼표·`#`가 있으면 400.
  - 발행·수정 때 그 글의 `post_tags`를 통째로 갈아끼운다(`routes/tags.ts`의 `replaceTagWrites`). 같은 `saveOnce` 묶음의 **앞쪽**에 넣고, 글 주인·revision을 확인하는 `UPDATE posts`를 마지막에 둔다(실패하면 태그도 되돌려진다).
  - 화면 연결됨(#235): 블로그 왼쪽 사이드바 "태그"와 휴대폰 카테고리 창 아래 "태그"에 `#태그 (글 수)`. 내 블로그는 사이드바 설정의 태그 개수·순서(임의순은 섞음, 이름순 `name`, 인기순 `popular`), 남의 블로그는 인기순 30개. 태그를 누르면 `/blog/me?tag=` (남은 `/blog/u/:id?tag=`) → `GET /api/blogs/:userId/posts?tag=`의 글만, 제목은 `#태그`. 발행 창 추천은 아직 없다.
  - 태그 목록(사이드바 태그 모듈·발행 창 추천): `GET /api/tags?sort=popular|name`(내 블로그, 로그인 필요) · `GET /api/blogs/:userId/tags?sort=`(남이 보면 공개 글의 태그만, 로그인 없어도 됨) → `{ data: [{ tag, count }] }`. 발행한 글(`status='PUBLISHED'`, `deleted_at IS NULL`)만 센다. `popular`(기본)는 글 수가 많은 순, `name`은 이름순, 100개까지. 사이드바의 "임의순"은 화면이 섞는다.

### 1-4. 저장 개수 → 임시저장 글 목록

- **지금:** 빈 목록 "임시저장된 글이 없습니다."(`temp-save-list.tsx` `DRAFTS`)
- **API:**

  | 동작 | API |
  | --- | --- |
  | 목록 | `GET /api/posts/drafts?sort=latest\|oldest&cursor=` → `[{ id, title, savedAt, kind, publishAt }]` + `nextCursor`, 20개씩, 기본 최신순(`latest`), 본인 것만(과제 명세 필수: 페이지 나누기·정렬) |
  | 개수 | `GET /api/posts/drafts/count` → `{ count }` |
  | 줄 누르기(그 글 불러오기) | `GET /api/posts/drafts/:id` → `{ id, title, doc, savedAt }` + `revision` → 화면 상태 전체 교체 |
  | [편집] 후 줄마다 X | `DELETE /api/posts/drafts/:id`(`Idempotency-Key`) → `{ data: null }` |

- **삭제:** 행을 지운다(영구 삭제). 같은 묶음에서 이 글의 `post_media` 줄도 지운다(#136). 그래서 어느 글에도 안 쓰이게 된 사진을 지우는 일은 정리 작업(3-1, #201)이 한다.
  - 영구 삭제라 확인창을 띄운다([팀 공동작업규칙](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md) 6절).
- **화면에 쓸 값:** `savedAt`은 "2026.11.19 19:20" 형식, 오른쪽 상태 글자 "작성중".
- **예약 글(#428, 2026-12-12):** `publishAt`이 있는 줄은 상태 글자 "작성중" 대신 "예약 12.20 18:00"(강조색)이고, 그 아래 [예약 취소]가 있다. [예약 취소] → 확인 창 "예약을 취소할까요? 글은 임시저장 글로 남아요." → `GET /api/posts/drafts/:id`로 `revision`을 받아 `DELETE /api/posts/:id/schedule`(`If-Match`·`Idempotency-Key`) → 목록을 다시 읽고 "예약을 취소했어요." 그사이 발행됐거나 취소됐으면(404) 서버 문구를 보이고 목록을 다시 읽는다. 편집기에 열려 있는 글이면 다음 발행 창은 [현재]로 열린다.

### 1-5. (뺌) ⋮ 더보기 메뉴

티스토리에 없어 화면에서 뺐다(2026-11-20). 만들지 않는다.

### 1-6. 로고 "registro"(펜촉 아이콘)

블로그 첫 화면 `/blog`로 이동한다(앱 안 이동이라 테마가 유지됨, 이미 연결됨). 작성 중이면 "저장하지 않고 이동할까요?" 확인을 넣는다.

### 1-7. (뺌) 도움말 패널

티스토리에 없어 뺐다(2026-11-20).

---

## 2. 1행·2행 툴바

### 2-1. 블록 넣기 (인용구·구분선·소스코드·표·문단 +)

- **할 일:** 서버 작업 없음. 화면 상태만 바뀌고, 저장(1-1)할 때 함께 간다. 이미 완성됐다.
- **규칙:**
  - 넣은 블록은 고른 블록 바로 뒤에 들어가고 선택 상태가 된다.
  - 구분선 뒤에는 빈 문단이 생긴다.
  - 표는 3×3으로 시작한다.

### 2-2. 글자 서식 (문단 서식·서체·B/I/U/S·글자색·배경색·정렬·목록·특수문자·본문 링크)

- **지금:**
  - **블록 단위 값**은 블록의 `look`에 저장된다: 서식·서체·정렬·목록·색.
  - **본문 칸은 TipTap 편집기다(2026-12-09).** 굵게·기울임·밑줄·취소선 버튼은 TipTap 명령을 부르고, 서식은 TipTap JSON으로 저장된다(`rich-text-editable.tsx`). 마크다운 단축키(`# `, `- `, `> `, `**굵게**`)도 된다. 인용구 칸은 아직 브라우저 `document.execCommand`를 쓴다.
  - 저장할 때 문단 모양(소제목·정렬·목록·서체·크기·줄간격·글자색·배경색)은 노드와 `textStyle` 마크로 바뀐다. 서버가 받지 않는 노드·마크·값은 보내기 전에 뺀다(`utils/rich-doc.ts`, 서버 `post-document.ts`와 같은 표). 인용구·소스코드·구분선·표도 `blockquote`·`codeBlock`·`horizontalRule`·`table`로 저장되고, 수정하기에서 다시 블록으로 돌아온다(`utils/editor-doc.ts`).
  - 글 화면은 저장된 본문을 서식 그대로 그린다(`components/blog/rich-doc-view.tsx`). HTML로 넣지 않고 노드마다 React 요소로 만들어서, 글 속 텍스트가 태그가 되지 않는다(XSS 방지). 링크는 `http(s)`만 연다.
- **할 일(프론트, 과제 명세 필수):** `TextEditable`(`text-editable.tsx`)을 **TipTap** 편집기로 바꾼다(2026-12-03 결정, 0-1). 툴바 버튼 모양은 그대로 두고 TipTap 명령을 부른다. 글자 단위 서식은 TipTap 마크로 저장되므로 `document.execCommand`는 쓰지 않는다.
  - 구성: `StarterKit`(문단·굵게·기울임·취소선·목록·링크) + `Image`(블록 이미지, `loading="lazy"`). 링크는 스킴 없이 쓴 주소에 `https://`를 붙이고, `target="_blank"`와 `rel="noopener noreferrer nofollow"`를 단다(회원이 건 광고·스팸 링크에 사이트 신뢰를 넘기지 않기 위해). 0-1 표의 나머지 확장도 넣는다. 저장 형식은 TipTap JSON이고, 서버는 `type: "doc"`인 JSON만 받는다.
- **실행 취소·지우기(팀장 2026-12-16):** Ctrl+Z 실행 취소, Ctrl+Y·Ctrl+Shift+Z 다시 실행(글자·문단 추가·삭제·이동을 한 줄기로, `hooks/use-edit-history.ts`). 사진·표 등을 고르고 Delete·Backspace를 누르면 지워진다(`hooks/use-editor-keys.ts`). 화면만 바뀌고 API는 없다.
- **글자에 링크 걸기(2행):** 고른 글자에 링크를 건다. 고른 글자가 없으면 커서 자리에 주소를 링크로 넣는다. 사진·표에는 이 단추가 없다.
- **본문 링크:** 서버가 저장할 때 `href`가 `http(s)://`인지 다시 확인한다.
- **서체 글꼴 파일(완성):** 서체 목록 9개 중 기본서체(기기 글꼴)를 뺀 8개의 woff2 13개를 `front/public/fonts/`에 두었다(네이버 작성기가 쓰는 파일과 같은 것, 약 4.5MB). 연결은 `app/post-editor-fonts.css`, 이름은 토큰 `--pe-font-*`, 서체 이름 → 글꼴 표는 `post-editor-config.ts`의 `FONT_FAMILY`. 서버 작업 없음.
  - **라이선스 확인 필요:** 파일 안의 저작권 표기는 NAVER(2016~2019)이고 라이선스 문구는 비어 있다. 나눔글꼴·마루부리·나눔손글씨는 무료 공개 글꼴이지만, 배포 전에 네이버 한글한글 아름답게(hangeul.naver.com) 라이선스 원문을 확인하고 `public/fonts/`에 라이선스 파일을 함께 둔다.

### 2-2b. 마크다운 (1행 툴바 "마크다운", 2026-12-09)

- 누르면 창이 열린다. 왼쪽에 마크다운을 쓰면 오른쪽에 글 화면과 같은 모양으로 바로 미리 보인다. **본문에 넣기**를 누르면 본문 칸 하나로 들어가고, 이후로는 다른 본문처럼 TipTap 서식으로 저장된다.
- 변환은 공식 `@tiptap/markdown`(MIT)을 쓴다. 휴대폰은 ··· 도구 판에 같은 버튼이 있다.
- **인라인 코드(#606):** `` `코드` ``는 본문에서도 코드 서식으로 남는다(굵게·링크·글자색과 함께 쓸 수 있다). 본문 칸에서 바로 `` `코드` ``를 치거나 Ctrl+E를 눌러도 된다. 도구막대 버튼은 없다.

### 2-3. 맞춤법 (뺌)

- **2026-12-09 팀장 결정으로 맞춤법 기능을 뺐다.** 서버 API(`POST /api/spellcheck`)를 만들지 않고, 글쓰기의 맞춤법 버튼(PC 글자·표 도구막대, 휴대폰 더보기 판)과 검사 바(`spellcheck-bar.tsx`)를 지웠다.

### 2-4. (뺌) 스티커

네이버에만 있어 뺐다(2026-11-20).

### 2-5. (뺌) 라이브러리

네이버에만 있어 뺐다(2026-11-20). 사진을 넣어도 패널이 열리지 않는다.

### 2-6. (뺌) 템플릿

사용자 결정(2026-11-20)으로 템플릿 버튼·사이드바를 화면에서 뺐다. 만들지 않는다.

### 2-7. 링크 카드 (1행 "링크 카드")

- **주소 입력(팀장 2026-12-16):** `www.naver.com`처럼 앞부분 없이 적으면 `https://`를 붙인다(`utils/web-address.ts`, 본문 링크·블로그 관리 나의 링크도 같음).
- **지금(2026-12-11):** 주소를 넣고 [확인]·Enter → 서버 미리보기를 불러 TipTap `oglink` 노드(`url`·`title`·`description`·`image`·`siteName`·`align`)로 넣는다. 미리보기를 못 읽으면 주소만 넣고 "링크 정보를 읽지 못해 주소만 넣었어요."라고 알린다. 글 보기는 `LinkCard`(새 탭, `rel="noopener noreferrer nofollow"`)로 그린다.
- **API:** `POST /api/link-preview` `{ url }` → `{ title, description, image, siteName }`
- **서버(링크 미리보기, 남의 서버에 대신 접속하므로 안전 장치가 필수):**
  - http/https만, 아이디·비밀번호가 든 주소와 80·443 외 포트는 거절한다.
  - 주소의 IP를 먼저 조회해 사설·내부 주소(10.x, 127.x, 169.254.x, 172.16~31.x, 192.168.x, IPv6 내부 주소 등)면 접속하지 않는다(서버 내부망 노출 방지).
  - 리다이렉트는 3번까지, 각 단계마다 위 검사를 다시 한다. 5초 넘게 걸리면 끊고, 앞부분 64KB만 읽는다.
  - `<title>`(100자까지)과 `<meta name="description">`(300자까지)을 글자만 남겨 돌려준다. 실패해도 오류 대신 `{ status: "unavailable" }`로 답해 글쓰기는 계속된다.
  - **사설 IP 차단**(`publicPreviewAddress`): 서버가 내부망을 대신 열지 못하게 한다(SSRF 방지).
  - 시간 제한, 크기 제한.
- **저장:** 결과로 `type: "oglink"` 블록을 하나 더 만들어 저장한다. 프론트에 블록 종류 추가가 필요하다: `post-editor-config.ts`의 `BlockType`, `block-body.tsx`.
- **(#342, 정민성 2026-12-10) 서버 구현:** `POST /api/link-preview { url }`(로그인 필요, 사용자당 1분 20번 → 넘으면 429 "링크 미리보기를 너무 많이 요청했어요. 1분 후 다시 시도해 주세요.") → `{ data: { title, description, image, siteName } }`(없는 값은 `null`, 제목이 없으면 주소, 사이트 이름이 없으면 호스트). 페이지를 못 읽으면 200 `{ data: { status: "unavailable" } }`. 본문이 틀리면 400("주소를 입력해 주세요." / "주소를 글자로 보내 주세요." / "주소는 2048자까지 쓸 수 있어요.").
  - 안전 장치: http·https, 포트 80·443(또는 없음)만, `user:pass@` 주소·`localhost`·`.local`·`.internal` 이름 거절 → DoH(`cloudflare-dns.com`, A·AAAA)로 조회한 주소가 **하나라도** 사설·내부(IPv4 `0/8`·`10/8`·`100.64/10`·`127/8`·`169.254/16`·`172.16/12`·`192.0.0/24`·`192.88.99/24`·`192.168/16`·`198.18/15`·문서용·`224/4` 이상, IPv6는 전역 주소 `2000::/3`만 받고 그 안의 `2001::/32`(Teredo)·`2001:db8::/32`·`2002::/16`(6to4)도 거절, IPv4 사상 `::ffff:a.b.c.d`만 안의 IPv4로 판정)면 접속 안 함 → 리다이렉트 3번까지 단계마다 다시 검사(`redirect: "manual"`) → 5초·앞 64KB → `text/html`만 → og 태그 먼저, 없으면 `<title>`·description, 글자만(태그·엔티티·제어 문자 정리).

### 2-8. (뺌) 일정

네이버에만 있어 뺐다(2026-11-20).

### 2-9. 장소

- **지금:** 검색칸에 쓴 이름이 그대로 장소 블록 이름이 된다. 주소는 "연결 후 채워져요"로 표시된다.
- **API:**
  - `GET /api/places/search?q=` → `[{ id, name, address, lat, lng }]`
  - `GET /api/places/static-map?lat=&lng=` → 지도 이미지
- **서버:** 제공처는 네이버·구글 두 곳이다(2026-11-25 팀장 결정, 사용자가 고르고 각 회사 결과는 그 회사 지도에만 표시). 각 제공처의 장소 검색 API를 서버에서 호출한다(키는 `wrangler secret`, 로컬은 맨 위 `/.dev.vars`). 사용자당 요청 수를 제한한다.
- **구현 방향:** 지도·장소 검색 제공처(네이버·구글)는 서버에서만 부르고 비밀 키는 서버 환경 변수에 둔다. 앞단에는 이름·주소·좌표만 돌려준다. 제공처 응답이 없으면 비워 두고 지어내지 않는다(팀 규칙 6).
- **그릴 때:** 장소 이름·주소는 HTML이 아닌 글자로만 화면에 넣는다(0-1 "글자로만 그린다"). 서버는 길이만 확인한다.
- **"지도에 직접 표시":** 지도를 클릭한 좌표로 `{ name: "직접 표시한 위치", lat, lng }`를 만든다.

### 2-10. (뺌) 수식

티스토리에 없고, 지금 화면이 실제 수식 편집기처럼 동작하지 않아 뺐다(사용자 지시 2026-11-20). 다시 넣는다면 KaTeX(`katex`)로 미리보기를 그리고 수식 도구 버튼이 LaTeX 조각을 넣도록 처음부터 만든다.

### 2-11. (뺌) 번역

이번 과제에서 뺐다. 2행에서도 버튼을 없앴다.

---

## 3. 사진 · 파일

### 3-1. 사진 넣기 · 대표 · 교체

- **지금:** 고른 사진을 `blob:` 주소로 미리 본다. 첫 사진에 "대표" 표시가 붙는다.
- **[대표] (2026-12-11 연결):** 누른 사진이 대표가 되고, 발행·고치기에 `coverPhotoId`(그 사진 id)를 보낸다. 고르지 않으면 `null`(서버가 첫 사진). 고치기를 열면 서버의 `coverPhotoId` 사진에 표시가 붙는다.
- **API:** `POST /api/media/images`(multipart, 필드 `file`, `Idempotency-Key`, 로그인 필요) → 201 `{ id, width, height }`. 보기는 `GET /api/media/:id` → 사진 바이트.
- **서버는 사진을 디코딩·변환하지 않는다(#125, 팀장님 2026-12-07 결정).** `sharp`는 Workers에서 돌지 않고, Cloudflare Images는 확정 스택(R2만) 밖이며, CPU를 많이 쓰는 디코딩·변환은 요청마다 비용이 크다(측정 당시 무료 요금제 한도는 요청당 10ms). 회전 보정·크기 줄이기·WebP 변환은 화면이 canvas로 하고 올린다(원본을 그대로 올려도 된다. 아이폰 사파리는 canvas WebP 저장이 안 될 수 있어 JPG·PNG도 받는다).
- **서버 순서:**
  1. 로그인 확인, 크기 제한(사진 1장 10MB, 본문을 다 읽기 전에 `Content-Length`로 먼저 거름)
  2. **파일 앞부분 바이트로 실제 형식 확인**(확장자·브라우저가 보낸 종류는 믿지 않음): JPG(`FF D8 FF`)·PNG(`89 50 4E 47 0D 0A 1A 0A`)·WebP(`RIFF….WEBP`)만
  3. 파일 머리에서 가로·세로를 읽는다(JPEG SOF, PNG IHDR, WebP VP8·VP8L·VP8X). 둘 다 1920 이하만 받는다(넘으면 400, 화면이 긴 쪽을 1920으로 줄여 올림)
  4. **메타데이터 덩어리를 바이트 단위로 잘라 낸다**(위치 정보 등): JPEG `APP1`(EXIF·XMP)·`APP13`(IPTC)·`COM`, WebP `EXIF`·`XMP ` 조각(VP8X 표시 비트와 RIFF 길이도 고침), PNG `eXIf`·`tEXt`·`zTXt`·`iTXt`. JPEG의 사진 방향(Orientation)은 지우면 사진이 눕기 때문에 방향 값 하나만 남긴 작은 EXIF로 바꿔 넣는다. 색 정보(`APP2` ICC·`APP14` Adobe·PNG `iCCP`·`sRGB` 등)는 그대로 둔다
  5. R2에 쓰기, `media` 행 추가(`owner_id = 로그인 사용자`, `post_id` NULL, `mime`은 판별한 형식)
- **실패 문구:** "파일 이름을 확인할 수 없습니다. 다시 선택해 주세요." / "이미지는 10MB 이하만 올릴 수 있습니다." / "JPG·PNG·WebP 이미지만 올릴 수 있습니다." / HEIC(아이폰 기본)는 "HEIC 사진은 JPG로 바꿔서 올려 주세요." / "사진은 가로·세로 1920px 이하만 올릴 수 있습니다." / 머리가 깨진 파일은 "사진 파일이 손상되었습니다."
- **참고:**
  - 올린 직후의 사진은 아직 어느 글에도 묶이지 않은 상태로 둔다. 일정 시간 안에 글에 쓰이지 않은 사진은 주기적으로 지운다.
  - **저장 위치는 서버가 정한다:** `editor-media/<사용자 id>/<무작위 UUID>-<정리한 파일 이름>`. 파일 이름은 공백을 `-`로, 영문·숫자·`._-` 외 글자를 `-`로 바꾸고 96자까지 자른다. 사용자가 경로를 고르게 두면 남의 폴더에 덮어쓰거나 사이트를 파일 호스팅으로 쓸 수 있기 때문이다. 글을 저장할 때 본문 사진이 내 `media`인지 확인해 남의 파일을 붙이지 못하게 한다(글에 묶기 이슈).
  - `fileName`은 multipart의 파일 이름(1~180자). 저장 위치에는 위처럼 정리한 이름만 쓴다.
  - `GET /api/media/:id`는 판별해 둔 `Content-Type`, `X-Content-Type-Options: nosniff`로 준다.
  - **글에 사진 묶기(#136):** 임시저장·발행·고치기 때마다 본문 `photo:<id>` 목록으로 그 글의 `post_media`(글·사진 한 쌍씩)를 갈아끼운다. 같은 사진을 여러 글에 쓸 수 있다. 본문에서 사진을 빼면 그 글의 줄만 사라지고, 글을 휴지통에 보내도 줄은 남는다(되살리면 그대로). 임시저장 글을 영구 삭제하면 줄도 지운다.
  - **보기 권한(#136, 박세웅과 맞춤):** ① 글 밖에서 쓰는 사진(블로그 프로필 사진·커버 등)은 누구나 → ② 글에 쓰인 사진은 그 글 중 하나라도 보는 사람이 읽을 수 있으면(공개 발행 글은 누구나, 이웃공개·서로이웃공개 글은 그 글을 읽을 수 있는 이웃(#245), 비공개·임시저장·휴지통 글은 주인만) → ③ 아직 어느 글에도 안 쓰인 사진은 누구나(id는 무작위 UUID). 그 밖은 404. 누구나 보는 사진은 `public, max-age=31536000, immutable`(사진은 바뀌지 않고 바꾸면 새 id), 주인·이웃만 보는 사진은 `private, no-store`. ①은 블로그 프로필의 사진 네 칸(프로필 사진·커버·아이콘·파비콘, #376)이다.
  - **정리 작업:** 어느 글에도 안 쓰인(`post_media` 줄 없음·수정 이력 본문에도 없음(#374)·글 밖 사용 없음) 사진·동영상·파일을 **안 쓰인 지 7일** 뒤 지운다(#201, 매시 정각). 7일은 올린 날이 아니라 정리 작업이 처음 "안 쓰임"을 본 때(`media.unused_since`)부터 세고, 다시 글에 넣으면 표시가 풀린다. 임시저장 글·휴지통 글의 사진은 줄이 남아 있어 안 지운다. 편집 사본이 남은 원본은 안 지우고, 마지막 사본이 지워지면 원본도 같은 실행에서 지운다. ①의 사진(글 밖 사용)은 `USED_OUTSIDE_POSTS`로 빼므로, **프로필 사진처럼 글 밖에서 사진을 쓰는 기능은 같은 PR에서 그 표를 `USED_OUTSIDE_POSTS`에 더해야 한다**(안 더하면 7일 뒤 지워짐).
  - **CPU 시간·요금제(#129, 팀장님 2026-12-07):** 실제 Cloudflare Worker(무료 플랜)에서 재 보니 10MB 가까운 사진 올리기가 업로드를 Express 밖으로 뺀 뒤에도 CPU 27~146ms(보통 ~70ms)로 무료 한도(요청당 10ms)를 넘는다(수십 KB 사진은 2~8ms). 그래서 **운영은 Workers 유료 플랜(월 5달러, 요청당 CPU 기본 30초)으로 가정**하고, 배포 전에 팀장님이 요금제만 유료로 바꾼다. 측정값은 PR #129 검증 절(로컬 `pnpm dev`는 이 제한이 없음).
- **화면 연결:** `document-toolbar.tsx`의 `pickImages`에서 업로드 → 받은 id로 `src: "photo:<id>"`. 미리보기는 `GET /api/media/:id`로 그린다.
  - 업로드 중에는 블록에 진행 표시, 실패하면 "다시 올리기 / 빼기"를 띄운다.
- **대표:** 발행 때 `posts.cover_photo_id`. 대표 버튼은 그 사진 id로 바꾼다.
- **교체(2행 "교체"):** 새 사진 업로드(`POST /api/media/images`) → 블록 `src`를 `/api/media/<id>`로 교체 → 예전 사진은 다른 글에 쓰이지 않으면 삭제. 연결됨(2026-12-09): 사진(JPG·PNG·GIF·WEBP·HEIC)이 아니면 넣지 않고 "사진 파일(…)만 넣을 수 있어요."를 보인다. 사진 넣기 버튼도 같게 거른다. 전에는 txt도 받아 깨진 사진이 되고, 교체한 사진은 서버에 올라가지 않아 발행하면 빠졌다.
- **글에 묶이지 않은 사진:** 안 쓰인 지 7일 지나면 정리 작업(cron, #201)이 지운다(위 "정리 작업").

### 3-2. 사진 편집기 "SmartEditor"

- **크기(2026-12-15):** 편집기에서 고른 너비가 글쓰기와 글 화면에도 그대로 보인다(image.width). 글쓰기에서 사진을 고르면 점을 끌어 바로 줄이고 키울 수 있다. 편집 화면은 사진 전체가 늘 보인다. 편집 화면의 '크기'에도 같은 점이 있고 점선이 글의 전체 너비다(2026-12-16). 크기만 바꾸면 새 사진을 만들지 않고 `width`·`height`만 저장하고, 너비를 정하지 않은 사진은 글쓰기에서도 원래 크기로 보인다.
- **지금(2026-12-11):** 도구 10개가 모두 실제로 사진을 바꾼다. 가운데 화면은 결과를 canvas로 그려 보여 준다(회전·좌우 반전·대비·채도는 vscodereader/Diary-Project 사진 편집기를 따름).
  - 크기(가로 400~1200) · 자르기(밝은 영역만 남음: 모서리·테두리를 끌어 크기, 안쪽을 끌어 자리. 비율을 고르면 비율 유지) · 필터(흑백 · 세피아) · 보정(밝기 · 대비 · 채도) · 회전(오른쪽 90° · 좌우 반전). 클립 도구는 회전으로 바꿨다(2026-12-11 팀장 결정).
  - 액자: 적용 안함 · 하얀 · 검은 · 둥근(모서리 둥글게) · 투명 모서리(가장자리가 하얗게 흐려짐, JPEG라 투명 대신 흰색) · 낡은(갈색 테두리 + 세피아) · 종이(아래가 넓은 크림색 테두리).
  - 서명: 없음 · 텍스트(30자) · 날짜(오늘 YYYY.MM.DD), 사진 오른쪽 아래.
  - 모자이크: 사각 · 원, 세기 1~8, 사진 위를 끌어 상자를 그린다. 텍스트: 글자(40자)와 꾸밈 12가지를 고르고 사진을 누른 자리에 넣는다. 스티커: 감정 · 꾸미기 · 기념일 · 시즈널 이모지 8개씩, 누른 자리에 붙인다. 넣은 것은 패널 목록의 [X]로 뺀다.
  - 아래 줄: 실행 취소 · 다시 실행(50단계) · 원본으로 · 저장(=[완료]).
  - [완료] → 캔버스로 그려 JPEG로 `editedFrom`과 함께 올리고 블록 `src`를 새 사진으로 바꾼다("편집한 사진을 저장했어요."). 바꾼 것이 없으면 그냥 닫는다.
- **편집은 화면(브라우저)에서 한다(#125, 팀장님 2026-12-07 결정).** 서버는 사진을 디코딩·변환하지 않으므로(3-1) resize·crop·회전·밝기·필터·액자·모자이크·서명·텍스트·스티커는 모두 화면이 canvas로 그려 새 사진 파일을 만든다.
- **API:** 편집 결과를 3-1과 같은 `POST /api/media/images`로 새 사진으로 올리고, 글자 칸 `editedFrom=<원본 사진 id>`를 함께 보내 `edited_from`을 기록한다(#347). 내 사진만 되고, 남의 사진·파일·없는 id·빈 값은 400 "편집할 원본 사진을 찾을 수 없어요.". 사본을 다시 편집하면 맨 처음 원본을 적는다(응답 `editedFrom`도 그 id). 서버 검사(형식·10MB·1920·메타데이터 잘라 내기)는 3-1과 같다.
- **저장 방식:** 원본은 그대로 두고 편집한 결과를 새 사진으로 저장한다. 새 사진에 `edited_from = 원본 id`를 기록하고, 원본은 마지막 사본이 지워질 때 함께 지운다(정리 작업 #201). 편집 내용(JSON)은 저장하지 않는다(#347: 담을 열이 없고, 실행 취소·원본으로는 화면 상태만 바꿈).
- **[완료]:** 블록 `src`를 새 id로 바꾼다. **[취소]:** 아무것도 보내지 않는다. 아래 줄의 실행 취소 · 다시 실행 · 원본으로는 화면 상태만 바뀐다.

### 3-3. 사진 크기 창 (2행 "크기")

- **W·H:** 화면 표시 크기라 블록에 `width`를 저장한다. 서버는 숫자 범위만 검증(100~1920).
- **모든사진 적용:** 같은 글의 모든 사진 블록에 같은 값을 넣는다.

### 3-4. (뺌) 동영상

티스토리 툴바에 없어 뺐다(2026-11-20).

### 3-5. 파일

- **지금:** 10MB 넘는 파일은 화면에서 막는다. 서버 연결됨(#235): [내 컴퓨터]로 고르면 먼저 `POST /api/media/files`로 올리고("파일을 올리는 중이에요…" → "파일을 첨부했어요.", 실패하면 서버 문장), 본문에 파일 이름 블록이 들어간다. 발행할 때 그 블록은 `{ type: "file", attrs: { src: "file:<id>", name, size } }`로 간다. 수정 화면에서도 파일 블록이 그대로 돌아온다. 글 보기는 본문 아래 "첨부파일 n" 목록(이름·크기)을 그리고, 이름을 누르면 `GET /api/media/:id/download`로 내려받는다. vite 개발 모드는 올리지 않고 이름 블록만 넣는다.
- **API:** `POST /api/media/files`(multipart, 필드 `file`, `Idempotency-Key`, 로그인 필요) → 201 `{ id, fileName, bytes }`. 내려받기는 `GET /api/media/:id/download`.
- **서버(#149):**
  - 사진처럼 Express 밖에서 `Request.formData()`로 받는다(10MB 본문을 Express로 읽으면 CPU가 큼, #129). 요청 입구·중복 저장 키도 사진과 같다.
  - 10MB 제한(화면과 같은 상수), 넘으면 413 "파일은 10MB 이하만 올릴 수 있습니다."
  - **실행 파일 거부:** 확장자(`.exe` `.msi` `.bat` `.cmd` `.com` `.scr` `.pif` `.ps1` `.vbs` `.js` `.jar` `.apk` `.dll` `.sh` `.app` 등)와, **확장자를 바꿔도** 앞부분 바이트(Windows `MZ`, Linux `ELF`, macOS Mach-O)로 판별해 400 "실행 파일은 올릴 수 없습니다."
  - 저장 위치는 서버가 정함(`editor-media/<사용자 id>/<무작위 UUID>-<정리한 파일 이름>`, 사진과 같은 정리 규칙). 원래 이름(1~180자)은 `media.file_name`, `kind = 'FILE'`, `mime`은 `application/octet-stream` 고정. 파일 내용은 건드리지 않는다.
  - 본문 `file:<id>`은 사진처럼 `post_media`에 묶는다(1-3 5번).
  - **내려받기 권한:** 글에 쓰인 파일은 그 글 중 하나라도 보는 사람이 읽을 수 있으면(공개 발행 글은 누구나, 비공개·임시저장·휴지통 글은 주인만), **아직 어느 글에도 안 쓰인 파일은 주인만**(사진과 다름, "본인 글의 파일만"). 그 밖은 404.
  - 내려받기 헤더: `Content-Type: application/octet-stream`, `Content-Disposition: attachment; filename*=UTF-8''<원래 이름>`(한글 이름 안 깨짐), `X-Content-Type-Options: nosniff`. 누구나 받는 파일은 1년 캐시, 주인만 받는 파일은 `private, no-store`.

---

## 4. 블록 공통

| 버튼 | 지금 | 할 일 |
| --- | --- | --- |
| 떠 있는 툴바 정렬 순환·작게/문서 너비/옆트임·코드 배경·지도 형식 | 블록 값 변경(완성) | 서버 작업 없음. 저장(1-1) 때 함께 간다. 정렬은 사진·구분선·장소·파일·링크 카드·표·코드 블록·인용구 모두 노드의 `align`(left·center·right, 왼쪽이면 안 보냄)으로 저장되고, 다시 열 때와 블로그 글 보기에서도 같은 정렬로 보인다(정민성 TipTap 리뷰 ①, 2026-12-11). 글 보기의 구분선은 글쓰기와 같은 모양(기본은 짧은 선, `line2`~`line7`은 점선·이중선 등)으로 그려 정렬이 보인다(#413). 파일은 글 보기에서 본문 아래 첨부 목록으로 따로 보인다 |
| 사진 속성 툴바 [글자처럼 변환] | 사진을 글자 한 줄 높이로 줄여 줄 안에 둔다(`arrange: inline`, 다시 누르면 문서 너비). "사진을 글자처럼 바꿨어요."(완성, 2026-12-11) | 글 보기도 같은 크기로 그린다 |
| 표 속성 툴바 [표 너비] | 문서 너비 ↔ 내용 너비(`table.width` full·auto). "표를 내용 너비로 바꿨어요."(완성, 2026-12-11) | 글 보기도 같은 너비. 예전 글(값 없음)은 내용 너비 |
| 삭제(휴지통) | 블록 제거(완성) | 사진·동영상·파일이면 글에 묶이기 전 `media`는 정리 작업이 지운다(3-1) |
| 끌어 옮기기 | 블록 순서 변경, 원래 자리 흐림·편집기 회색 바탕(완성) | 서버 작업 없음 |
| 표 + (열·행 추가) | 화면에서 추가(완성) | 서버는 표 최대 크기 검증(예: 20×50) |
| 표 테두리·표 스타일·셀 배경색 | 고른 값이 블록 `variant`/화면에 반영(일부) | 저장하려면 TipTap `table`·`tableCell` 노드 속성에 `border`·`cellBg`를 더한다(0-1) |

---

## 5. 테마 · 오른쪽 아래

| 버튼 | 지금 | 할 일 |
| --- | --- | --- |
| 테마(저장 왼쪽 해·달 버튼) | 라이트/다크를 바꾼다. 블로그 화면과 같은 설정(`contexts/theme.tsx`). 브라우저 저장소를 쓰지 않으므로(팀 규칙 6) 새로고침하면 라이트로 돌아간다 | 계정에 저장: `PATCH /api/me { theme }`(#115). **`Idempotency-Key`·`If-Match`(revision)는 보내지 않는다**(0절 쓰기 규칙의 예외: 값 하나를 정하는 요청이라 두 번 보내도 같고, 해·달 버튼은 마지막에 누른 값이 남는 게 맞다, #115 리뷰). 로그인·가입 응답에는 `theme`이 없으므로 로그인·가입한 뒤와 새로고침 때 `GET /api/me`의 `theme`으로 시작 |
| 보기 전환(PC → 모바일 → 태블릿) | 글 영역 폭 886 / 360 / 640(완성) | 서버 작업 없음 |

---

## 6. 연결할 때 프론트에서 바꿀 곳 (요약)

| 파일 | 바꿀 것 |
| --- | --- |
| `components/text-editable.tsx`·`block-body.tsx`, `utils/post-editor-config.ts` | TipTap 편집기로 바꾸기, `Block` 타입을 TipTap JSON으로(0-1, 2-2, 과제 명세 필수) |
| 사진을 그리는 모든 화면(글 보기·피드·목록·카드) | 연결됨(#464): 모든 `<img>`에 `loading`. 목록·본문(글머리 첫 사진 제외, #624)·관리·온보딩 사진은 `lazy`, 첫 화면 맨 위에 늘 보이는 것(위 막대·옆 카드·아래 탭의 내 사진, 블로그 커버, 블로그 정보 설정·홈 편집의 프로필, 사진 편집 창)은 `eager`. `test/img-loading.test.ts`가 빠진 `<img>`를 막는다 |
| `hooks/use-post-editor.ts` | 글 id·revision 상태 추가, 1-1 자동저장 효과, `changedAt` → 성공 시각 |
| `editor-top-bar.tsx` | 저장(1-2), 개수 API, 발행한 글이면 저장·개수 숨기기 |
| `publish-layer.tsx` | 카테고리·기본값 불러오기, [발행] API(1-3) |
| `temp-save-list.tsx` | `DRAFTS` → API 목록·불러오기·삭제(1-4) |
| `document-toolbar.tsx` · `property-toolbar.tsx` | 사진 업로드·교체(3-1) |
| `file-popup.tsx` | 업로드 API(3-5) — 연결됨(#235, `s.addFile`) |
| `photo-editor-overlay.tsx` | 편집 API(3-2) |
| `place-popup.tsx` · `oglink-layer.tsx` | 검색·미리보기 API(2-9·2-7) |
| `mobile-*.tsx` (휴대폰 배치) | 같은 상태·같은 API를 쓴다. 등록 시트(`mobile-publish-sheet.tsx`)는 1-3 발행 API, 아래 줄 저장·개수는 1-2, 사진 버튼은 3-1. 휴대폰 판정은 `hooks/use-phone-layout.ts`(CSS `--layout`) |
| 새 파일 `lib/post-client.ts` | 모든 API 호출을 한곳에. 공통 함수 하나가: 쓰기 요청이면 새 `Idempotency-Key`(재시도는 같은 키)·`If-Match`(revision)를 붙이고, 응답이 실패면 `error` 문구로 오류를 던지고(연결 실패는 "인터넷 연결을 확인해 주세요."), 409면 `latestRevision`을 함께 넘긴다 |

**테스트:** 화면 동작은 `front/test/post-editor.test.tsx`에 있다. API를 붙이면 같은 파일에 "비로그인 401, 남의 글 404, revision 다르면 409, 같은 Idempotency-Key 두 번이면 한 번만 저장"을 더한다([팀 공동작업규칙](https://github.com/Full-Stack-Team1/.github/blob/main/AGENTS.md) 2절).

---

## 7. 티스토리 작성기 버튼 정리 (2026-11-20 관찰)

아이콘은 티스토리 편집기 묶음(`KEDITOR-0.7.21/image/editor-icons@2x.png`)에서 확인했다. 확인 못 한 아이콘은 "미확인"이라고 적었다.

| 티스토리 버튼 | 아이콘 | 누르면 | 우리 화면 |
| --- | --- | --- | --- |
| 첨부 ▾ | 미확인 | 사진 / 파일 / 슬라이드쇼(최대 15장) | 사진·파일 있음. 슬라이드쇼 없음 |
| 문단모양 ▾ | 글자 "본문2" | 제목1~3, 본문1~3 | 문단 서식 ▾ |
| 글꼴 ▾ | 글자 "기본서체" | 기본서체·본고딕 R/L·나눔고딕·본명조·궁서 | 서체 ▾ |
| 굵게·기울임·밑줄·취소선 | B · I · U · S | 글자 꾸미기 | 같음 |
| 글자색 ▾ / 배경색 ▾ | T+빨간 네모 / 미확인 | 35색 팔레트 + 색상코드 입력 | 같음(팔레트 61색) |
| 정렬 4개 | 가로줄 묶음 | 왼·가운데·오른쪽·양쪽 | 정렬 ▾ 하나 |
| 인용 ▾ | 큰따옴표 "66" | 모양 1~3, 해제 | 인용구 ▾(6모양) |
| 테이블 ▾ | 격자 | 격자에서 크기 골라 표 넣기 | 표(3×3으로 시작) |
| 링크 | 사슬 | 주소·새창으로 열기·확인 | 링크 |
| 리스트 ▾ | 미확인 | 점·빈 원·숫자·해제 | 목록 |
| 구분선 ▾ | 가로선 | 모양 1~8 | 구분선 ▾(8모양) |
| 더보기 ▾ | ⋮ | 서식·접은글·특수문자·코드블럭·HTML블럭·플러그인·광고·단축키 | 특수문자(2행)·소스코드(1행)만 |
| 장소 | 지도 핀 | 장소 검색 → 장소 블록 | 장소 |
| 기본모드 ▾ | 글자 | 기본모드 / 마크다운 / HTML | 없음 |
| 미리보기 | 글자 | 발행 모양 미리보기 | 없음 |
| 맞춤법 | 글자 | 틀린 곳 표시, 넘기기·수정·종료 | 뺌(2-3) |
| 임시저장 \| 0 | 글자 | 임시저장 / 목록 | 저장 \| 0 (1-2·1-4) |
| 완료 | 글자 | 발행 설정 창(제목이 비면 제목 칸이 빨개짐) | 발행(1-3) |

**티스토리에만 있어 아직 안 만든 것:** 슬라이드쇼·접은글·HTML블럭·서식·플러그인·광고·단축키·마크다운/HTML 모드·미리보기. 이 가운데 마크다운 미리보기는 과제 명세 선택 항목이라 필수를 끝낸 뒤 만든다(0-1). 나머지는 넣을지 사용자가 정한다.

---

## 8. 블로그 화면 (/blog, 사이트 첫 화면, 2026-11-20)

지금은 **더미 데이터**(`front/src/dummy/blog.ts`, 사진은 `front/public/dummy/*.svg`로 그린 그림. 글쓰기 화면의 더미는 `front/src/dummy/post-editor.ts`)로 그린다. 공감·댓글·이웃추가·숨기기·보기 방식은 이 탭 안에서만 바뀌고 서버에는 아무것도 보내지 않는다.

- **휴대폰 배치:** 사용자가 찍은 네이버 블로그 앱 사진(글 화면·내 블로그 화면)을 따른다.
- **넓은 화면:** 티스토리 블로그(왼쪽 사이드바 + 가운데 본문)를 따른다.
- **글 사진 크게 보기(#608, 2026-12-20):** 글 화면(로그아웃 글 화면 포함)의 본문 사진을 누르거나 초점을 두고 Enter를 누르면 어두운 바탕 위에 화면에 맞춰 크게 보인다. 여러 장이면 "2 / 5"와 이전·다음 버튼, 키보드 ← →, 휴대폰은 옆으로 밀기. 사진 설명이 있으면 아래에 보인다. ✕·바탕·Esc로 닫으면 누른 사진으로 초점이 돌아간다. 편집기 미리보기·휴지통·수정 이력에서는 열리지 않는다. 서버 호출 없음.
- **색:** 우리 테마(검정)를 쓴다.
- **화면 코드:** 화면마다 `front/src/screens/blog-*/`(틀은 `screens/blog/`), 여러 화면이 같이 쓰는 부품은 `front/src/components/blog/`, 상태 공유는 `front/src/contexts/blog-context.ts`
- **규칙 함수:** `front/src/utils/blog-view.ts`(누가 어떤 글을 보나, 피드 순서, 시간 표시)
- **주소:** `front/src/utils/blog-routes.ts`

### 유저 시나리오 A·B에서 고친 것 (2026-12-12, #471)

세웅 님 B 파트(#447)·민성 님 A 파트(#425) 유저 시나리오에서 찾은 문제를 이렇게 고쳤다. 자세한 원인은 각 시나리오 문서의 "발견한 문제".

| 화면 | 지금 동작 |
| --- | --- |
| 오른쪽 아래 [맨 위로] | 메시지 버튼이 있으면 그 위에 뜬다(같은 자리에 덮여 안 눌리던 것) |
| 내 블로그(서버 로그인) | 로그인하면 연습용 글·방문 수·분류를 먼저 지우고, 글·통계·카테고리는 실패하면 세 번까지 다시 읽는다(가짜 글이 보이지 않음) |
| PC 머리말(625~715px) | 검색 칸이 먼저 줄어들고 계정 이름은 한 줄로 |
| 관리 홈 "최근 7일 통계" | 인기글 칸이 400px보다 좁아지면 유입 채널·키워드가 아래로 |
| 관리 > 댓글·방명록 설정 스팸필터 | 칸이 220px보다 좁아지면 다음 줄로(×·[추가]가 옆 칸에 가려지지 않음) |
| 홈편집 계정 메뉴 | 메뉴가 열려 있는 동안 위 막대가 홈편집 막대 위로 |
| 관리 > 블로그 설정 "표시 시간" | 내가 보는 글·목록·관리 시각을 그 시간대로(로그인 때 `GET /api/blog/settings`로 읽고, 저장하면 바로) |
| 설정 > 기본 서체 | 새 글·새 블록이 그 서체·크기로 시작 |
| 설정 > 콘텐츠 공유 | 글 보기가 작성자 설정(`GET /api/blogs/:id` `contentShare`)대로: 오른쪽 버튼 막기, 복사하면 "출처: 블로그 이름 글 주소" 붙이기, 글 아래 CCL 줄. 내 글에는 막기·출처를 하지 않음 |
| CCL | 관리 > 콘텐츠 설정과 설정 > 콘텐츠 공유 설정이 같은 값(서버가 둘 다 바꿈) |
| 댓글 [답글] | 그 댓글의 답글(`parentId`)로 저장, 입력칸 위에 "○○님에게 답글 [취소]". 답글과 지운 댓글에는 [답글] 없음 |
| 지운 댓글 | 이름·사진 없이 "삭제된 댓글이에요."와 시각만 |
| `/blog/u/<내 id>` | `/blog/me`와 같이 내 글이 보임 |
| 휴대폰 글 `#comments`(댓글 모음에서) | 글을 열고 댓글 창을 연다 |
| 스팸 필터에 걸린 댓글 | 쓴 사람 화면에는 이번에 쓴 댓글이 그대로 남음(다시 읽으면 사라짐, 서버가 알려 주지 않는 것과 같은 약속) |
| 방명록 | 댓글과 같은 스팸 필터, 걸리면 주인의 방명록 휴지통으로 |
| 이웃추가·끊기 | 그 블로그의 "n명의 이웃"을 바로 다시 받음 |
| 이달의 블로그 | 내 블로그에는 이웃 버튼 없음 |
| 홈편집 인기글/대표글 > 대표글 | 내 공개 글을 3개까지 골라 [적용] → `PATCH /api/blog/settings { featured }`, 블로그 홈 소개 아래 "대표글" |
| 관리 > 글 휴지통 (`/blog/manage/posts/trash`) | 지운 글·공지·페이지와 완전 삭제될 때, 골라서 [복구]. 제목을 누르면 지운 글의 본문과 사진을 읽고 그 창에서도 [복구](2026-12-15, `GET /api/manage/trash/:id`). 줄 오른쪽 휴지통 아이콘 → 확인 창 → 바로 완전 삭제(2026-12-15, `DELETE /api/manage/trash`). 30일 지나면 서버가 1시간마다 완전 삭제(약관 제9조) |
| 관리 > 공지·페이지·서식 쓰기 (`/blog/write?type=…`) | 첫 저장에 `kind`(page·template), 공지는 `isNotice`로 발행. 서식은 [발행]을 누르면 저장만 하고 서식 관리로 |
| 글쓰기 [발행] | 보내는 중에는 다시 눌러도 한 번만 |

### 8-0. 주소

| 주소 | 화면 |
| --- | --- |
| `/blog` | 홈 피드(남의 공개 글) |
| `/blog/me` (`?category=`) | 내 블로그 |
| `/blog/u/:userId` | 남의 블로그 |
| `/blog/p/:slug` | 글 하나(슬러그 주소, 과제 명세 필수). id 주소도 열리고, 화면 안 링크·[공유] 주소는 슬러그 주소(#464) |
| `/login` · `/signup` | 로그인 · 회원가입(만들 화면. `/login`의 Google 버튼은 #45, 이메일·비밀번호 칸과 회원가입은 새로) |
| 관리자 페이지 | 신고 댓글 처리·사용자 역할 변경(명세 선택, 주소는 만들 때 정함) |
| `/blog/me/edit` | 홈편집 |
| `/blog/me/neighbors` | 이웃목록 |
| `/blog/me/stats` | 통계 |
| `/blog/me/comments` | 내 글에 달린 댓글 |
| `/blog/explore` | 탐색 |
| `/blog/notice` | 알림 |

### 8-1. 공개/비공개 규칙 (사용자 2026-11-20)

**글마다** 공개 범위를 정한다: 공개(`public`)·이웃공개(`neighbor`)·서로이웃공개(`mutual`)·비공개(`private`).

| 보는 사람 | 보이는 글 |
| --- | --- |
| 작성자 본인 | 자기 블로그에서 모든 글 |
| 작성자를 이웃으로 추가한 사람 | 공개 글 + 이웃공개 글(#245, `neighbors`에 `user_id`=보는 사람, `target_id`=작성자) |
| 작성자와 서로 이웃 | 공개 글 + 이웃공개 글 + 서로이웃공개 글(양쪽 줄이 다 있을 때) |
| 다른 사람·비로그인 | 공개 글만. 전부 비공개면 목록이 비어 있다 |
| 누구나(보호 글, #254) | 블로그 목록에 **제목만**(요약·대표 사진 없음), 글을 열면 본문 없이 `protected: true`. 비밀번호를 맞히면(`POST /api/posts/:id/unlock`) 본문. **화면(연결됨):** 제목·날짜 아래 🔒 "보호된 글이에요. 비밀번호를 입력해 주세요." + 비밀번호 칸 + [확인](4자 미만이면 꺼짐). 틀리면 "비밀번호가 맞지 않아요.", 1분 10번 넘으면 서버 문구. 맞히면 그 자리에서 글 전체(공감·댓글 포함). 기억하지 않아서 다시 열면 다시 묻는다. 로그인 안 한 사람은 로그인 안내(`screens/blog-post/components/protected-gate.tsx`) |

**서버에서 반드시 같은 규칙으로 거른다.** 화면에서 숨기는 것만으로는 막히지 않는다.

```js
// GET /api/blogs/:userId/posts?category=&sort=&cursor=
const where = { userId: req.params.userId, ...(req.params.userId === res.locals.userId ? {} : { visibility: "public" }) };  // 값은 0-2절 표와 같은 소문자
// GET /api/posts/:id — 비공개이고 작성자가 아니면 404 (있다는 것도 알리지 않는다)
// 이웃공개·서로이웃공개(#245)는 위 표대로 neighbors를 함께 본다 — 서버는 posts-schema.ts의 canRead·readableSql
```

- 표: 0-2절 `posts.visibility`(소문자, 기본 `private`). 이웃공개·서로이웃공개(#245, 정민성 2026-12-09): 이웃 관계는 저장하지 않고 읽을 때마다 `neighbors`(0022)를 보므로, 이웃을 끊으면 바로 못 본다. 같은 규칙을 글 읽기·블로그 글 목록·태그·카테고리 글 수·글 속 사진과 파일·댓글·신고에 쓴다(서버 `canRead`·`readableSql`). 못 보면 비공개 글처럼 404.
- 테스트: `front/test/blog.test.tsx` "공개/비공개 규칙" 5개와 같은 경우를 API 테스트로도 넣는다.

### 8-2. 홈 피드 · ♡ · 보내기 · ⋯

- **서버에 로그인하면 지어낸 사람들의 예시 글은 뺀다:** `GET /api/feed`가 답하면 예시 글(id가 UUID가 아닌 것)을 지우고 진짜 글만 이웃새글·인기글·탐색에 보인다.

| 버튼 | 지금 | 서버 |
| --- | --- | --- |
| blog ⌄ | 홈 피드 · 내 블로그 · 글쓰기로 가는 목록(**사진에 없어 임시로 만든 것, 확인 필요**) | 없음 |
| 🔍 | 탐색 화면으로 | 8-9 |
| 핫토픽 카드(맨 위) | 좌우로 밀거나 아래 점을 눌러 넘긴다. 카드를 누르면 그 글(`/blog/p/:id`), 뒤로 오면 보던 카드와 피드 위치 그대로 | `GET /api/home/hot-topics`(8-10, 2026-12-09 연결). 서버에 로그인하면 `HOT_TOPICS`를 서버 값으로 바꾼다(`loadHome`). 핫토픽이 없으면 카드를 그리지 않는다 |
| ☰ | 카테고리 창 | 8-5 |
| ♡ | 공감 켜기/끄기, 수 +1 | `POST/DELETE /api/posts/:id/like` → `post_likes(user_id, post_id)` PK로 중복 방지. 응답은 `{ liked, likeCount }`. 서버 글은 글·목록·피드를 불러올 때 `GET /api/post-counts?ids=`(50개씩)로 공감 수·내 공감 여부·댓글 수를 받아 ♡ 색과 수, 💬 수를 그린다(새로고침해도 유지. 댓글을 연 글은 불러온 댓글로 센다). 공감 허용을 끈 글은 "공감을 허용하지 않은 글이에요." 알림. 글쓴이는 "님이 글에 공감했어요." 알림을 한 사람·한 글마다 한 번 받는다 |
| 💬 | 댓글 창 | 8-3 |
| 보내기 | 휴대폰은 공유 창(`navigator.share`), PC는 주소 복사 | 공유 수를 세려면 `POST /api/posts/:id/share` |
| ⋯ (남의 글) | 이 추천 더 보지 않기(그 글 숨김) · 이 블로그 추천받지 않기(그 블로그 숨김) · 신고하기 | `POST /api/feed/hide { postId \| userId }` → `feed_hidden`, `POST /api/reports { targetType: "post", targetId, reason }` |
| ⋯ (내 글) | 수정하기 · 삭제하기 | 수정은 글쓰기 화면에 글 불러오기(1-1), 삭제는 1-4와 같은 확인 후 삭제 |
| [이웃추가] | 이웃 켜기/끄기 | 8-7 |

**맨 위 핫토픽 (팀장 2026-12-07, #126):** 휴대폰 홈 피드 맨 위에 둔다. 주제마다 아래로 쌓지 않고 "오늘의 블로그"(8-10) 같은 큰 사진 카드(사진 · “제목” · 블로그 이름 · 오른쪽 위 주제)를 한 장씩 좌우로 넘긴다. 제목줄은 "핫토픽 › 지금 카드의 주제".

- 카드는 모든 핫토픽의 공개 글을 주제 순서대로 한 줄로 이은 것이다.
- 보던 카드 번호는 이 화면의 기록(history state)에만 둔다(브라우저 저장소 아님). 그래서 글에서 [뒤로]나 브라우저 뒤로로 오면 같은 카드와 같은 스크롤 위치가 보인다.

**피드 목록:** `GET /api/feed?cursor=`

- 내가 아닌 사람의 **공개 글**을 최신순으로 준다. 내가 숨긴 글과 숨긴 블로그는 뺀다.
- 내가 이웃으로 추가하지 않은 블로그의 글은 `recommended: true`로 표시한다. 화면은 이 글 위에 "당신을 위한 추천글"을 붙인다.

### 8-3. 댓글

- **창:** "댓글 n" · [글보기] · 목록 · 답글은 회색 들여쓰기 · ↑ 첫 댓글로 이동 · 입력 + [등록](빈 칸이면 비활성).
- **API:**
  - `GET /api/posts/:id/comments`
  - `POST /api/posts/:id/comments { text, parentId? }`(3000자까지). 글 주인과(답글이면 답한 댓글의 작성자도) 🔔 알림 "님이 댓글을 남겼어요."를 받는다. 내가 쓴 것은 나에게 알리지 않는다. 답한 댓글의 작성자가 그 글을 이제 읽을 수 없으면(비공개로 바뀜, 이웃을 끊은 이웃공개 글 등) 알리지 않는다(#322)
  - `POST/DELETE /api/comments/:id/like` → `{ liked, likeCount }`(#261, `Idempotency-Key` 필요). 화면의 ♡(공감 n)가 이 주소를 부르고, 응답의 `liked`·`likeCount`로 버튼을 다시 그린다. 이미 누른 것을 또 누르거나 안 누른 것을 취소해도 200 그대로. 목록의 댓글·답글마다 `likeCount`·`liked`가 온다(비로그인 `liked: false`, "삭제된 댓글이에요." 줄은 0). 지운 댓글·읽을 수 없는 글의 댓글은 404 "댓글을 찾을 수 없어요."
  - `PATCH /api/comments/:id`(작성자만), `DELETE /api/comments/:id`(작성자·글 주인·관리자, 과제 명세 필수 작성자·관리자 권한 구분)
  - 댓글 신고 `POST /api/reports { targetType: "comment", targetId, reason }`(과제 명세 필수, 8-4 글 신고와 같은 API). 화면의 댓글 줄에 [신고]를 더한다
- **표:** `comments(id, post_id, user_id, parent_id NULL, text, created_at, updated_at, deleted_at NULL, deleted_by NULL)`(`backend/migrations/0013_comments.sql`)
- **지금 차이:** [답글]은 입력칸에 `@이름`을 넣는 데까지만 된다. 답글(대댓글)은 과제 명세 필수이므로 연결할 때 반드시 `parentId`로 저장한다. 답글 깊이는 1단계다(#140): [답글]을 누른 댓글의 id를 `parentId`로 보내면, 답글에 단 답글은 서버가 그 첫 댓글 밑에 저장한다. `@이름` 넣기는 그대로 둔다.
- **서버 규칙(#140, `backend/README.md` "댓글·답글"):** 목록은 첫 댓글 오래된 순 50개와 각자의 답글(`replies`), 다음 장은 `nextCursor`. 댓글을 막은 글(발행 창 "댓글 허용" 끔)은 목록만 보이고 쓰면 403 "댓글을 허용하지 않은 글이에요."(입력칸 대신 안내). 고치기는 작성자만, 지우기는 작성자·글 주인·관리자(그 밖 403 "관리자만 할 수 있어요."). 답글이 남은 지운 댓글은 "삭제된 댓글이에요." 줄로 남는다(`deleted: true`). [수정]·[삭제]는 응답의 `canEdit`·`canDelete`가 참일 때만 보인다. 글자는 앞뒤 공백을 지우고 1~3000자.
- **깃발 단추(팀장 2026-12-16):** 남의 댓글·답글은 ⋮ 왼쪽 깃발을 누르면 바로 신고 창이 뜬다(⋮ 안의 [신고]와 같은 창). 내 댓글과 지운 댓글에는 없다.
- **[신고] 서버 규칙(#168, `backend/README.md` "댓글 신고"):** 남의 댓글·답글에만 보인다(내 댓글은 400 "내가 쓴 댓글은 신고할 수 없어요."). 신고 창은 8-2 [신고하기]와 같다(사유 7개, 기타는 설명 2자 이상). 201·200 모두 "신고했어요"로 같게 보여 준다(같은 신고를 다시 보내면 200 같은 신고). 그 사이 지워지거나 읽을 수 없게 된 댓글은 404 "신고할 댓글을 찾을 수 없어요." 관리자가 조치하면 댓글이 지워진다(`deleted_by` = 관리자).
- **관리자 페이지(명세 선택):** 신고된 댓글 목록·숨기기·삭제, 사용자 역할 변경. 관리자(`admin`)만, 아니면 403 "관리자만 할 수 있어요."(비로그인 401).
  - 신고: `GET /api/admin/reports`, `GET /api/admin/reports/:id`, `POST /api/admin/reports/:id/resolve`(#168, `backend/README.md` "댓글 신고")
  - 회원 목록(#252): `GET /api/admin/users?q=&page=` → `{ items, total, page, pageSize }`(가입 최신순 20개씩, 줄은 `{ id, loginId, nickname, email, role, createdAt }`). `q`는 아이디·닉네임·이메일 부분 일치(대소문자 무시, 앞뒤 공백 지움, 100자까지), `page`는 1부터. 넘는 쪽은 빈 목록
  - 역할 바꾸기(#252): `PATCH /api/admin/users/:id { role: "user" | "admin" }` → 바뀐 회원 한 줄, `Idempotency-Key` 필요. 바꾼 역할은 그 사람이 다시 로그인하지 않아도 바로 반영된다(역할은 요청마다 `users` 표에서 읽음)
  - 오류 문구: 내 관리자 권한 해제 400 "내 관리자 권한은 내가 해제할 수 없어요.", 마지막 관리자 해제 409 "관리자가 한 명뿐이라 해제할 수 없어요.", 없는 회원 404 "회원을 찾을 수 없어요.", 검색어 101자 이상 400 "검색어는 100자까지 쓸 수 있어요."
- **비공개 글:** 댓글 API도 8-1 규칙으로 막는다.

### 8-4. 글 보기 (/blog/p/:slug)

- **넓은 화면(티스토리식) 순서:**
  - 맨 위에 읽은 만큼 차는 막대
  - 카테고리 · 제목 · 작성자 · 날짜
  - 본문(사진은 문단 사이)
  - 반응 줄
  - "같은 카테고리의 다른 글" 최대 4개
  - 작성자 카드
  - 댓글
- **휴대폰:** 같은 내용을 한 줄로 쌓고, 댓글은 💬 창으로 연다.
- **스크롤:** 새로 열면 맨 위, 뒤로·앞으로가기는 그 방문에서 보던 위치(8-17).
- **서버:** `GET /api/posts/:id`(8-1) + 읽음 수 `POST /api/posts/:id/read`. 같은 사람이 하루에 여러 번 열어도 1로 센다.
- **#75 응답 모양(정민성, 2026-12-07):**
  - `GET /api/posts/:id` → `{ data: { id, authorId, title, doc, categoryId, topic, visibility, options, tags, isNotice, coverPhotoId, publishedAt, updatedAt } }`. 발행한 글(휴지통 제외)만.
  - **보호 글(#254, 정민성 2026-12-09):** DB에는 `visibility='private'` + `password_hash`(bcrypt)로 저장하고 API에서만 `"protected"`로 주고받는다(팀장님 결정: 비밀번호 확인을 빠뜨린 쿼리가 있어도 본문이 새지 않게). 비밀번호와 해시는 어떤 응답에도 없다. 남이 `GET /api/posts/:id`로 열면 `{ data: { id, authorId, title, visibility: "protected", protected: true, publishedAt } }`(본문 없음). `POST /api/posts/:id/unlock { password }`(로그인 필요, 비로그인 401) → 맞으면 위와 같은 글 전체, 틀리면 403 `FORBIDDEN` "비밀번호가 틀렸어요.", 보호 글이 아니면 404. 사용자당 1분 10번(넘으면 429 "비밀번호를 너무 많이 시도했어요. 1분 후 다시 시도해 주세요."). 풀린 상태는 서버가 기억하지 않는다. 작성자 본인은 비밀번호 없이 본다. 블로그 목록에는 제목만, 카테고리 글 수에는 들어가고, 태그 목록·`?tag=` 목록에서는 빠진다(태그가 내용을 드러낼 수 있어서). 보호 글 속 사진·파일은 id를 아는 사람(= 잠금을 푼 사람)에게 `private, no-store`로. 댓글·신고는 이번에는 비공개 글처럼 작성자만. 관리자 잠금 글은 비밀번호가 남아 있어도 비공개(목록·미리보기 없음). 보는 규칙은 8-1(이웃공개·서로이웃공개 포함), 못 보면 404. 임시저장 글은 `/api/posts/drafts/:id`로만 받는다(여기서는 404). 로그인 없어도 된다.
  - `GET /api/posts/:id?for=edit` → 같은 `data` + `revision`. 작성자만(아니면 404), 로그인 필요. `data`에 `adminLocked`(관리자 잠금, #190)도 담는다 — `true`면 발행 창의 "공개"를 막는다.
  - `PATCH /api/posts/:id`(`If-Match`, `Idempotency-Key`) → 본문은 발행과 같은 값 전체(`title`·`doc`·`categoryId`·`topic`·`visibility`·`options`·`tags`·`isNotice`·`coverPhotoId`). 200 `{ data: { id, url }, revision }`. `published_at`은 그대로 둔다.
  - **관리자 잠금(#190, 정민성 2026-12-09):** 신고 조치로 관리자가 비공개로 바꾼 글은 `posts.admin_locked = 1`이다. 작성자가 고치기에서 `visibility`를 `private` 말고 다른 값(`public`·`neighbor`·`mutual`·`protected`, #245·#254)으로 보내면 403 `FORBIDDEN` "관리자가 비공개로 바꾼 글이라 공개할 수 없어요."(글 그대로). 비공개인 채로 내용 고치기·카테고리 바꾸기·휴지통 보내기는 된다. 실패 원인은 404(내 글 아님) → 409(옛 revision) → 403(잠금) → 400(카테고리) → 400(사진·파일) 순서로 답한다(옛 revision이면 다시 불러온 화면이 `adminLocked`를 보고 공개를 막는다). 잠금 켜기는 신고 조치, 풀기는 관리자 화면 작업 때.
  - **수정 이력(#332, 정민성 2026-12-10, 명세 (1)-선택2):** 발행한 글 고치기(`PATCH /api/posts/:id`)가 성공할 때마다 고치기 전 제목·본문을 한 판으로 남긴다(글마다 최근 50판, 일괄 변경·예약·임시저장은 남기지 않음). 작성자만(남이면 404, 비로그인 401): `GET /api/posts/:id/revisions` → `[{ revision, title, createdAt }]` 최신순, `GET /api/posts/:id/revisions/:rev` → `{ revision, title, doc, createdAt }`, `POST /api/posts/:id/revisions/:rev/restore`(`If-Match` = 글 revision, `Idempotency-Key`) → 그 판의 제목·본문으로 바꾸고 바꾸기 전 판도 남긴다. 대표 사진은 그 판의 사진 중에서(지금 대표가 그 판에 있으면 그대로, 아니면 그 판의 첫 사진, 없으면 없음), 나머지 칸 그대로. 블로그 초기화는 이력·발행 기본값도 지운다. 없는 판 404 "수정 이력을 찾을 수 없어요.", 옛 revision 409. 이전 판에만 있던 사진은 정리 작업(#201)이 지웠을 수 있어 되돌리기가 400 "사진을 찾을 수 없어요."일 수 있다.
  - `DELETE /api/posts { ids }`(`Idempotency-Key`, 1~100개) → 200 `{ data: null }`. `deleted_at`에 지운 시각을 넣는다(휴지통). 하나라도 남의 글·없는 글·이미 지운 글이면 아무것도 지우지 않고 404.
- **⋯ 메뉴 (2026-11-25 추가, 2026-12-09: 내 글에도 ⋯가 보임 — 글 보기와 내 블로그 카드):**

  | 버튼 | 지금 | 서버와 연결하면 | 담당 |
  | --- | --- | --- | --- |
  | [수정하기] (내 글) | 연결됨(`/blog/write?edit=<id>`) | `/blog/write?id=<글 id>`로 이동 → 편집기가 `GET /api/posts/:id?for=edit`(본인 글만, 0-1 본문 형식 + revision)로 불러와 채운다. 저장·발행은 1절과 같다 | 정민성 |
  | [삭제하기] (내 글) | 연결됨(확인 후 휴지통) | 확인 창 → `DELETE /api/posts { ids: [id] }`(8-13 글 관리와 같은 API, `Idempotency-Key`) → 성공하면 내 블로그로. 남의 글·없는 글은 404 | 정민성 |
  | [신고하기] (남의 글) | 안내만 | `POST /api/reports { targetType: "post", targetId, reason }`(8-2와 같은 API) | 박세웅 |

### 8-5. 내 블로그 · 남의 블로그 · 카테고리

- **커버:** 오늘 n · 전체 n · "○○님의 블로그" · 프로필 · n명의 이웃 · 공유.
  - 내 블로그: [홈편집] · 카테고리 · 댓글 모음 · 이웃 · 통계
  - 남의 블로그: [이웃추가] · 카테고리
- **게시판 ⌄ 와 ☰:** 둘 다 카테고리 창을 연다.
  - **(2026-12-15 팀장) [전체글 ⌄]:** 창 대신 버튼 바로 아래에 카테고리 목록이 펼쳐진다(태그 없음). 창은 휴대폰 ☰에서만 연다. 넓은 화면 사이드바 '블로그 메뉴' 맨 아래에 휴지통(글 휴지통)이 있다.
  - **(2026-12-15 팀장) [글쓰기]:** 넓은 화면의 내 블로그 목록 위 오른쪽. 누르면 `/blog/write`. 남의 블로그에는 없고, 휴대폰은 아래 탭의 글쓰기를 쓴다.
  - 창 구성: X · ⚙(내 블로그만, 홈편집으로) · 전체글 n · 카테고리별 수
  - 블로그 관리 "카테고리 설정"의 새 글 표시 기간(1~7일, 기본 3일) 안에 새 글이 있으면 빨간 N을 붙인다. "새 글 발행 여부"를 표시하지 않으면 붙이지 않는다(#100, 팀장님 2026-12-07 기본 3일 확정).
- **보기 3개:**
  - 그리드: 사진만
  - 목록: 작은 사진 + 제목
  - 카드: 사진 + 제목 + 내용 3줄 뒤 …
  - 고른 보기는 지금 탭 안에서만 기억한다. 홈편집의 기본 뷰 타입(8-6)으로 저장한다.
- **API:**
  - `GET /api/blogs/:userId` → `{ title, nickname, image, cover, intro, neighborCount, todayViews, totalViews, defaultView }`
  - (#376, 박세웅 2026-12-11) 서버에 있는 칸: `{ userId, title, nickname, intro, image, cover, icon, favicon }`. 프로필 사진은 저장(`PATCH /api/blog`)과 같은 이름 `image`(예전 `avatar`, 팀장님 2026-12-11)이고, 사진 칸은 모두 사진 id 또는 `null`이다(`/api/media/<id>`로 그림). 프로필에 쓴 사진은 누구나 볼 수 있다.
  - (#390, 박세웅 2026-12-11) 더한 칸: `phone`(주인이 공개로 켜고 소개 영역이 보이기일 때만 번호, 아니면 `null`), `sections: [{ key, visible }]`(`intro`·`popular` 순서, 저장 전 모두 `true`), `defaultView`(`grid`·`list`·`card`, 저장 전 `card`). 화면은 처음 그릴 때 `defaultView`로 보기를 고르고, `visible`이 `false`인 영역은 그리지 않는다.
  - (#400, 박세웅 2026-12-11) 더한 칸: `neighborCount`(이 블로그 주인을 이웃으로 추가한 사람 수. 이웃목록 "나를 추가한"·통계 구독자 수와 같은 기준, 서로이웃도 1명), `categoryDisplay: { nameLength, showCount }`(주인의 카테고리 설정, 저장 전 27·`true`). 로그인 없이도 같은 값이다. 커버의 "n명의 이웃"은 `neighborCount`, 카테고리 창은 이름을 `nameLength`자까지 보이고 `showCount`가 `false`면 글 수를 숨긴다.
  - **화면(#410, 최성원 2026-12-11):** 커버 "n명의 이웃" = `neighborCount`(넓은 화면은 커버가 없어 왼쪽 사이드바 별명 밑에 같은 문구). 카테고리 창과 넓은 화면 왼쪽 사이드바의 분류 목록은 이름을 `nameLength`자까지 자르고(전체 이름은 마우스를 올리면 보임) `showCount`가 `false`면 전체글(분류 전체보기)·카테고리 글 수를 모두 숨긴다. 전체글(카테고리·태그를 고르지 않음) 목록 위에 **소개**(소개 글, 공개 전화번호를 누르면 전화 걸기)와 **인기글**(볼 수 있는 글 중 공감 많은 순 5개, 공감 0개는 빼고, 없으면 영역 없음)을 그리고, `sections`에서 숨긴 영역은 그리지 않는다. 목록 보기는 처음 그릴 때 `defaultView`이고, 게시판 줄의 보기 버튼은 이번에만 바꾼다. vite dev(서버 없음)는 예시 값(이웃 수·카테고리 설정 27자·글 수 보임, 영역 모두 보임).
  - **화면(#395, 2026-12-11):** 블로그 커버 배경은 `cover`, 프로필 사진은 `image`로 그리고, 비어 있으면 기본 그림을 쓴다(내 블로그·남의 블로그 같음). 그 블로그(홈·방명록·글)를 보는 동안 브라우저 탭 아이콘은 `favicon`(비어 있으면 사이트 기본)이다.
  - `GET /api/blogs/:userId/categories` → `[{ id, parentId, name, count, hasNew }]`(남이 보면 그 사람이 읽을 수 있는 글만 센다, 8-1)
  - (#73) 화면 순서(위 단 → 그 하위)로 펼친 목록. `count`는 그 카테고리에 직접 넣은 발행 글(휴지통 제외) 수, `hasNew`는 그중 그 블로그 주인의 `category.newDays`일(1~7, 저장한 적 없으면 3일) 안에 발행한 글이 있으면 `true`, `category.showNew`가 `false`면 모두 `false`(#100). 로그인 없어도 된다.
  - `GET /api/blogs/:userId/posts?category=&sort=&cursor=` → 글 목록(8-1 공개 규칙). **페이지 나누기와 정렬 `sort`(최신순 `latest` 기본·오래된순 `oldest` 등)는 과제 명세 필수**다. 화면에 정렬 선택을 더한다(정민성·프론트)
  - 화면(#326, 2026-12-10): 게시판 줄의 보기 버튼 왼쪽 [최신순 ⌄]에서 최신순·오래된순을 고른다. 고른 값은 주소 `?sort=oldest`에 남는다(최신순은 주소에서 뺌). 오래된순과 `?tag=`는 서버가 준 순서로 그린다
  - (#76, 정민성 2026-12-07) `GET /api/blogs/:userId/posts?category=&tag=&sort=latest|oldest&cursor=` → `{ data: [{ id, title, excerpt, categoryId, coverPhotoId, isNotice, visibility, publishedAt }], nextCursor }`. 20개씩, 발행 시각(`published_at`) 기준 `latest`(기본, 최신순)·`oldest`. 다른 `sort` 값은 400.
  - 남이 보면 그 사람이 읽을 수 있는 글만(공개 + 8-1 이웃 규칙), 주인은 모든 발행 글(8-1). 임시저장·휴지통 글은 빠진다. 로그인 없어도 된다.
  - `category`: 위 단 카테고리를 고르면 그 하위 카테고리 글도 함께 나온다(카테고리 창의 위 단 → 하위 묶음과 같음). 남의·없는 카테고리 id면 빈 목록.
  - `tag`: 그 태그가 달린 글만(앞의 `#`·앞뒤 공백은 지움, #74 태그 규칙).
  - `excerpt`: 카드 보기의 "내용 3줄"용 `plain_text` 앞 150자.
  - 화면(#235): 내 블로그·남의 블로그·태그 목록은 `nextCursor`를 따라 10쪽(200개)까지 읽는다. 전에는 첫 20개만 읽어 21번째 글부터 보이지 않았다.
- **댓글 모음** (`/blog/me/comments`, 내 블로그 커버의 💬, 2026-11-25 추가): 내 글에 달린 댓글을 최신순으로, 줄을 누르면 그 글의 댓글로 간다.
  - API: `GET /api/me/comments?cursor=` → `{ data: [{ id, postId, postTitle, userId, nickname, text, at }], nextCursor }` 20개씩. 본인만(비로그인 401). 지운 댓글·지운 글은 빠진다.
  - (#263) 내가 쓴 발행 글(휴지통 제외, 비공개·이웃공개·보호 글 포함)에 **남이 단** 댓글과 답글을 쓴 시각 최신순으로 준다. 내가 단 댓글·답글은 빠진다. `nickname`은 쓴 사람 닉네임(없으면 `null`), `at`은 쓴 시각, `text`는 댓글 전체(화면이 줄임). 다음 장은 `nextCursor`를 `cursor`로 보내고, 망가진 `cursor`는 400 "다음 페이지 위치(cursor)가 올바르지 않습니다."
  - 담당: 박세웅(댓글)
  - 화면(연결됨, 2026-12-11): 서버면 `GET /api/me/comments`, 20개씩 [더 보기]. 줄을 누르면 그 글의 댓글로 간다. vite dev는 예시 댓글.

### 8-6. 홈편집

- **항목:**
  - 이미지 변경(커버 사진 미리보기는 됨), 블로그 이름, 별명, 프로필 사진
  - 소개(소개 글 · 전화번호)
  - 인기글/대표글
  - 목록 탭 & 뷰 타입
- **뺀 것:** 사용자 결정으로 글감과 클립은 뺐다. 커버 스타일 · 소개의 주소 검색 · 맨 아래 영역 추가(+) · 순서 바꾸기(⇅)도 뺐다(2026-12-11 팀장 결정: 과제 명세의 필수·선택 어디에도 없음).
- **[적용]:** `PATCH /api/blog { title, nickname, intro, image, cover, phone, sections: [{ key, visible }], defaultView }`(보낸 칸만 바꾼다, `Idempotency-Key`·`If-Match`). 블로그 이름·별명·소개·사진은 8-13 블로그 설정, 8-15 블로그 정보와 **같은 API 하나**로 저장한다(2026-11-25 정리, 예전 `PATCH /api/blogs/me`는 쓰지 않는다). 담당: 박세웅(프로필)
  - 커버와 프로필 사진은 3-1과 같은 업로드 API를 쓴다.
  - **지금(2026-12-11):** [적용] → 블로그 이름 · 별명 · 소개 글을 `PATCH /api/blog { title, nickname, intro }`로 저장하고("홈을 저장했어요.") 블로그로 돌아간다. 이름이나 별명이 비면 막는다("블로그 이름을 입력해 주세요." / "별명을 입력해 주세요."). 전화번호 · 보이기/숨기기 · 기본 뷰도 같은 요청으로 저장한다(아래 #410).
  - **사진(#395, 최성원 2026-12-11):** [이미지 변경](커버)과 프로필 사진의 카메라 단추 → 파일 고르기 → 이 탭에서 미리보기. [적용] 때 고른 사진을 `POST /api/media/images`로 올리고 받은 id를 같은 `PATCH /api/blog { title, nickname, intro, image, cover }`에 넣는다(고른 사진만 보낸다). 올리기에 실패하면 서버 문구를 띄우고 저장하지 않는다.
  - (#376, 박세웅 2026-12-11) `image`·`cover`는 `POST /api/media/images`로 올린 **내 사진 id**(빼려면 `null`). 남의 사진·없는 id·파일은 400 "사진을 찾을 수 없어요. 다시 올려 주세요.". 프로필에 쓰는 동안은 정리 작업(3-1)이 지우지 않는다.
  - (#390, 박세웅 2026-12-11) 전화번호·보이기/숨기기·기본 뷰:
    - `phone`: 글자 또는 `null`(지우기). 숫자·하이픈·띄어쓰기와 맨 앞 `+`만, 숫자 8~15개, 20자까지(넘으면 400 "전화번호 형식이 맞지 않아요."). 쓴 모양 그대로 저장한다.
    - `phoneConsent: true`: 번호를 저장하는 요청에 꼭 같이 보낸다("개인정보 수집 및 이용 안내" 동의). 없으면 400 "전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요." 서버는 동의 시각을 남긴다. `phone: null`이면 번호·공개·동의 시각을 모두 비운다.
    - `phonePublic`: `true`·`false`, 처음 `false`. 번호 없이 켜면 400 "저장된 전화번호가 없어요." 남이 보는 `GET /api/blogs/:userId`는 공개이고 소개 영역이 보이기일 때만 번호를 준다.
    - `sections: [{ key, visible }]`: `key`는 `intro`(소개)·`popular`(인기글/대표글). 바꿀 영역만 보내도 된다. 같은 `key` 두 번·모르는 `key`·빈 배열은 400.
    - `defaultView`: `grid`·`list`·`card`(저장 전 `card`). 다른 값은 400 "기본 보기는 grid·list·card 중 하나로 보내 주세요."
    - 내 것을 읽는 `GET /api/blog`에는 `phone`·`phonePublic`·`sections`·`defaultView`가 모두 온다. 블로그 초기화는 이 칸들을 지우지 않는다.
  - **화면(#410, 최성원 2026-12-11):** 홈편집을 열면 `GET /api/blog`의 전화번호·공개 여부·보이기/숨기기·기본 뷰로 채운다. [적용]은 `PATCH /api/blog`에 `sections`(두 영역 모두)·`defaultView`를 늘 보내고, 전화번호가 바뀌었으면 `phone`(비우면 `null`로 번호·공개·동의를 지움)을 보낸다.
    - 새 번호를 넣으면 "개인정보 수집 및 이용에 동의합니다." 체크가 나오고, 체크하지 않고 [적용]하면 "전화번호를 저장하려면 개인정보 수집 및 이용에 동의해 주세요."로 막는다(서버와 같은 문구). 체크하면 `phoneConsent: true`를 같이 보낸다.
    - "전화번호를 블로그에 공개" 체크 = `phonePublic`(번호 칸이 비면 꺼지고 보내지 않음). 서버가 막으면(형식 등) 그 칸의 문구를 띄우고 머문다.
    - 기본 뷰는 [적용] 때 저장하고 지금 보기도 그 보기로 바꾼다(전에는 고르자마자 지금 보기만 바뀜).
- **개인정보:** 전화번호는 개인정보라 "개인정보 수집 및 이용 안내" 동의를 받은 뒤 저장한다. 공개 화면에는 사용자가 켠 것만 보인다.

### 8-7. 이웃목록

- **화면:**
  - 탭: 내가 추가한 / 나를 추가한
  - 검색(블로그명·별명), n명, 정렬(이웃추가순 ↔ 이름순)
  - 줄마다 [서로이웃|이웃] · ⋮(내가 추가한 탭만: 그룹 이동·이웃 끊기) · [새그룹](이웃 그룹 창: 만들기·이름변경·삭제)
  - 내가 추가한 탭에 그룹이 있으면 그룹 칩(전체 · 그룹마다)으로 목록을 거른다
- **API:**
  - `GET /api/neighbors?direction=out|in&q=&sort=`
  - `POST/DELETE /api/neighbors/:userId`
  - `POST /api/neighbor-groups`
  - 그룹 목록·그룹 이동(⋮ 메뉴, 2026-11-25 추가): `GET /api/neighbor-groups` → `[{ id, name, count }]`, `PATCH /api/neighbors/:userId { groupId }`(`null`이면 그룹 없음, 내 그룹만). 담당: 최성원
  - 그룹 이름변경·삭제(2026-12-09 추가): `PATCH /api/neighbor-groups/:id { name }`, `DELETE /api/neighbor-groups/:id`(그룹의 이웃은 그룹 없음으로). 화면 연결: `utils/neighbor-groups.ts`, `screens/blog-neighbors/components/group-sheets.tsx`
- **표:** `neighbors(user_id, target_id, created_at)`
  - 서로이웃은 양쪽 행이 다 있으면 참이다. 따로 저장하지 않는다.

### 8-8. 통계

- **탭:** 일간현황 · 방문분석(조회수 등 5개) · 사용자분석(유입 등 5개) · 순위(조회수·공감수·댓글수).
- **공통 조작:** 날짜 ‹ › 와 달력(오늘 이후는 못 고른다), 일간/주간/월간.
- **화면 요소:** 선 그래프, 표(전체 · 피이웃 · 서로이웃 · 기타).
- **뺀 것:** 네이버 전용인 Creator Advisor와 파란 안내 띠는 뺐다.
- **API:** `GET /api/stats?metric=views|visitors|...&period=day|week|month&date=YYYY-MM-DD` → `[{ label, total, follower, mutual, other }]`
- **원본 자료:** `post_reads(post_id, viewer_id NULL, referrer, device, created_at)`에서 집계한다. 하루 단위 요약 표를 밤마다 만들어 두면 빠르다.
- **지금 숫자(2026-12-09 서버 연결):** 로그인하면 `GET /api/stats/summary`(30일 조회수·방문자, 유입, 오늘 날짜)·`GET /api/stats?period=day&count=30`(피이웃·서로이웃 비율)·`GET /api/stats/referrers`로 채운다. 글 화면을 열 때마다 `POST /api/posts/:id/read { referrer }`(내 글·30분 안 같은 글은 안 셈, 유입 주소는 이 탭이 처음 연 글에서만). 사용자분석의 시간대·성별연령·기기 비율과 일간현황의 공감·이웃 변화는 아직 더미.
- **넓은 화면 `/blog/me/stats` = 통계 대시보드** (티스토리 관리 홈 구성, 사용자 2026-11-20). 위의 4탭 화면은 [상세 통계] → `/blog/me/stats/detail`. 휴대폰은 `/blog/me/stats`에서 그대로 4탭 화면.
  - **숫자 7칸:** 오늘·어제·누적 조회수, 오늘·어제·누적 방문자, 구독자(나를 이웃 추가한 수)
  - **30일 선 그래프:** 조회수(진한 선) + 방문자(회색 선)
  - **최근 7일 통계:** 인기글(내 공개 글, 조회수 순, 최대 9개) · 유입 채널(검색·SNS·기타 %) · 유입 키워드(없으면 "유입된 키워드가 없어요.")
  - **최근 글:** 내 글 최신 4개(비공개 포함, "비공개" 표시), 누르면 글 화면
  - **API:** `GET /api/stats/summary` → `{ at, views: { today, yesterday, total }, visitors: { today, yesterday, total }, subscribers, daily: [{ date, views, visitors }] (30일), popular: [{ postId, title, reads }], channels: [{ name, percent }], keywords: [{ word, count }], recent: [{ postId, title, photo, excerpt, visibility }] }`. 본인만(남이면 403).
  - **지금 숫자:** 로그인하면 서버 값(2026-12-09). 인기글은 최근 7일 읽은 수. vite dev(서버 없음)만 더미.
- **☰ '기록 분석'**은 이 블로그 통계(`/blog/me/stats`)로 간다.

### 8-9. 탐색 · 알림 · 아래 탭

- **탐색:**
  - 사진에 없는 화면이다. 검색칸 + 주제 칩 + 공개 글 그리드로 만들었다.
  - 검색하면 목록형으로 바뀐다.
  - API: `GET /api/search?q=&topic=&sort=&cursor=`(공개 글만. 검색 결과도 글 목록이라 페이지 나누기·정렬을 받는다, 과제 명세 필수)
  - 정렬 `sort`: latest(최신순, 기본)·popular(인기순, ♡ 많은 순)·**accuracy(정확도순, #609, 2026-12-20)**. 정확도순은 제목이 검색어와 같은 글 → 제목이 검색어로 시작 → 제목에 있음 → 태그가 검색어와 같음 → 본문에만 있음 순서이고, 같은 단계는 최신순이다. 검색어를 넣었을 때만 [정확도순] 버튼이 보인다.
  - 2026-12-09 연결: 로그인 필요. 공개·발행·검색허용(`options.search`) 켠 글만, `q`(100자까지)는 제목·본문에서 대소문자 무시로 찾는다. `topic`은 발행 창의 주제. `sort`는 `latest`(기본)·`popular`(♡ 많은 순). 20개씩 `nextCursor` → [더 보기]. 줄은 블로그 홈 새 글과 같고 `topic`·`likeCount`가 더 있다. 주제 칩은 발행 창 주제 목록, 정렬 칩 최신순·인기순. 위 막대 검색은 `?q=`로 이 화면을 연다.
- **알림:**
  - 사진에 없는 화면이다. 내 글 공감·댓글, 나를 이웃으로 추가한 사람을 이웃목록과 같은 줄 모양으로 보인다.
  - 안 읽은 알림이 있으면 🔔에 빨간 점을 붙인다. 알림은 로그인할 때 한 번 받고, 탭이 보이는 동안 1분마다와 탭으로 돌아올 때 다시 받는다(새로고침 없이 점이 켜짐).
  - API: `GET /api/notifications`, `POST /api/notifications/read`
- **메시지 (/blog/messages):** 머리의 ✎(새 메시지)는 넓은 화면에서 오른쪽 아래 대화 상자를 열고 새 메시지 화면을 보여 준다(2026-12-09 수정, 전에는 아무것도 보이지 않았다). 휴대폰은 같은 페이지 안에서 새 메시지 화면으로 바뀐다.
- **아래 탭:**
  - 홈 · 탐색 · 글쓰기(+, `/blog/write`) · 알림 · 내 블로그(프로필 사진)
  - 홈편집 · 이웃목록 · 통계 · 댓글 화면에는 아래 탭이 없다.

### 8-10. 넓은 화면 첫 화면 (/blog, 2026-11-20 사용자: 네이버 기준 + 티스토리에만 있는 것 추가)

**배치:**

- 위 막대: 로고 · 검색(글 ▾ + 검색어) · 프로필 ▾ · 🔔
- 메뉴: 블로그 홈 · 주제별 보기 · 이달의 블로그 · 레지스트로 소식(8-18, #433)
- 핫토픽 띠: 맨 위 큰 추천 글(오늘의 블로그) 아래에 사진 카드 4장(2026-12-19 팀장, 운영자가 왼쪽 칸에 넣으면 3장). 페이지 1 2 3
- **메시지 버튼 옮기기(2026-12-16 팀장):** 마우스로 끌어 옮긴다. 화면 오른쪽 절반 안에서만 움직이고 왼쪽으로는 못 넘어간다. 자리는 브라우저에 저장되고 대화 상자와 [맨 위로]가 따라간다(`hooks/use-chat-button-spot.ts`)
- **화면마다 다른 컨셉(2026-12-19 팀장, 팀원 시안 여섯 장):** 픽셀 게임식 디자인(#562)은 "게임 블로그 같고 어지럽다"는 평으로 걷어냈다. 한 가지 꾸밈에 매몰되지 않고 화면마다 다르게 한다. 블로그 홈은 편지("새 편지가 n통 왔습니다", 보낸 사람·우표·소인·날짜 칸·받는 사람, ‹ 1/n ›), 글 보기는 크림 바탕의 편지지(우표·소인, 끝에 "○○ 드림". 본문에는 줄을 긋지 않는다 — 글·사진을 가린다, #580. 종이는 거의 흰색, 코드 상자는 옅은 회청색, 본문은 PC 17px·휴대폰 16px, 코드 글꼴은 `--pe-font-mono`를 `code`에도 지정한다, #583), 방명록은 빨간 우체통과 엽서 2열, 내 블로그 목록은 펼친 공책(왼쪽 쪽 제목·소개·인기글, 오른쪽 쪽 글 목록, 분류는 색 견출지), 갤러리 보기는 필름 띠, 주제별 보기는 도서관 책장, 이달의 블로그는 진열 책장과 공책(#592, 아래), 레지스트로 소식은 신문 제호와 2단 기사. 넓은 화면 배치(공책 두 쪽, 방명록 2열, 신문 2단 등)는 `:not(.is-phone)`에만 붙고, 휴대폰은 같은 컨셉을 한 줄로 맞춘다(공책은 줄 그은 한 쪽, 필름 3칸, 편지지는 크림 바탕에 종이 한 장, 우체통은 작은 그림 아래 엽서 1열, 도서관 3권씩, 신문은 작은 제호, #577). PC 공책 양옆 여백은 24px. 공통 색은 편지지 크림·우체국 빨강·남색, 움직이는 장식은 없다. 규칙은 `front/src/styles/letter.css`(공통·홈)와 `front/src/styles/page-concepts.css`(화면별, `.bl[data-screen]`), 그림은 `front/public/letter/*.svg`
- **이달의 블로그 = 진열 책장 + 펼쳐지는 공책(2026-12-19 팀장, #589·#592):** 블로그를 소개하는 화면이지 순위가 아니다(순위와 이번 달 글 수를 보여 주지 않는다). **책장:** 나무 책장에 블로그마다 책 한 권을 앞표지가 보이게 놓는다(PC 한 줄 4권, 휴대폰 2권). 표지는 그 블로그의 **이번 달 인기 글**(제목, 사진). 인기는 공감(♡) 수, 같으면 이번 달 조회수, 같으면 최신 글. 이번 달 글이 없으면 "이번 달에는 아직 글이 없어요". **공책:** 처음에는 접혀 있다. 책을 누르면 화면이 따라 내려가며 책장 밑에 표지가 넘어가듯 펼쳐지고, 같은 책이나 [공책 덮기]를 누르면 접힌다. 다른 책을 누르면 그 블로그로 다시 펼쳐진다. **책갈피(#595):** 공책 가장자리(PC는 오른쪽, 휴대폰은 두 장 사이)에 전체와 그 블로그의 분류가 글 수와 함께 나온다(공개 글이 있는 분류만, 주인이 정한 순서로 7개까지). 누르면 오른쪽 장에 그 분류의 최근 글이 나오고, 단추가 [분류 보러 가기]로 바뀐다. 왼쪽 장은 소개(이름, 형광펜 소개글, 최근 사진 2장까지), 오른쪽 장은 이번 달 인기 글, 최근 공개 글 5개까지, [블로그 보러 가기]·[이웃추가]·[공책 덮기](버튼은 가운데 정렬, #598). 기기에서 움직임 줄이기를 켜면 애니메이션 없이 바뀐다. 공책 줄은 글자 밑에만 긋는다.
- **글꼴은 전부 Pretendard(2026-12-19 팀장, #586):** 제목·본문·메뉴·글쓰기·운영자 화면까지 `--pe-font-ui` 하나로 그린다. 글꼴 파일은 `front/public/fonts/pretendard-*`(Medium이 보통 굵기, 라이선스는 `pretendard-license.txt`)로 사이트가 직접 준다. 자주 쓰는 글자 조각(`.common`)을 먼저 받고 나머지 조각은 그 글자가 화면에 있을 때만 받는다(#611). 드문 한글은 80자씩 28조각(`.rare-1`~`28`)이고, 그 규칙(`pretendard-rare.css`)은 첫 화면을 막지 않고 따로 받는다(#624). 예외는 코드의 영문·숫자(Consolas, 줄 맞춤)와 글쓴이가 글에서 직접 고른 서체뿐이다. 서체 목록의 기본값은 화면에 "프리텐다드"로 보이고 저장 값은 API가 받는 이름 "나눔고딕" 그대로다.
- **개인 블로그 왼쪽 메뉴(2026-12-19 팀장, #586):** 남색 바탕에 밝은 버튼(라이트·다크 모두). 주소 라벨 모양 프로필 → 세 칸 방문자 수 → 검색 → 색 띠 분류 탭(글 수는 오른쪽) → [방명록] 버튼 → 한 줄에 하나씩 블로그 메뉴(#599). 메뉴는 아이콘과 이름을 왼쪽에 맞추고, ☰ 메뉴에도 있는 항목은 같은 아이콘을 쓴다(#603). 지금 화면의 항목은 빨강. 항목·순서·동작은 전과 같다.
- 왼쪽: **인기글 1~5가 맨 위**, 그 아래 이웃새글(2026-12-11 사용자, #417), 그 아래 FOCUS
- **영역 순서는 운영자가 정한다(#433, 2026-12-12 팀장):** 핫토픽 띠 · 인기글 · 이웃새글 · FOCUS가 각각 하나의 상자이고, 운영자 "블로그 홈 관리"(10-6)에서 고른 순서대로 위에서부터 놓인다. 숨긴 영역은 보이지 않는다. 핫토픽 띠가 맨 위면 지금처럼 화면 너비 회색 띠이고, 다른 자리면 왼쪽 칸 안의 상자로 놓인다. 정해 둔 것이 없으면 핫토픽 띠 → 인기글 → 이웃새글 → FOCUS. 순서는 `GET /api/home/layout`의 `sections`. 휴대폰 홈 피드는 핫토픽 숨김만 따른다.
- **빈 영역은 상자째 빠진다(#434):** 보일 글이 없는 핫토픽 띠(핫토픽도 오늘의 블로그도 없음) · 인기글 · FOCUS, 로그인했는데 "전체" 글이 하나도 없는 이웃새글은 그리지 않는다. 로그인하지 않았을 때 이웃새글의 로그인 안내는 그대로.
- **운영자가 고른 글(#434, 10-8 홈 글 고르기, `GET /api/home/picks`):** 오늘의 블로그는 고른 글이 있으면 그 순서대로(없으면 비어 빠짐). 핫토픽은 운영자 묶음(제목 · 글 4개까지)이 앞 페이지, 자동 핫토픽이 그 뒤. FOCUS는 운영자 묶음(제목 · 한 줄 설명 · 글 5개까지)만 보인다. 공개가 아니게 된 글은 빠진다.
- **시작 애니메이션(`front/public/intro.js`, 팀장 2026-12-15):** 홈(`/`, `/blog`)으로 처음 들어오면 책이 펼쳐지고 펜촉이 registro를 쓴 뒤 홈이 나온다(약 4초). 탭마다 한 번, 글 주소로 들어오면 없음. 화면을 누르거나 아무 키나 치면 건너뛴다. `/blog?intro=1`은 다시 보기.
- **맨 위 한 줄 소식(#434):** 레지스트로 소식에 글이 있으면 넓은 화면 블로그 홈 맨 위에 "레지스트로 소식 · 제목 ›" 한 줄(고정 글이 있으면 그 글, 없으면 최신 글). 누르면 그 글로.
- 이웃새글: 줄 목록(제목 · 내용 3줄 · 오른쪽 작은 사진 · ♡ · 💬 · 공유, 5개씩 페이지)
  - 보기 고르기 "전체"는 **휴대폰 피드와 같은 글**(이웃 글 + 추천글, 같은 순서)이다. 추천글에는 "당신을 위한 추천글"과 [이웃추가]가 붙는다. "이웃만" · "서로이웃"으로 줄일 수 있다(사용자 2026-11-20).
- 오른쪽 카드: 이름 · 오늘 n명 방문 · [내 블로그] [글쓰기] · [프로필 설정](`/blog/me/settings`) · 탭 내 소식 / 내 활동 / 이웃 목록(✕ · 모두 삭제 · ‹ ›)
  - 내 소식의 ✕ → `DELETE /api/notifications/:id`("알림을 지웠어요."), [모두 삭제] → `DELETE /api/notifications`("알림을 모두 지웠어요."). 서버 연결됨(#233). 실패하면 서버 문장. 내 활동(내 댓글)의 ✕ · 모두 삭제는 이 탭에서만 숨긴다.

**로그인하지 않았을 때 (#417, 2026-12-11 사용자):** `/blog` 첫 화면만 로그인 없이 보인다(나머지 `/blog/...`는 로그인 화면으로, 글 하나 링크는 #357 그대로).

- 핫토픽·인기글·이달의 블로그는 서버 값(`GET /api/home/*`, `GET /api/feed` — #416에서 로그인 없이 열림)
- 화면 안에서 넘기는 것은 그대로 된다: 핫토픽 1 2 3(글이 바뀜), 오늘의 블로그 점
- 그 밖의 링크·버튼(글 · 블로그 · 공감 · 이웃추가 · 주제별 보기 · 이달의 블로그 · 휴대폰 로고 메뉴 등)은 누르면 `/login?next=<누른 곳>`으로 가고, 로그인하면 그곳으로 돌아온다. 글 자세히 보기·댓글은 로그인해야 한다.
- 위 막대: 로고 · 메뉴 · [로그인]만(검색 · 프로필 · 🔔 없음). 휴대폰 첫 화면은 오른쪽 위 버튼 대신 [로그인]
- 이웃새글 자리: "로그아웃 상태예요. 로그인하여 이웃새글을 확인해 보세요." + [로그인]
- 오른쪽: 내 카드 · 추천 블로거 대신 로그인 안내 상자 + 이달의 블로그
- 휴대폰 아래 탭과 메시지 버튼은 감춘다.

탐색·알림도 같은 위 막대를 쓴다. 한 사람의 블로그(/blog/me, /blog/u/:id)와 글 화면은 티스토리 개인 블로그처럼 왼쪽 사이드바를 그대로 쓴다. 휴대폰은 블로그 앱 배치 그대로다. 다만 홈 피드 맨 위에 핫토픽 카드 넘기기를 둔다(8-2, 팀장 2026-12-07).

**티스토리에만 있어서 더한 것:**

- 핫토픽 띠 오른쪽의 "오늘의 블로그" 큰 사진 넘기기(네이버는 이 자리가 광고)
- 인기글 1~5
- FOCUS 주제 모아보기
- 카드 안 조회수 · 방문자 줄
- 추천 블로거(티스토리 스토리 크리에이터, 구독 = 이웃추가)
- 이달의 블로그

**뺀 것:** 네이버·티스토리 서비스 전용인 통합검색 · 채팅 · 쪽지 · 앱 모음 · 공식블로그 · 챌린지 · 블로그 마켓 · 광고 · 수익 · 스킨 스토어.

**API:**

| 칸 | API |
| --- | --- |
| 핫토픽 | `GET /api/home/hot-topics` → `[{ topic, posts: [{ id, title, excerpt, photo, author: { id, nickname, loginId }, publishedAt }] }]`(공개 글만, 최근 30일 글이 많은 주제 5개·주제마다 3개). 넓은 화면 띠와 휴대폰 맨 위 카드가 함께 쓴다(2026-12-09 연결). 핫토픽이 없으면 띠에는 오늘의 블로그만 |
| 오늘의 블로그 | `GET /api/home/featured` |
| 인기글 | `GET /api/home/popular?limit=5`(공개 글, 최근 7일 공감·읽음 순) |
| FOCUS | `GET /api/home/focus` |
| 이웃새글 | `GET /api/feed?scope=all\|neighbors\|mutual&page=` (8-2 피드와 같은 API, `all`이 휴대폰 피드와 같다). 지금은 scope 없이 공개 새 글 30개이고 로그인 없이도 읽힌다(#416) |
| 내 소식 | `GET /api/notifications` · `DELETE /api/notifications/:id` · `DELETE /api/notifications` |
| 내 활동 | `GET /api/me/activity`(내가 단 댓글·공감) |
| 추천 블로거 · 이달의 블로그 | `GET /api/home/recommended-blogs` · `GET /api/home/monthly-blogs` |

**운영자 고르기:** 핫토픽·오늘의 블로그·FOCUS·이달의 블로그는 운영자가 고르거나 집계로 만든다. 처음에는 관리자 표(`home_picks(kind, post_id|user_id, order, from, to)`)를 두고 직접 넣는 것을 추천한다.

### 8-11. 이달의 블로그 (/blog/monthly)

- **여는 곳:**
  - 넓은 화면: 위 메뉴 "이달의 블로그", 오른쪽 "이달의 블로그 더보기 >", 사이드바 메뉴
  - 휴대폰: "blog ⌄" 메뉴
- **화면:** 진열 책장과 펼쳐지는 공책(위 "이달의 블로그 = 진열 책장" 항목).
- **누가 고르나(#430, 2026-12-12 팀장):** 운영자가 그 달 블로그를 골라 두면(10-2) 고른 순서대로 보이고, 고르지 않은 달은 그 달 공개 글이 많은 순으로 자동으로 8개까지 보인다.
- **API:** `GET /api/home/monthly-blogs?month=YYYY-MM` → `[{ userId, nickname, loginId, blogTitle, intro, postCount, monthPosts, photos: [{ postId, url }], topPost: { id, title, excerpt, photo } | null }]`(2026-12-09 연결, `topPost`는 그 달 인기 글 2026-12-19 #592, 프로필 사진 기능이 없어 `avatar`는 아직 없음). 고른 블로그가 없으면 "이번 달에 글을 올린 블로그가 아직 없어요."
  - 사진과 글 수는 공개 글만 센다(8-1).
- **고르기:** 관리자 화면 전까지는 집계로 고른다: 그 달(한국 시각)에 공개 글을 많이 쓴 블로그 8개. 나중에 운영자가 `home_picks(kind='monthly', user_id, order, from, to)`에 넣는 방식으로 바꿀 수 있다.

### 8-12. 관리 화면 위치 (2026-11-20 사용자)

- **넓은 화면 통계 = 티스토리 관리.** `/blog/me/stats`는 블로그관리 홈, `/blog/me/stats/detail`은 방문 통계를 연다. 휴대폰은 앱의 4탭 통계(8-8) 그대로다.
- **블로그 관리 주소:** `/blog/manage/...`. 경로는 티스토리 관리와 같다(`posts`, `category`, `statistics/blog` …). 목록은 `utils/blog-routes.ts`의 `MANAGE_PAGES`.
- **위 막대:** 블로그 첫 화면과 같은 막대를 쓴다(테마 · 로그아웃 · ☰ 오른쪽 위). 개인 블로그 화면(왼쪽 사이드바)에서도 세 버튼은 오른쪽 위에 고정한다.
- **개인 블로그 왼쪽 메뉴 접기 (넓은 화면):** 메뉴 맨 위 [←] → 메뉴가 접혀 얇은 줄에 [→]만 남고 본문이 넓어진다. [→] → 다시 펴진다. 블로그 화면끼리 이동해도 접힌 상태가 유지된다(새로고침하면 펴짐). 서버 작업 없음.
- **색:** 기본은 우리 흑백 테마. 그래프 선 · 고른 메뉴 · 순위 숫자 같은 강조색만 라이트 빨강(`#ff5544`), 다크 형광 초록(`#39ff14`). 토큰 `--bm-accent`.

### 8-13. 블로그 관리 화면별 버튼 (티스토리 관리 실측 2026-11-20)

**공통**
- **[변경사항 저장]:** 바뀐 것이 있을 때만 켜진다. 서버에 연결된 칸(2026-12-09 #231까지: 콘텐츠 설정 · 카테고리 · 사이드바 · 메뉴 · 나의 링크 · 모바일 · 플러그인 · 블로그 설정의 블로그 정보 · 표시 시간)은 저장되면 "저장했어요."(블로그 정보는 "블로그 정보를 저장했어요.") 뒤 꺼지고, 실패하면 서버 문장(잘못된 값이면 칸별 이유, 예: "1 이상으로 입력해 주세요.")이 뜨고 켜진 채로 남는다. 아직 서버 자리가 없는 칸(댓글 설정 · 블로그 설정의 포스트 주소)은 "이 탭에서만 바뀌었어요…" 안내 뒤 꺼진다.
- **불러오기:** 화면을 열면 `GET /api/blog/settings`로 저장된 값을 채운다. 저장은 모두 설정 하나의 revision을 `If-Match`로 보낸다.
- **권한:** 모든 관리 API는 블로그 주인만(남이면 403, 비로그인 401). 저장 요청은 `Idempotency-Key`와 `If-Match`(revision)를 지킨다.
- **더미:** `front/src/dummy/blog-manage.ts` (플러그인 · 사이드바 모듈 · 유입 경로 등), 글·카테고리·댓글은 `dummy/blog.ts`.

**왼쪽 관리 메뉴**
- 프로필 카드(사진 · "○○님의 블로그" · 주소 ↗ → 내 블로그).
- **[글쓰기]** → `/blog/write`. **[⌄]** → 글 · 공지 · 서식 · 페이지(각각 `/blog/write?type=notice|template|page`; 글쓰기 화면이 종류를 받는 것은 아직 없음).
- 블로그관리 홈 · 콘텐츠 6 · 댓글·방명록 3 · 통계 2 · 꾸미기 3 · 플러그인 · 링크 1 · 관리 2. 지금 화면과 그 묶음은 강조색.
- **뺀 것:** 수익(광고를 만들지 않는다), 스킨 변경 · 스킨 편집 · 메뉴바/구독 설정(사용자 2026-11-20: 메뉴·화면·주소 모두 없음).
- **휴대폰:** "관리 메뉴"로 접힌다.

**블로그관리 홈** (`/blog/manage`)
- 숫자 7칸, **[통계 📊]** → 방문 통계.
- **그래프:** 30일, 점에 마우스를 올리거나 누르면 그날 날짜가 알약 모양이 되고 "일간 조회수 n ▲차이 | 일간 방문자 n ▲차이"가 뜬다.
- 최근 7일 통계(인기글 → 글, 유입 채널 막대, 유입 키워드), 최근 글 4개(→ 글, 첫 장은 글 요약).
- API: 8-8의 `GET /api/stats/summary`.

**글 관리** (`posts`)
- **[글 쓰기 ✎]** → 글쓰기.
- **☐(머리):** 보이는 글 전체 선택. 체크가 없으면 **[변경 ⌄]**은 꺼져 있다.
- **[변경 ⌄]:** 상태 변경(공개 · 비공개 · 보호 · 삭제), 카테고리 변경(카테고리 없음 · 각 카테고리). → `PATCH /api/posts/bulk { ids, visibility? , category? }`, 삭제는 `DELETE /api/posts { ids }`.
  - (#76, 정민성 2026-12-07) 본문은 `{ ids, visibility?, categoryId? }`(카테고리 이름은 #75 발행 본문과 같은 `categoryId`, `null`이면 카테고리 없음). `ids` 1~100개, `visibility`·`categoryId` 중 하나 이상. `Idempotency-Key` 필요, 성공 200 `{ data: { count } }`.
  - `visibility`는 `public`·`neighbor`·`mutual`·`private`(#245). 보호는 글마다 비밀번호가 필요해서 400 "보호 글은 일괄 변경으로 바꿀 수 없어요. 글마다 비밀번호를 정해 주세요."(#254). 보호 글의 공개 범위를 일괄로 바꾸면 비밀번호도 지워진다.
  - 하나라도 내 발행 글이 아니면(남의 글·없는 글·휴지통 글, 그리고 #317의 페이지·서식) 아무것도 바꾸지 않고 404(`DELETE /api/posts`와 같은 "전부 아니면 전부 안 함"). 남의·없는 카테고리면 400. 바뀐 글은 revision이 1 오른다(열려 있던 편집기의 저장은 409).
  - 줄의 [공개 ⇕](그 글 상태만 변경)도 같은 API에 `ids: [id]`로 보낸다(`PATCH /api/posts/:id`는 #75에서 글 전체 고치기라 쓰지 않는다).
  - (#190·#245) `visibility`가 `private`가 아닌데(`public`·`neighbor`·`mutual`) ids 중 하나라도 관리자 잠금 글이면 아무것도 바꾸지 않고 403 "관리자가 비공개로 바꾼 글이라 공개할 수 없어요."(404 다음, 카테고리 400 앞). 공개 범위를 안 바꾸는(카테고리만) 일괄 변경은 잠긴 글도 된다.
- **[보기 ⌄]:** 모든 글 보기 / 상태별(전체 · 공개 · 비공개 · 보호) / 카테고리별 / 정렬(최신순 · 오래된순). 목록만 거른다 → `GET /api/manage/posts?state=&category=&page=&sort=`. 정렬 `sort`는 과제 명세 필수라 [보기 ⌄] 맨 아래에 "정렬"을 더했다.
  - 보호(2026-12-11): [보기]의 "보호"는 `state=protected`로 서버에서 거르고, 보호 글 줄은 "보호"로 보인다. 여러 글을 "보호"로 바꾸기는 글마다 비밀번호가 필요해 막고, 글 수정의 발행 창(공개 설정 "보호" + 비밀번호 4~30자)에서 바꾸게 안내한다. 발행 창은 전체·이웃·서로이웃·비공개·보호를 그대로 서버에 보낸다.
  - 서버 연결됨(#235): 목록·"글 관리 n"(거른 뒤 전체 수)·페이지 번호(20개씩)를 서버 값으로 그린다. 보기·검색·정렬을 바꾸면 1페이지부터, 상태·카테고리 변경·삭제 뒤에는 지금 페이지를 다시 읽는다(삭제로 빈 페이지가 되면 앞 페이지). 보호는 "보호 글은 아직 서버에서 지원하지 않아요." 관리자 잠금 글은 줄에 "관리자 잠금". vite 개발 모드는 예전처럼 화면에서 거른다.
- **[검색]:** 칸이 검색 줄로 바뀜. 제목 · 내용 · 태그 고르고 Enter. [닫기]는 검색을 지운다. → 같은 API에 `field=&q=`.
  - (#76, 정민성 2026-12-07) `GET /api/manage/posts?state=&category=&page=&sort=&field=&q=` → `{ data: { items: [{ id, title, categoryId, visibility, publishedAt, adminLocked }], total, page, pageSize } }`(`adminLocked`는 #190, 줄에 자물쇠 표시). 본인 글만(비로그인 401), 발행 글만(임시저장·휴지통 제외). `state`는 `all`·`public`·`neighbor`·`mutual`·`private`(#245, `protected`는 보호 글 작업 전까지 400). 화면이 페이지 번호라 `page`(1부터, 20개씩), `total`은 거른 뒤 전체 수.
  - `state`: `all`(기본)·`public`·`neighbor`·`mutual`·`private`·`protected`(#245·#254). `protected` = 비밀번호가 있는 비공개 글, `private` = 비밀번호가 없는 비공개 글. 줄의 `visibility`도 보호면 `"protected"`.
  - `category`: 카테고리 id(그 카테고리만, 위 단이면 하위 포함 — 블로그 목록과 같음) 또는 `none`(카테고리 없음).
  - `sort`: `latest`(기본)·`oldest`, 발행 시각 기준. `field`: `title`(기본)·`content`·`tag`, `q`: 1~100자. 제목·내용은 포함 검색(`%`·`_`는 글자 그대로, 영문 대소문자 무시. 서버는 `instr` — D1이 50바이트 넘는 `LIKE` 패턴을 거절해서, #272), 태그는 같은 태그.
  - 잘못된 값(모르는 `state`·`sort`·`field`, `page` 0·문자)은 400.
- **줄에 마우스:** [수정] → 글쓰기(`/blog/write?id=`, 불러오기는 아직), [삭제] → 확인 창 뒤 삭제, [통계] → 방문 통계(티스토리는 글별 통계 `/manage/statistics/entry/:id`; 우리는 아직 블로그 전체 통계), [공개 ⇕] → 그 글 상태만 변경(`PATCH /api/posts/:id { visibility }`).
- 아래 페이지 번호(‹ 1 ›).

**페이지 관리 · 공지 관리 · 서식 관리** (`pages`, `notices`, `templates`)
- 비어 있으면 "아직 등록된 ○○가(이) 없습니다." + [새 ○○ 쓰기]. 머리 [○○ 쓰기 ✎] → `/blog/write?type=`.
- [변경 ⌄](서식은 [삭제 ⌄]) → 체크한 것 삭제. [검색] → 제목.
- API: `GET/DELETE /api/manage/{pages|notices|templates}`. **연결됨(#317 화면):** 20개씩, 검색은 서버(`?q=`, 제목), 쪽수가 2쪽 이상이면 아래 페이지 번호. 삭제는 확인 창 뒤 공지·페이지는 휴지통, 서식은 영구 삭제. 공지·페이지 제목은 그 글로 이동. vite dev는 예시 목록 그대로.
  - (#317, 정민성 2026-12-10) **글 종류 `kind`**(`post`·`page`·`template`, `0008`의 `posts.kind`)는 처음 임시저장 `POST /api/posts/drafts { title, doc, kind? }`(없으면 `post`) 때 정하고 바꾸지 않는다(임시저장 고치기·발행·고치기에 `kind`를 보내면 400). 글쓰기 `?type=notice`는 종류가 아니라 `kind: "post"` + 발행 창 `isNotice: true`.
  - **페이지:** 글처럼 발행하고 읽기 규칙·주소(`/blog/p/:id`)도 같다. 블로그 글 목록·태그·카테고리 글 수·글 관리·피드·홈·검색에는 나오지 않는다. 카테고리·태그·공지를 보내면 400 "페이지에는 카테고리·태그·공지를 넣지 않아요."
  - **서식:** 발행하지 않는다(400 "서식은 발행하지 않아요."). 임시저장으로만 저장, 50개까지(넘으면 400 "서식은 50개까지 저장할 수 있어요."). 임시저장 목록·개수에는 안 나오고(`post`·`page`만, 줄에 `kind`), `GET /api/posts/drafts/:id`로 불러와 화면이 새 임시저장 글에 복사한다.
  - **목록:** `?page=`(20개씩)·`?q=`(제목, 100자, `instr`) → 공지·페이지는 글 관리와 같은 `{ items, total, page, pageSize }`(최신 발행순), 서식은 `items: [{ id, title, savedAt }]`(최근 저장순). 공지 = `kind='post'` + `is_notice=1`.
  - **지우기** `DELETE { ids }`(1~100개): 공지·페이지는 휴지통(`DELETE /api/posts`와 같음), 서식은 바로 지움(사진 묶음도). 하나라도 대상이 아니면 아무것도 안 바뀌고 404.

**카테고리 관리** (`category`)
- **뺀 것:** 줄의 [관리](주제 연결 · 공개 설정)와 위 안내의 [자세히 보기](도움말)는 뺐다(2026-12-11 팀장 결정: 과제 명세의 필수·선택 어디에도 없음).
- [전체 펼치기] [전체 접기] → 하위 카테고리 보이기/숨기기. "n / 500"은 카테고리 수.
- **줄에 마우스:** [추가] → 그 아래 하위 카테고리 입력(Enter 저장, Esc 취소), [수정] → 이름 입력, [이동] → "끌어서 옮겨 주세요" 안내(줄을 끌면 순서가 바뀜), [삭제] → 글이 있으면 꺼져 있다.
- **[+ 카테고리 추가]** → 이름 칸 + [취소] [추가].
- **[변경사항 저장]** → `PUT /api/categories { tree: [{ id?, name, children }] }` (순서 포함). 글이 있는 카테고리 삭제는 서버도 409.
  - (#73) 트리 **전체**를 보낸다. `id`가 없으면 새 카테고리, 보내지 않은 id는 삭제. `Idempotency-Key`·`If-Match` 필요, 응답은 저장된 트리(새 id 포함) + 다음 `revision`.
  - 서버도 **2단까지만** 받는다(하위 아래에 또 있으면 400 "카테고리는 2단까지 만들 수 있어요."). 500개는 위·하위 합친 수, 이름은 1~40자.
  - 화면 `Cat.children`은 지금 이름(`string[]`)만 가진다. 서버 연결 때 `{ id, name }[]`로 바꿔야 이름 변경·이동을 id로 구분한다.
  - 내 트리 불러오기: `GET /api/categories` → `[{ id, name, children: [{ id, name }] }]` + `revision`.
  - (#73) 지우는 카테고리에 휴지통 밖 글(공개·비공개·임시저장)이 하나라도 있으면 409 "글이 있는 카테고리는 삭제할 수 없어요.…". 휴지통 글만 있으면 지우고, 그 글들은 같은 저장 묶음에서 카테고리 없음(`category_id` NULL)이 된다.
- **카테고리 설정:** 이름 표시 글자 수, 글 수 표시, 새 글 표시와 기간(1~7일) → `PATCH /api/blog/settings { category: {...} }`.
  - (#100) `category: { nameLength, showCount, showNew, newDays }`. `nameLength` 1~40(카테고리 이름 최대 40자), `showCount`·`showNew`는 `true`·`false`, `newDays` 1~7 정수. 보낸 칸만 바뀐다. 저장한 적 없으면 화면 기본값 `{ nameLength: 27, showCount: true, showNew: true, newDays: 3 }`.
  - `showNew`·`newDays`는 블로그 카테고리 목록 `hasNew`(8-5)에 바로 쓰인다. `nameLength`·`showCount`는 화면이 그릴 때 쓰는 값인데, 남의 블로그 화면은 `GET /api/blog/settings`(본인만)를 못 읽으므로 블로그 정보 API(`GET /api/blogs/:userId`)에 표시 설정을 넣을 때 같이 정한다.
  - (#400, 박세웅 2026-12-11) 남의 블로그 화면은 `GET /api/blogs/:userId`의 `categoryDisplay: { nameLength, showCount }`로 읽는다. 저장은 지금처럼 `PATCH /api/blog/settings { category }`다.

**콘텐츠 설정** (`setting/contents`)
- 기본 글 상태(공개 · 보호 · 비공개), 단락 앞뒤 공백(사용 · 사용 안 함), CCL(표시 · 표시 안 함). → `PATCH /api/blog/settings { contents }`. (CCL "표시합니다"를 고른 뒤 나오는 세부 항목은 실측하지 않음.)

**댓글 관리 · 방명록 관리 · 휴지통** (`comments`, `guestbook`, `…/trash`)
- [보기 ⌄]: 모든 댓글 보기 · 댓글 · 답글 · 문장 의견(8-20, #622)(고정·응원은 그런 기능이 없어 뺐다, #266). [댓글 휴지통 >] ↔ [댓글 관리 >].
- [변경 ⌄]: 관리 화면은 "휴지통으로 이동", 휴지통은 "복구" · "영구 삭제". 줄의 [삭제]/[복구]도 같다.
- 실측한 블로그에 댓글이 없어 **줄 모양(작성자 · 내용 · 글 제목 · 날짜)과 변경 항목은 우리가 정했다.**
- API(댓글, #266): `GET /api/manage/comments?trash=&view=&q=&page=` → `{ items, total, page, pageSize }` 20개씩 최신순. `trash=true`면 휴지통, `view`는 `all`·`comment`·`reply`, `q`는 내용 검색(100자). 줄 `{ id, postId, postTitle, parentId, userId, nickname, text, at, deletedAt, replyCount }`. 내 글(발행, 휴지통 제외)의 댓글·답글이고 내가 단 것도 나온다. 휴지통에는 **내가 지운 것만** 나온다(작성자가 지운 것·관리자가 신고 조치로 지운 것은 안 나옴).
  - [변경] → `POST /api/manage/comments/trash { ids }` · `POST …/restore { ids }` · `DELETE /api/manage/comments { ids }`(영구 삭제, 1~100개). 하나라도 대상이 아니면 아무것도 안 바뀌고 404 "댓글을 찾을 수 없어요." 영구 삭제는 첫 댓글이면 그 밑 답글도 함께 지운다 → 확인 창에 "답글 n개도 함께 지워져요"(`replyCount`). 처리 전 신고가 있으면 409 "신고 처리 중인 댓글은 영구 삭제할 수 없어요." 문구 그대로.
  - 화면(연결됨, 2026-12-11, `manage-comments.tsx`): 서버 목록·보기·검색·페이지 번호, 휴지통으로 이동·복구·영구 삭제(확인 창, 딸린 답글 수 안내). 글 제목은 그 글 댓글로, 이름은 그 사람 블로그로.
- 방명록 관리 · 휴지통(2026-12-09 연결): `GET /api/manage/guestbook?trash=1&q=`, [변경] 휴지통으로 이동 · 복구 · 영구 삭제 → `POST /api/manage/guestbook/trash|restore { ids }`, `DELETE /api/manage/guestbook { ids }`(휴지통 것만, 확인 창). [더 보기]로 20개씩.

**방명록** (`/blog/me/guestbook`, `/blog/u/:id/guestbook`; 넓은 화면은 사이드바 "방명록", 휴대폰은 블로그 홈 "방명록")
- 위에 입력 칸(1000자) + [남기기] → `POST /api/blogs/:userId/guestbook { text }`, 아래에 최신순 목록(`GET …/guestbook`, [더 보기]). 쓴 사람·블로그 주인만 [삭제](확인 창) → `DELETE …/guestbook/:id`, 주인의 방명록 휴지통으로 간다.

**댓글·방명록 설정** (`setting/comments`)
- ~~댓글 작성(로그인한 사용자만 · 비로그인 사용자도)~~ 화면에서 뺐다(2026-12-11, 로그인해야 블로그를 볼 수 있어 의미 없음 — 공동규칙 4절 12-09 배분). 누가 쓸지는 8-15 "댓글 쓰기"(`commentAudience`). 방명록(허용 · 비허용, 허용이면 작성 권한 줄이 보임), 스팸 댓글 휴지통 보내기(사용 · 사용 안 함).
- **스팸필터 4칸:** IP · 사이트 · 본문 · 이름. 칸에 쓰고 [+]/Enter → 목록에 추가, ✕ → 빼기. 같은 값은 한 번만.
  - **서버 연결(#398, 최성원 2026-12-11):** 화면을 열면 `GET /api/blog/spam-filters`로 네 칸을 채우고, [변경사항 저장] → `PUT /api/blog/spam-filters { ip, site, body, name }`(네 칸 통째로) → "스팸필터를 저장했어요.". 서버가 막으면(잘못된 IP, 길이 초과, 100개 초과) 서버 문구를 띄우고 저장 표시를 그대로 둔다.
- API: `PATCH /api/blog/settings { comments }`, `PUT /api/blog/spam-filters { ip[], site[], body[], name[] }`. 서버는 새 댓글이 필터에 걸리면 휴지통으로 보낸다.
  - 화면(2026-12-11): "스팸 댓글 휴지통 보내기", 방명록 작성(허용·비허용 + 작성 권한 전체공개·이웃·서로이웃), 8-15 "스팸 차단"·"댓글 쓰기"·"안부글 쓰기"는 서버 저장(`comments.spamToTrash`·`guestbookAudience`·`commentAudience`). 방명록 비허용 = 8-15 안부글 쓰기 "사용 안 함" = `none`으로 두 화면이 같은 칸을 바꾼다. 스팸필터 4칸과 8-15 차단할 단어·사용자는 스팸 필터 API(#375, 박세웅)에 저장한다(#398, 화면 연결 최성원).
- **하나로 합친 저장 위치(2026-11-25 정리):** 8-15의 댓글·안부글 권한과 차단 설정도 이 두 곳에 저장한다.
  - `comments` = `{ login, guestbook, guestbookWho, spamToTrash, commentAudience, guestAudience }`. `login`(로그인한 사용자만 · 비로그인 사용자도)은 이 화면, `commentAudience`·`guestAudience`(전체공개 · 이웃 · 서로이웃 · 사용 안 함)는 8-15 화면이 바꾼다. 댓글을 쓰려면 두 조건을 모두 통과해야 한다.
  - 8-15 차단 설정의 "스팸 차단"은 `comments.spamToTrash`, "차단할 단어"는 스팸 필터 `body[]`, "차단할 사용자"는 스팸 필터 `name[]`과 같은 값이다.
  - **서버 칸(#329 ①, 박세웅 2026-12-10):** `GET/PATCH /api/blog/settings`의 `comments` = `{ spamToTrash: boolean, commentAudience: "public" | "neighbor" | "mutual" | "none" }`, 처음 값 `{ spamToTrash: true, commentAudience: "public" }`. 화면 글자(8-13 "사용합니다."·"사용하지 않습니다.", 8-15 "사용"·"사용 안 함", 전체공개·이웃·서로이웃·사용 안 함) 대신 이 값으로 저장하고 화면이 글자로 바꾼다. `login` 칸은 뺀다(로그인해야 댓글을 쓸 수 있음, 팀장 2026-12-10). 방명록 칸(`guestbook`·`guestbookWho`·`guestAudience`)은 최성원이 같은 `comments` 안에 더한다.
  - **방명록 쓰기 권한 `guestbookAudience`(#381, 최성원 2026-12-11):** 같은 `comments` 안, 값은 `commentAudience`와 같은 4가지(처음 `public`). `POST /api/blogs/:userId/guestbook` 때 블로그 주인과 쓰는 사람의 이웃 관계로 본다(`neighbor` 쓰는 사람이 주인을 이웃 추가, `mutual` 서로, `none` 아무도). 주인 자신은 늘 쓸 수 있다. 아니면 403 "블로그 주인이 방명록 쓰기를 허용한 사람만 쓸 수 있어요." → 방명록 화면이 이 문구를 그대로 띄운다. 옛 `guestbook`·`guestbookWho`·`guestAudience` 세 칸은 이 한 칸으로 합쳤다.
  - **댓글 쓰기 권한 `commentAudience`:** 댓글·답글을 쓸 때 글 주인과 쓰는 사람의 이웃 관계로 본다. `public` 로그인한 누구나, `neighbor` 쓰는 사람이 글 주인을 이웃으로 추가했을 때, `mutual` 서로 추가했을 때, `none` 아무도. 글 주인 자신은 늘 쓸 수 있고 관리자라고 따로 허용하지 않는다. 아니면 403 "블로그 주인이 댓글 쓰기를 허용한 사람만 쓸 수 있어요." 검사 순서는 읽을 수 없는 글 404 → 댓글을 막은 글 403 → 답글 대상이 없으면 400 "답글을 달 댓글을 찾을 수 없어요." → 이 403. 고치기·지우기·좋아요·목록은 막지 않는다. `spamToTrash`는 스팸 필터(#329 ②)가 쓴다.
  - **스팸 필터·차단된 댓글(#329 ②, 박세웅 2026-12-10):** `GET/PUT /api/blog/spam-filters { ip[], site[], body[], name[] }`(PUT은 네 칸을 통째로 바꿈, `Idempotency-Key`, 칸마다 100개, 앞뒤 공백 지움, 빈 값·같은 값(대소문자 무시) 400, 길이 ip 45 · site 200 · body 50 · name 30자(아이디 최대 길이), ip는 IPv4·IPv6 주소만). 걸리는 조건(대소문자 무시): `ip` 쓰는 사람 접속 IP와 같음(IP를 모르면 안 걸림, IP는 어디에도 저장하지 않음) · `site` 댓글에 그 주소가 들어 있음(양쪽에서 `http://`·`https://`·`www.`를 떼고 비교) · `body` 댓글에 그 단어가 들어 있음 · `name` 쓰는 사람의 별명 또는 아이디와 같음. 글 주인 자신의 댓글은 거르지 않는다. `spamToTrash`가 켜져 있을 때만 걸린 새 댓글·답글을 저장하면서 바로 글 주인 휴지통으로 보내고(알림 없음, 쓴 사람에게는 보통 201), 꺼져 있으면 그대로 저장한다. 댓글 고치기도 같은 필터를 거쳐, 고쳐서 걸리면 휴지통으로 가고 쓴 사람에게는 보통 200이다(#375 리뷰). 걸린 댓글은 댓글 휴지통에서 복구·영구 삭제된다.
  - 담당: 박세웅

**방문 통계** (`statistics/blog`)
- [조회수|방문자], [일간|주간|월간]. 막대에 마우스/누름 → 그 날짜(주) 제목과 "일간 조회수 n ▲차이". ‹ › → 이전/다음 21칸.
- 아래 검색 · SNS · 기타 · 디바이스 표("유입·디바이스는 최근 7일 기준이에요."), [기타 유입 자세히 보기] → 유입 경로, 인기글, 유입 키워드.
- API: `GET /api/stats?metric=views|visitors&period=day|week|month&to=YYYY-MM-DD&count=21`, 표는 `GET /api/stats/summary`의 `inflow`(#381, 2026-12-11) = `{ search: [{ name, count }](네이버·다음·구글·줌·빙·야후·기타 검색), sns: [{ name, count }](카카오톡·카카오스토리·페이스북·트위터·유튜브·인스타그램·기타 SNS), other: [직접 유입, 기타 유입], device: [{ name: PC|모바일, percent }] }`. 막대에서 고른 날짜와 관계없이 최근 7일이다(옛 `GET /api/stats/inflow?date=`는 만들지 않았다). 디바이스는 글을 읽을 때 User-Agent로 기록(마이그레이션 `0033`)하므로 그 전 읽기는 비율에 없다.

**유입 경로** (`statistics/referrer`)
- 순위(주소 · 수), 로그 [최신순 ⌄](최신순 · 유입순). 주소를 누르면 새 탭. → `GET /api/stats/referrers?days=3&sort=`.

**사이드바** (`design/sidebar`)
- 기본 모듈 [+] → 사이드바1로, 사이드바1 [—] → 기본 모듈로. 사이드바1 줄은 끌어서 순서 변경. [↻ 초기화] → 처음 상태. [미리보기 ↗] → 안내만.
- 사이드바 설정: 최근 글/댓글/공지 개수 · 글자 수, 글 보관함 개월, 링크 글자 수, 태그 개수 · 순서(임의순 · 이름순 · 인기순).
- API: `PUT /api/blog/sidebar { modules: string[] }`(위 [변경사항 저장]), `PATCH /api/blog/settings { sidebar }`(아래 [변경사항 저장]). 서버 연결됨(#231).

**메뉴** (`design/menu`) · **나의 링크** (`link/my`)
- 줄 끌어서 순서 변경, ✕ → 빼기(티스토리 줄의 마우스 버튼은 실측하지 않아 ✕로 만듦).
- [+ 메뉴 추가] → 이름, [+ 링크 추가] → "url을 입력해주세요" · "이름" + [취소] [추가](둘 다 써야 켜짐). 링크는 "n / 100".
- API: `PUT /api/blog/menu { items }`, `PUT /api/blog/links { items: [{ url, name }] }` (http/https만, 100개까지). 서버 연결됨(#231). 링크 줄은 "이름 (주소)"로 보인다. http/https가 아닌 주소는 "http:// 또는 https://로 시작하는 주소를 입력해 주세요."

**모바일** (`design/mobile`)
- 모바일웹 자동 연결(사용 · 사용 안 함) + 휴대폰 크기 미리보기.
- API: `PATCH /api/blog/settings { mobile }`.

**플러그인** (`plugins`)
- [보기 ⌄](전체 · Best · 글쓰기 · 글보내기 · 꾸미기 · 관리 및 통계 · 스팸/불펌 방지 · 멀티미디어 · PC · 모바일), [검색] → 이름으로 거름.
- 카드 누름 → 설명 창: [해제](켜진 것만) · [적용] → 바로 저장되고 "사용중" 표시가 바뀐다. → `PUT /api/blog/plugins/:id { on }`(서버 연결됨, #231). 플러그인별 설정 값(`options`)은 서버에 칸이 없다.
- 다른 회사 이름이 붙은 플러그인(포털 검색창, 분석 도구)은 넣지 않았고, 배너는 색 상자로 그렸다. 플러그인별 설정 칸(예: 검색창 폭)은 아직 없다.

**블로그 설정** (`setting/blog`)
- 블로그 사진(+ → 파일 고르기, 미리보기 → [변경사항 저장] 때 올리고 `image`로 저장), 블로그 이름 · 닉네임 · 설명, 아이콘 · 파비콘 [불러오기] → 파일 고르기 → 바로 올리고 저장("아이콘을 저장했어요."), [삭제] → `null`로 저장(저장된 사진이 있을 때만 누를 수 있음). 줄 왼쪽에 지금 사진을 미리 보여 준다.
- 파일 형식: 서버가 받는 사진(JPG · PNG · WebP, 3-1)만. ICO는 받지 않아 파비콘 안내도 "JPG, PNG"로 적는다(#395).
- 주소 설정: 기본 도메인 · 사이트맵 주소(지금 주소로 표시). 글 주소는 과제 명세 필수인 슬러그 주소(`/blog/p/:slug`, 8-0) 하나다.
- **뺀 것:** 개인 도메인 설정([도메인 연결하기]), 데이터 관리(블로그 폐쇄 · 백업), 포스트 주소(숫자 · 문자), RSS(전체 · 부분 공개, 개수)는 뺐다(2026-12-11 팀장 결정: 과제 명세의 필수·선택 어디에도 없음).
- 기타 설정: 표시 시간(시간대).
- API: `PATCH /api/blog { title, nickname, intro, image }`(8-6 홈편집·8-15 블로그 정보와 같은 API), `PATCH /api/blog/settings { timezone }`.
- **서버 연결됨(#231):** 블로그 이름 · 닉네임 · 설명 → `PATCH /api/blog { title, nickname, intro }`, 표시 시간 → `PATCH /api/blog/settings { timezone }`. 블로그 사진 · 아이콘 · 파비콘 → `PATCH /api/blog { image, icon, favicon }`(#395, 2026-12-11 연결).
  - (#376, 2026-12-11) 블로그 사진은 `PATCH /api/blog { image }`, 아이콘·파비콘은 `{ icon, favicon }`로 저장한다. 값은 내 사진 id 또는 `null`, `GET /api/blog`에 같은 이름으로 나온다. 블로그 초기화 때는 네 사진 칸도 비운다.
- **아이콘 · 파비콘 [불러오기] (2026-11-25 추가):** 3-1 업로드 API로 올린 뒤 `PATCH /api/blog { icon, favicon }`(사진 id). 서버 박세웅(#376), 화면 최성원(#395). 아이콘은 저장·미리보기까지이고, 아이콘을 보여 줄 다른 화면은 명세에 정해져 있지 않다.

**팀블로그** (`teamblog`)
- [초대하기] → 아래에 아이디 칸 + 권한(편집자 · 관리자) + [취소] [초대]. 초대하면 "…님을 편집자로 초대했어요. 상대가 수락하면 활동 중인 멤버가 돼요." 없는 아이디·나 자신·이미 초대한 사람·20명 초과는 서버 문구를 그대로 띄운다.
- 활동 중인 멤버 n: 소유자 → 활동 중 → 초대 중 순서. 줄마다 권한(소유자·관리자·편집자, 강조색) · 프로필 · 이름(아이디) · "작성글 n · 가입 날짜"(초대 중이면 "초대 중 · 날짜"). 소유자가 아닌 줄에 [관리자로]/[편집자로] · [내보내기](초대 중이면 [초대 취소], 확인 창). [변경 ⌄] → 관리자로 변경 · 편집자로 변경 · 내보내기(고른 줄). 검색은 이름·아이디로 거른다.
- 받은 초대 · 참여 중인 팀: 초대받은 팀은 [수락] [거절], 들어간 팀은 [나가기](확인 창).
- API(#381, 최성원 2026-12-11): `GET /api/blog/members`, `POST /api/blog/members/invite { loginId, role? }`(201), `PATCH /api/blog/members/:userId { role: manager|editor }`, `DELETE /api/blog/members/:userId`, `GET /api/me/teams`, `POST /api/me/teams/:blogId/accept`, `DELETE /api/me/teams/:blogId`. 표 `blog_members`(마이그레이션 `0034`). 본인 블로그만, 남의 팀을 바꾸면 404.
- 범위 밖: 팀원이 주인 블로그에 글을 쓰는 권한은 없다(이번엔 팀 목록·권한 표시만). vite 개발 모드는 서버가 없어 소유자 한 줄만 보이고 "vite 개발 모드에는 서버가 없어 팀원을 초대할 수 없어요"라고 안내한다.
- 담당: 최성원(2026-12-11, 원래 박세웅 `feat/backend-profile-members`)

### 8-14. ☰ 메뉴의 블로그 항목 · 책갈피(북마크) (2026-11-21 사용자)

- **☰ 다이어리 묶음:** 홈 화면 · 내 블로그 · 검색 · 기록 분석 · 북마크 · 휴지통(→ `/blog/manage/posts/trash`, 2026-12-15) · 설정(→ `/blog/me/settings`, 8-15). 전체 목록은 9절.
  - **홈 화면**(옛 "다이어리 홈") → 블로그 첫 화면 `/blog`.
  - **검색** → 블로그 검색 `/blog/explore`.
  - **북마크** → 내 북마크 글 `/blog/bookmarks`.
  - **내 블로그**(옛 "마이페이지") → 내 블로그 `/blog/me`.
  - **뺀 것:** 로그 북, 내 장소, 캘린더.
- **블로그 안에서 ☰ 이동:** `/blog` 주소는 페이지를 새로 불러오지 않고 이동한다. 그래서 공감 · 북마크 · 메뉴 접힘이 블로그 화면끼리 이동해도 유지된다(`app/blog/layout.tsx`의 `BlogStateProvider`). 주소창에서 새로고침하면 처음 상태로 돌아간다(서버 연결 전).
- **책갈피 버튼:** 글마다 있다. 휴대폰 피드 · 내 블로그 카드 · 글 화면은 반응 줄 오른쪽, 넓은 화면 첫 화면 목록은 공유 옆. 아이콘은 ☰ 북마크와 같은 책갈피.
  - 누르면 북마크(아이콘이 채워짐, "북마크했어요" 안내), 다시 누르면 해제.
  - API: `PUT /api/bookmarks/:postId` / `DELETE /api/bookmarks/:postId`. 본인 것만, 읽을 수 없는 글(남의 비공개 글)은 404. 목록에서 채워진 아이콘은 `GET /api/post-counts`의 `bookmarked`(2026-12-09 서버 연결, 예시 글은 이 탭에만).
- **북마크 화면** (`/blog/bookmarks`): 내가 북마크한 글만, 최근에 북마크한 것부터 카드로. 읽을 수 없게 된 글은 빠진다. 비어 있으면 "북마크한 글이 없어요…".
  - API: `GET /api/bookmarks?cursor=` → `[{ postId, bookmarkedAt, post }]`, 20개씩 `nextCursor`. 화면을 열 때마다 다시 읽는다(10쪽=200개까지). 로그인할 때도 한 번 읽어 아이콘을 채운다.

### 8-15. 설정 (/blog/me/settings, 네이버 블로그 관리 화면 기준, 2026-11-21 사용자)

- **들어가는 곳:** 오른쪽 위 ☰ 메뉴의 다이어리 묶음 맨 아래 **설정**(모든 화면 공통). 내 블로그 왼쪽 메뉴에는 넣지 않는다(사용자 2026-11-21). 왼쪽 메뉴의 "홈 피드"는 **홈**으로 이름을 바꿨고, "홈편집"은 그대로다(넓은 화면에서는 설정 > 꾸미기 설정 > 홈편집으로 열림).
- **실측 범위:** naver.com은 브라우저 안전 제한으로 열 수 없어, 사용자 캡처 1장(기본 설정 탭 · 왼쪽 메뉴 · 블로그 정보 윗부분)만 보고 만들었다. 그 밖의 페이지 줄 · 고르기 항목은 **실측 아님**(우리가 정함). 캡처를 받으면 맞춘다.
- **탭 없음:** 위 탭(기본 설정 · 꾸미기 설정 · 메뉴·글 관리 · 내 블로그 통계)은 뺐다(사용자 2026-11-21). `/blog/me/settings`는 왼쪽 메뉴 + 본문만 나온다.
- **왼쪽 메뉴(캡처 기준 + 사용자 요청):**
  - 기본 정보 관리: **블로그 정보**(블로그 주소 · 블로그명 25자 · 별명 10자 · 소개글 200자 · 프로필 이미지[등록] → 미리보기, [확인] 때 올리고 `image`로 저장(#395)), 기본 서체 설정(서체 · 글자 크기). 블로그명을 저장하면 내 블로그 브라우저 탭 제목도 바로 그 이름이 된다(2026-12-09, 전에는 "별명님의 블로그" 그대로).
  - 사생활 보호: 블로그 초기화, 콘텐츠 공유 설정(오른쪽 버튼 금지 · 자동출처 · CCL). 방문집계 보호 설정은 뺐다(사용자 2026-11-21).
  - **블로그 초기화:** 지금까지 내가 작성한 글과 업로드한 사진 · 동영상을 모두 지우고 블로그를 처음 상태로 되돌린다. 확인 문구 "블로그 초기화"를 입력해야 [블로그 초기화]가 눌리고 → 확인 창 → `POST /api/blog/reset { confirm: "블로그 초기화" }`(2026-12-09) → 내 블로그를 새로 연다. 서버는 내 글(임시저장·휴지통 포함)과 태그 · 사진 연결 · 그 글의 댓글 · 공감 · 북마크 · 읽음 · 알림, 내가 올린 사진 · 동영상 · 파일(R2 파일까지), 카테고리, 스팸 필터(#329 ②)를 지우고 블로그 설정을 기본값으로 돌린다. 계정 · 별명 · 블로그 이름 · 소개는 남는다. 되돌릴 수 없다.
  - 스팸 차단 관리: 차단 설정(스팸 차단 · 차단할 단어 · 차단할 사용자), 차단된 글목록(서버 목록, #398), 댓글·안부글 권한(전체공개 · 이웃 · 서로이웃 · 사용 안 함).
  - 이웃 관리: 내가 추가한 이웃 · 나를 추가한 이웃(이웃목록 화면을 그 탭으로 연다), 서로이웃 신청(나를 이웃으로 추가했지만 내가 아직 추가하지 않은 사람, 최신순 → `GET /api/neighbors/requests`. 줄마다 이름(→ 그 블로그) · 시간 · [이웃추가] → `POST /api/neighbors/:userId`, "서로이웃이 되었어요." 뒤 목록에서 빠진다. 없으면 "받은 서로이웃 신청이 없습니다." 서버 연결됨(#233)).
  - 메뉴·글 관리 바로가기: 글 관리 · 카테고리 관리 · 댓글 관리(블로그 관리 화면).
  - 뺀 것: 네이버ID 타입 · 연령그룹(네이버 계정 정보), 공지사항 · 블로그 이용 Tip · 블로그 마켓.
- **모바일 > 모바일 화면 관리:** 메뉴 맨 아래. 누르면 홈편집 화면(옛 꾸미기 설정 화면)이 본문에 나온다(`/blog/me/settings/home-edit`). 넓은 화면에서 `/blog/me/edit`도 여기로 연다. 휴대폰은 앱처럼 커버의 [홈편집] → 홈편집 화면 그대로(8-6).
- **[확인]:** 바뀐 것이 있을 때만 켜진다. 블로그 정보 · 기본 서체 · 콘텐츠 공유는 서버에 저장된다(#231, 블로그 정보는 "블로그 정보를 저장했어요.", 서체·공유는 "저장했어요."). 댓글·안부글 권한과 차단 설정의 스팸 차단은 서버에 저장된다(2026-12-11). 차단할 단어·사용자도 스팸 필터 API로 저장된다(#398): 차단 설정 [확인] → 스팸 차단은 `PATCH /api/blog/settings`, 단어·사용자는 쉼표로 나눠 앞뒤 공백·빈 값·같은 값을 뺀 뒤 `PUT /api/blog/spam-filters`(IP·사이트 칸은 지금 값 그대로). 둘 다 되면 "저장했어요.", 하나라도 막히면 서버 문구.
- **차단된 글목록 화면(#398, 2026-12-11):** `GET /api/blog/blocked?page=` 줄마다 쓴 사람 별명 · 글 제목 · 댓글 · 시각 · 걸린 필터(IP · 사이트 · 본문 · 이름). 20개씩, 더 있으면 [이전]·[다음]. 없으면 "차단된 글이 없습니다.". 복구·영구 삭제는 블로그 관리 → 댓글 관리 휴지통에서 한다(안내 문장과 링크).
- **API:** 블로그 정보는 `PATCH /api/blog { title, nickname, intro, image }`(8-6·8-13과 같은 API), 서체·공유는 `GET/PATCH /api/blog/settings { font: { font, size }, share: { rightClick, source, ccl } }`, 댓글·안부글 권한은 `PATCH /api/blog/settings { comments: { commentAudience, guestAudience } }`, 차단 설정은 `PATCH /api/blog/settings { comments: { spamToTrash } }`와 `PUT /api/blog/spam-filters`(8-13 "하나로 합친 저장 위치", 2026-11-25 정리), `GET /api/blog/blocked`, `GET /api/neighbors/requests`, `POST /api/blog/reset`(확인 문구 + 재로그인 확인, 내 글 · 사진 · 동영상 · 댓글 · 카테고리 삭제). 본인만, 남이면 403.
- **(#329 ②, 박세웅 2026-12-10) 차단 설정·차단된 글목록:** "차단할 단어"(쉼표로 적는 칸)는 스팸 필터 `body` 목록, "차단할 사용자"는 `name` 목록과 같은 값이다(`GET/PUT /api/blog/spam-filters`, 따로 저장하지 않음). 차단된 글목록은 `GET /api/blog/blocked?page=` → `{ items, total, page, pageSize }`, 줄은 댓글 관리 줄(`ManageComment`)에 걸린 칸 `spam`(`["body"]` 등)을 더한 모양, 20개씩 최신순. 필터에 걸려 지금 내 휴지통에 있는 댓글만 나오고, 복구하면 목록에서 빠진다.
- **(#329 ①, 박세웅 2026-12-10) 서버 칸:** 댓글·안부글 권한의 댓글 쪽은 `comments.commentAudience`(전체공개 `public` · 이웃 `neighbor` · 서로이웃 `mutual` · 사용 안 함 `none`), 차단 설정의 스팸 차단은 `comments.spamToTrash`(`true`·`false`)로 저장된다(8-13 "댓글·방명록 설정"과 같은 칸). 화면 연결은 최성원. 스팸 필터·차단된 글목록은 #329 ②.
- **안부글 쓰기(2026-12-11):** 댓글·안부글 권한의 "안부글 쓰기"는 `comments.guestbookAudience`(8-13 "댓글·방명록 설정"의 방명록 작성과 같은 칸, 처음 전체공개)로 저장된다. [확인]이 "댓글 쓰기"와 함께 `PATCH /api/blog/settings { comments: { commentAudience, guestbookAudience } }`로 보낸다.
- **휴대폰 아래 탭:** 탐색 아이콘을 나침반에서 돋보기로 바꿨다(사용자 2026-11-21). 누르면 탐색(검색) 화면.

### 8-17. 페이지 이동과 방문 기록별 스크롤 복원 (2026-11-26)

- **대상:** 앱 안의 모든 페이지 이동(`/blog/...`, `/blog/write`). 글 보기(8-4)에서 가장 잘 보인다.
- **요구 동작:**
  - **새 방문:** 글 제목·카드·메뉴·검색 등 링크로 새 방문 기록이 생기면 맨 위에서 시작한다. 앞 페이지의 스크롤 위치를 이어받지 않는다.
  - **뒤로가기:** 그 방문 기록에서 마지막으로 보던 위치로 돌아간다.
  - **앞으로가기:** 그 방문 기록에서 마지막으로 보던 위치로 돌아간다.
  - **방문 기록별로 구분한다(주소별이 아님):** 같은 글을 두 번 방문하면 두 기록의 위치는 따로다. 예) 글 A 처음 열기 → 맨 위 / A 중간까지 읽고 글 B 열기 → B 맨 위 / B 끝까지 읽고 뒤로 → A의 읽던 중간 / 다시 앞으로 → B의 읽던 끝.
  - **댓글 바로가기(`#comments`) 새 방문:** 홈 피드의 💬 등으로 `/blog/p/:id#comments`를 새로 열면 댓글 영역으로 내려간다(넓은 화면. 휴대폰은 💬 창으로 연다, 8-3).
  - **댓글 주소로 뒤로·앞으로 복귀:** 그 방문 기록에 저장된 위치를 먼저 복원한다. 저장된 위치가 없으면 댓글 영역으로 내려간다.
  - **저장된 위치가 없는 일반 방문:** 맨 위에서 시작한다(새로고침 뒤 뒤로가기 등).
  - **위치 기록:** 스크롤할 때마다 지금 방문 기록의 위치를 갱신한다.
  - **이미지 로딩 후 위치:** 복원한 뒤 사진·목록이 늦게 그려져 페이지 높이가 바뀌어도 복원 위치가 어긋나지 않는다. 사용자가 직접 스크롤하면 그때부터는 사용자 위치를 따른다.
  - **저장 범위:** 현재 탭의 메모리만 쓴다. 서버 API·DB·`localStorage`·`sessionStorage`를 쓰지 않는다. **서버 연결이 필요 없다.**
  - **제외 범위:** 새로고침·탭 종료 후 위치 유지, 다른 기기에서 이어 보기, 검색어·필터·목록 페이지 번호 등 스크롤이 아닌 화면 상태 복원.
- **구현 상태(2026-11-26):** 위 요구 동작을 모두 구현했다. 남은 것: 없음(제외 범위는 하지 않음).
  - `front/src/hooks/use-scroll-memory.ts`의 `useScrollMemory`를 `front/src/app.tsx`의 `App`에서 한 번 부른다.
  - 방문 기록은 react-router의 `location.key`로 구분하고, 위치는 모듈 안 `Map`(현재 탭 메모리)에 둔다. 새 방문(PUSH·REPLACE)은 맨 위, 뒤로·앞으로(POP)는 저장된 위치로 옮긴다. 브라우저 자체 복원은 React가 화면을 그리기 전에 적용돼 어긋나므로 끈다(`history.scrollRestoration = "manual"`).
  - 복원한 방문을 떠나거나 사용자가 휠·터치·키·마우스를 조작하기 전까지 페이지 높이 변화를 관찰한다(`ResizeObserver`). 사진이 3초보다 늦게 떠도 저장된 위치로 복원한다. 사용자 조작 뒤에는 관찰을 중단하여 읽던 위치를 강제로 되돌리지 않는다.
  - 댓글 바로가기는 `front/src/screens/blog-post/index.tsx`가 처리하고, 뒤로·앞으로로 위치를 복원한 방문이면 댓글로 내려가지 않는다(`restoredVisit`).
  - 테스트: `front/test/scroll-memory.test.tsx`(새 방문·뒤로·앞으로·같은 글 재방문·`#comments`·늦게 자라는 페이지).
- **서버:** 할 일 없음.

---

### 8-18. 레지스트로 소식 (/blog/issue, #433, 2026-12-12 팀장)

블로그 개선·새 서비스·업데이트 소식을 운영자가 올리는 게시판. Bambi-app 공지사항 게시판의 규칙(운영자만 작성, 글마다 댓글 막기, 작성자 표시 "운영자")을 옮겼다.

- **여는 곳:** 넓은 화면 위 메뉴 "레지스트로 소식"(이달의 블로그 옆), 사이드바 메뉴, 휴대폰 "registro ⌄" 메뉴
- **목록 `/blog/issue`:** 고정 글(📌 "고정", #434)이 먼저, 그다음 새 글부터 10개씩. 줄마다 제목 · "운영자" · 날짜 · 💬 댓글 수(댓글을 막은 글은 "댓글 막음"). 아래 페이지 번호. 글이 없으면 "아직 올라온 소식이 없어요."
- **글 `/blog/issue/:id`:** 제목 · "운영자" · 쓴 날(고쳤으면 "수정됨") · 본문(줄바꿈 그대로) · [목록으로]
- **댓글(허용된 글만):**

| 버튼·칸 | 동작 |
| --- | --- |
| 댓글 입력칸 | 1~1000자. 로그인한 회원만 |
| [등록] | `POST /api/issues/:id/comments { body }` → 목록 끝에 붙고 칸이 비워짐. 댓글을 막은 글이면 403 "이 글은 댓글을 받지 않아요." |
| [삭제](내 댓글, 운영자는 모든 댓글) | 확인 "댓글을 지울까요?" → `DELETE /api/issues/:id/comments/:commentId` → 줄이 빠짐 |

- 댓글을 막은 글: 댓글 칸 대신 "이 글은 댓글을 받지 않아요."(이미 달린 댓글은 보인다)
- 글이 없거나 지워졌으면 "글을 찾을 수 없어요." + [목록으로]
- **API:** `GET /api/issues?page=` → `{ items: [{ id, title, commentsAllowed, commentCount, createdAt, updatedAt }], total, page, pageSize }`, `GET /api/issues/:id` → `{ id, title, body, commentsAllowed, createdAt, updatedAt, comments: [{ id, authorId, authorName, body, createdAt, mine }] }`. 로그인 없이 읽힌다.
- 로컬 로그인 모드(서버 없음): 더미 소식 2개, 댓글은 이 탭에서만 기억

### 8-19. 문의하기 (/blog/support, #435, 2026-12-12 팀장)

회원이 운영자에게 1:1로 묻는 곳. 운영자는 고객센터(10-9)에서 같은 대화를 보고 답한다.

- **여는 곳:** 블로그 홈 맨 아래 푸터의 [문의하기](넓은 화면·휴대폰 둘 다). 로그인하지 않았으면 로그인 화면으로.
- **블로그 홈 푸터(#435):** 이용약관 · 개인정보 처리방침 · [문의하기] / 사이트 정보(10장 사이트 정보)의 소개 한 줄 / © 운영 주체 · 문의 이메일. 로그인 화면·로그인 없이 보는 글 화면의 푸터와 같은 것에 [문의하기]만 더했다.

| 화면 · 버튼 | 동작 |
| --- | --- |
| 목록 `/blog/support` | 내 문의, 최근 대화부터: 제목 · 상태(답변 대기 / 답변 옴 / 닫힘) · 마지막 대화 시각. 읽지 않은 운영자 답이 있으면 "새 답변". 없으면 "아직 남긴 문의가 없어요." |
| [새 문의] | 제목(1~100자) · 내용(1~2000자) 칸이 열림 |
| [보내기] | `POST /api/support/threads { subject, body }` → 그 문의 대화로 |
| 대화 `/blog/support/:id` | 제목 · 상태, 말풍선(내 말 오른쪽, 운영자 왼쪽 "운영자"), 시각. 열면 운영자 답을 읽은 것으로 표시 |
| 답장 칸 + [보내기] | `POST /api/support/threads/:id/messages { body }` 1~2000자 → 끝에 붙음, 상태는 답변 대기 |
| 닫힌 문의 | 답장 칸 대신 "닫힌 문의예요. 새 문의를 남겨 주세요." + [새 문의]. 서버도 409 |
| 새 답 확인 | 대화를 열어 둔 동안 10초마다 `GET /api/support/threads/:id` |

- 남의 문의는 404 "문의를 찾을 수 없어요."
- 로컬 로그인 모드(서버 없음): 더미 문의 1개, 이 탭에서만 기억

### 8-20. 문장 의견과 토론 (문단 하이라이트, #610, 2026-12-20 팀장)

글의 한 문장에 의견을 달고 답글로 이야기한다. 글 보기와 로그인 없이 보는 글 화면에 있다(편집기·미리보기·수정 이력에는 없다).

| 화면 · 버튼 | 동작 |
| --- | --- |
| 문장을 끌어 고름 | 고른 곳 아래에 [의견 달기]. 여러 문단을 고르면 첫 문단까지만 고른 것으로 본다. 쓸 수 없는 사람에게는 나오지 않는다 |
| [의견 달기] | 문장 끝 아래에 의견 상자가 글 위에 떠서 열리고(아래 글은 밀리지 않는다) 입력칸에 초점. 500자가 넘는 문장은 "문장은 500자까지 고를 수 있어요." |
| 형광펜 색 문장 끝 ▼ n | 그 문장의 의견 상자 열기·닫기. n은 의견과 답글 수 |
| 상자 [남기기] | `POST /api/posts/:postId/opinions { text, anchor: { quote, before, after } }` → 목록 끝에 붙음. 실패하면 서버 문구를 보이고 쓰던 글은 그대로 |
| [답글] | `POST /api/posts/:postId/opinions { text, parentId }`. 한 단계만(답글의 답글은 첫 의견 아래) |
| [삭제] | 확인 후 `DELETE /api/opinions/:id`. 쓴 사람·글 주인·운영자에게만 보인다. 답글이 있으면 "삭제된 의견이에요."로 자리를 남긴다 |
| [신고] | 로그인한 사람에게 남의 의견·답글에만 보인다(답글이 남은 "삭제된 의견이에요."에는 없다). 댓글과 같은 신고 창(8-2, 사유 7개) → `POST /api/reports { targetType: "opinion", targetId, reason, detail? }`. 신고 창에서 Esc를 누르거나 바깥을 눌러도 의견 상자는 열려 있다 |
| ✕ · Esc · 바깥 누르기 | 닫기. 쓰던 글이 있으면 바깥을 눌러도 닫히지 않는다 |
| "고쳐진 문장의 의견 n" | 글을 고쳐 찾을 수 없게 된 문장의 의견을 글 아래에 원래 문장과 함께 둔다 |

- **문장 위치:** 글자 번호를 저장하지 않고 고른 문장과 앞뒤 40자를 저장한다. 글을 고쳐도 문장이 남아 있으면 앞뒤가 가장 비슷한 곳에 다시 붙는다. 8자보다 짧은 말은 앞뒤가 모두 다르면 사라진 것으로 본다.
- **서버(`post_opinions`, 마이그레이션 0046):** `GET /api/posts/:postId/opinions?cursor=` → `{ threads, canWrite }`, 오래된 순 50개씩. 글을 볼 수 있으면 누구나(비로그인 포함) 읽고, 볼 수 없으면 404. 쓰기는 댓글과 같다: 로그인, 발행 옵션 댓글 허용(아니면 403), 댓글 쓰기 권한(8-15), 활동정지, 금칙어, 스팸 필터. 의견 1~1000자, 문장 1~500자(글에 없는 문장은 400).
- **알림:** 글 주인과 답글을 받은 사람에게 댓글 알림(8-9)으로 간다.
- 의견은 댓글 수에 넣지 않는다.
- **신고 (#622, 마이그레이션 0047):** 글을 볼 수 있는 회원이 남의 의견을 신고한다. 못 보는 글·지운 의견은 404, 내 의견은 400, 처리 전 같은 신고는 첫 신고를 돌려준다. 운영자 신고 목록의 "댓글" 탭에 "문장 의견" 배지로 나오고, 상세에 고른 문장과 의견이 보인다. [의견 지우기]는 의견을 지우고(답글은 남는다) 신고를 조치함으로 바꾼다.
- **블로그 관리 (#622):** 댓글 관리·댓글 휴지통·차단된 글목록에 내 글의 문장 의견이 댓글과 최신순으로 함께 나온다. 글자 아래에 고른 문장이 붙고 보기에 "문장 의견"이 있다. 휴지통으로·복구·영구 삭제는 댓글과 같은 API(`/api/manage/comments…`)이고, 댓글과 의견을 섞어 골라도 전부 바뀌거나 전부 그대로다. 영구 삭제는 딸린 답글까지 지우며 신고 처리 중이면 409.

## 9. 로그인 · 로그아웃 · ☰ 메뉴 (React 앞단, 2026-11-21)

- **지금:** 로그인·회원가입 화면(`/login`), 가입 직후 온보딩(`/onboarding`), 이용약관(`/terms`)·개인정보 처리방침(`/privacy`)이 있다. 다른 화면은 아직 로그인 없이 더미 사용자 "나"(`front/src/dummy/blog.ts`의 `ME`)로 열린다. `/`는 `/blog`로 보낸다.
- **로그인 화면 `/login` (2026-11-25 하루길 로그인 카드 참고, 2026-12-07 회원가입·아이디 로그인 추가):** 흐리게 처리한 블로그 화면 위에 가운데 카드 하나. 같은 카드가 `?mode=signup`이면 회원가입으로 바뀐다(새로고침·공유해도 같은 모드). 라이트·다크 테마를 따르고 휴대폰 폭에서는 카드가 화면 폭에 맞춰진다. 아래에 이용약관·개인정보 처리방침 링크. 코드: `front/src/screens/login/`, 규칙·문구: `front/src/utils/login.ts`.

  | 부분 | 지금 동작 | 서버와 연결하면 |
  | --- | --- | --- |
  | 로그인: 아이디(이메일) · 비밀번호 | 한 칸에 아이디나 이메일을 넣는다. 비어 있으면 "아이디(이메일)와 비밀번호를 입력해 주세요.", 비밀번호가 72바이트를 넘으면 안내. 눈 버튼으로 비밀번호를 보이고 숨긴다 | `POST /api/auth/login`(#86) → 성공하면 세션 쿠키, 이어서 `GET /api/me`로 테마·역할을 받아 화면을 시작한 뒤(로그인 응답에는 `theme`이 없다, #115) `next`로 이동. 401은 "아이디 또는 비밀번호가 맞지 않아요.", 400·429는 서버의 한국어 문구, 그 밖은 기본 문구. 지금 #86은 이메일만 받으므로 아이디로 로그인하려면 서버가 아이디도 받아야 한다 |
  | 회원가입: 닉네임 · 아이디 · 이메일 · 비밀번호 · 비밀번호 확인 · 약관 동의 | 순서대로 검사: 모두 입력 → 닉네임 2~10자(블로그 설정 "별명"과 같은 10자, #109; 서버 #112처럼 실제 글자 수로 세어 이모지도 1자, #113; 칸에 10자까지만 입력됨, 한글 조합 중에는 조합이 끝난 뒤 자름) → 아이디 3~30자 영문·숫자·`_`·`.`·`-`(소문자로 저장) → 이메일 형식 → 비밀번호 8자 이상·72바이트 이하 → 두 비밀번호 같음 → 약관 동의. 걸리면 카드 안에 문구 하나 | `POST /api/auth/signup`(#86) → 세션 쿠키, 그다음 `/onboarding?next=`. 409는 "이미 가입된 이메일이에요. 로그인해 주세요.". 지금 #86은 이메일·비밀번호만 받아 닉네임·아이디는 보내지 않는다 → 서버가 받게 되면 함께 보낸다(아이디 중복도 409) |
  | [회원가입] · [로그인] 글자 버튼 | `?mode=signup`을 붙이거나 뺀다(뒤로 가기 한 단계 늘지 않음). `?next=`는 남기고 `?error=`는 지운다. 칸은 비운 채 시작 | 그대로 |
  | 로컬 모드(개발용) | `pnpm dev`에서는 서버 없이 회원가입·로그인이 바로 성공한다. 계정(닉네임·아이디·이메일)과 로그인 상태를 이 브라우저의 `localStorage`(`blog.localAccounts`, `blog.localSession`)에 두고, **비밀번호는 저장하지 않는다**. `VITE_AUTH_MODE=api`로 켜면 dev에서도 서버로 보낸다. 배포 빌드에서는 항상 서버로 보낸다. 코드: `front/src/utils/local-auth.ts` | 서버 연결 뒤 지운다 |
  | [Google로 로그인] | `/api/auth/google/start?next=<돌아갈 주소>`로 이동(새로 불러오기). 서버에 `GOOGLE_CLIENT_ID`·`GOOGLE_CLIENT_SECRET`이 없으면 `/login?error=failed`로 돌아온다(`backend/README.md` "Google 로그인") | 서버가 Google 로그인 화면으로 보내고, 콜백(`/api/auth/google/callback`)에서 사용자를 찾거나 만든 뒤(처음이면 회원가입) 세션 쿠키를 심고 `next`로 돌려보낸다 |
  | 돌아갈 주소 `?next=` | 같은 사이트 안 주소(`/`로 시작, `//`·`/\` 아님)만 쓰고, 아니면 `/blog` | 서버도 같은 규칙으로 다시 검사한다(다른 사이트로 보내지 않기) |
  | 오류 문구 `?error=` | `denied` → "Google 로그인을 취소했어요.", `exists` → "이 이메일로 가입한 계정이 있어요. 이메일과 비밀번호로 로그인해 주세요.", `failed` → "로그인하지 못했어요. 잠시 후 다시 시도해 주세요.", 그 밖의 값은 `failed` 문구(주소의 글자를 그대로 보이지 않음) | 콜백이 실패하면 `/login?error=denied`(사용자가 취소), `/login?error=exists`(그 이메일로 가입한 계정이 있음. 자동으로 연결하지 않는다), `/login?error=failed`(그 밖)로 보낸다 |

  - **권한:** 누구나 연다. 이미 로그인한 사용자가 열면(연결 후) `GET /api/me`가 성공하므로 `next`로 바로 보낸다.
  - **담당:** 로그인 시작·콜백·세션 API는 박세웅(`feat/backend-auth-google-login`), 화면은 프론트(팀장). 로그인 사용자 id는 `res.locals.userId`(0절).
  - **서버 표:** 사용자 표(`users`: Google 계정 id·이메일·이름·사진)와 세션(서명된 쿠키, 0절). 파일(R2)은 없다.
- **온보딩 `/onboarding` (2026-12-07, 검도 메이트 온보딩 방식 참고):** 회원가입 직후 한 번 열린다. 4장: ① 글쓰기(사진·지도) ② 카테고리 ③ 댓글·알림 ④ 작성자와 1:1 채팅. 장마다 폰 한 대가 이 블로그의 실제 휴대폰 화면을 코드로 그려 실제 순서대로 저절로 움직인다: 밝은 테마로 끝까지 → 화면 안 테마 버튼을 누름 → 빈 화면부터 어두운 테마로 다시 → 반복. 움직임 줄이기를 켠 기기에서는 밝은 테마의 마지막 모습으로 멈춘다. 코드: `front/src/screens/onboarding/`(단계 목록 `slides.ts`, 화면 `components/demos.tsx`).

  | 장 | 폰에서 보이는 순서 |
  | --- | --- |
  | ① 글쓰기(`/blog/write`) | 제목 한 글자씩 → 본문 한 글자씩 → [위치 추가] 누름 → 장소 검색 창에 "성산일출봉" 입력 → [확인] → 지도 카드 들어감 → 카메라(사진) 누름 → 사진 들어감 → 테마 버튼 |
  | ② 카테고리(`/blog/me`) | 내 블로그 [전체글 ▾] 누름 → 카테고리 화면(전체글·게시판·여행·일상·개발과 글 수) → [여행] 누름 → 목록에 여행 글 2개만 남고 제목이 "여행 ▾" → 테마 버튼 |
  | ③ 댓글·알림(`/blog/p/s1`, `/blog/notice`) | 글을 아래로 내림 → 말풍선(댓글 수) 누름 → 아래에서 댓글창이 올라옴 → 댓글창을 내림 → 아래 탭의 종 누름 → 알림 목록 → 테마 버튼 |
  | ④ 채팅(화면 아직 없음) | 제주 글을 보던 사람이 작성자에게 질문 → 답 → "와 완전부럽다!!" → 작성자가 사진을 보냄(메시지마다 입력 중 점 3개 먼저) → 테마 버튼 |

  - [이전]·[다음], ←·→ 키, 옆으로 밀기로 장을 넘긴다. 마지막 장은 [시작하기], [건너뛰기]는 언제든 → 둘 다 `?next=`(같은 사이트만, 아니면 `/blog`)로 간다. 위쪽 달·해 버튼은 온보딩 페이지 자체의 테마를 바꾼다.
  - 사진: `front/public/onboarding/`(제주 사진 2장, CC0, 출처 `CREDITS.md`). 서버 작업 없음. 연결 후에는 처음 가입한 사용자에게만 한 번 보이게 한다(가입 응답 뒤 이동).
- **이용약관 `/terms` · 개인정보 처리방침 `/privacy` (2026-12-07):** 읽기 전용 화면. 회원가입 동의 문장과 로그인 화면 아래 링크에서 연다. 저장하는 것(#86 사용자 표, 세션 쿠키, 글·사진·댓글), 저장 위치(Cloudflare Workers·D1·R2), 휴지통 30일을 적었다. 코드: `front/src/screens/legal/`. 운영 연락처는 서비스 공개 전에 채운다. 서버 작업 없음.
- **로그아웃(오른쪽 위 문 모양 버튼):** 누르면 "로그아웃은 백엔드 로그인 연결 후 동작해요." 안내만 뜬다. 연결 후: `DELETE /api/session`(#115, 항상 200 + 쿠키 지우기) → `/login`.
- **할 일(백엔드):** 이메일·비밀번호 회원가입·로그인(#86)에 닉네임·아이디 받기(위 표), Google OAuth 로그인(위 표) → 세션 쿠키. `GET /api/me`(로그인 사용자·테마), `PATCH /api/me { theme }`, `DELETE /api/session`(로그아웃 → `/login`으로)은 #115(박세웅)에서 만든다. 프론트 연결 때 로그인·가입한 뒤와 새로고침 때 `GET /api/me`로 테마·역할을 받는다. 로그인 전이면 401을 돌려주고, 앞단은 `/login?next=<지금 주소>`로 보낸다(프론트 연결 단계).
- **☰ 메뉴:** 다이어리 묶음 = 홈 화면(`/blog`) · 내 블로그(`/blog/me`, 사용자 2026-11-21: 옛 "마이페이지") · 검색(`/blog/explore`) · 기록 분석(`/blog/me/stats`) · 북마크(`/blog/bookmarks`) · 휴지통(`/blog/manage/posts/trash`) · 설정(`/blog/me/settings`), 일기 관리 묶음 = 새 글 쓰기(`/blog/write`). 옛 다이어리 화면으로 가던 캘린더는 뺐다. 서버 작업 없음.

## 10. 운영자 화면

### 10-1. 예약 발행 (/moderator/scheduled, 2026-12-11 사용자)

회원들이 예약 발행을 걸어 둔 글(임시저장 + 예약 시각, 휴지통 아님)을 모두 본다. 예약 시각이 가까운 것부터 20개씩. 서버 `GET /api/admin/posts/scheduled`, 로컬 로그인 모드는 더미 예약 글 9개(`utils/admin-scheduled.ts`).

| 버튼·칸 | 동작 |
| --- | --- |
| 줄 앞 체크 | 그 글을 고른다. 머리줄 체크는 이 쪽 글을 모두 고르거나 푼다. |
| 글 제목 | 예약 글 상세(`/moderator/scheduled/:id`)로 간다. |
| 작성자 | 그 회원의 사용자 상세로 간다(넓은 화면). |
| 예약 발행 취소 (n) | 고른 글이 있을 때만 눌린다. 취소 창을 연다. |
| 취소 창 · 자주 쓰는 사유 | 운영정책 위반·광고·홍보성 글·저작권 침해 우려·개인정보 노출·욕설·혐오 표현을 사유 칸에 넣는다(여러 개는 " / "로 이어 붙임). |
| 취소 창 · 사유 칸 | 반드시 적는다. 앞뒤 공백 빼고 5~500자. 5자 전에는 [n개 예약 취소]가 눌리지 않는다. |
| 취소 창 · n개 예약 취소 | `POST /api/admin/posts/scheduled/cancel {ids, reason}`. 글의 예약 시각을 비우고(글은 작성자 임시저장에 남음) 취소 기록(0038)을 남기며, 작성자에게 글 제목·예약 시각·사유가 적힌 운영자 쪽지를 보낸다. 끝나면 "글 n개의 예약 발행을 취소했어요…"가 뜨고 목록을 다시 읽는다. 그 사이 발행된 글은 빠진다. |
| 이전 · 다음 | 20개가 넘을 때 쪽을 넘긴다. |

상세 화면은 작성자·예약 시각·공개 범위·카테고리·마지막 수정과 발행되면 보일 본문을 보여 준다. [이 글 예약 발행 취소]는 같은 취소 창을 열고, 취소하면 목록으로 돌아간다.

### 10-2. 이달의 블로그 (/moderator/monthly-blogs, #430, 2026-12-12 팀장)

운영자가 달마다 블로그 첫 화면·이달의 블로그(8-11)에 보일 블로그를 **모든 계정 중에서 직접 고른다**(최대 8개, 순서대로). 고른 블로그가 없는 달은 지금처럼 그 달 공개 글이 많은 순으로 자동이다. 표는 `monthly_blog_picks`(0039). 가져온 코드의 "업소 관리" 화면을 이 화면으로 바꿨다.

| 버튼·칸 | 동작 |
| --- | --- |
| 달 | `<input type="month">`, 처음은 이번 달(한국 시각). 바꾸면 그 달 선정을 다시 읽는다(`GET /api/admin/monthly-blogs?month=YYYY-MM` → `{ month, picks: [{ userId, nickname, loginId, blogTitle, postCount }], max: 8 }`). |
| 안내 줄 | 고른 블로그가 없으면 "고른 블로그가 없어 이 달은 공개 글이 많은 순으로 자동으로 보여요.", 있으면 "고른 n개가 이 순서대로 보여요." |
| 고른 블로그 줄 · ↑ ↓ | 순서를 바꾼다(아직 저장 전). |
| 고른 블로그 줄 · 빼기 | 목록에서 뺀다(아직 저장 전). |
| 계정 검색 칸 · 검색 | 아이디·닉네임·이메일 일부로 모든 계정을 찾는다(`GET /api/admin/users?q=`, 20개씩, 운영자 계정 포함). |
| 검색 결과 · 추가 | 고른 목록 끝에 넣는다. 이미 있으면 "추가됨"(눌리지 않음), 8개가 차면 눌리지 않는다. |
| 저장 | 바뀐 것이 있을 때만 눌린다. `PUT /api/admin/monthly-blogs { month, userIds }`(`Idempotency-Key`) → 그 달 선정을 통째로 바꾼다. 빈 목록이면 선정을 지우고 자동으로 돌아간다. 없는 계정이 섞이면 404 "없는 계정이 있어요.", 9개 이상·같은 계정 두 번은 400. 끝나면 "저장했어요. 블로그 첫 화면에는 1분 안에 보여요." |
| 되돌리기 | 저장 전 바꾼 것을 버리고 서버 값으로 돌아간다. |

- 블로그 첫 화면 목록은 1분 동안 메모리에 두므로(캐싱, (3)-필수1) 저장한 서버 인스턴스는 바로, 다른 인스턴스는 1분 안에 바뀐다.
- 로컬 로그인 모드(vite dev)는 더미 사용자로 같은 화면을 쓰고, 저장은 이 탭이 열려 있는 동안만 기억한다.

### 10-3. (뺌) 팀블로그 초대 (#430, 2026-12-12 팀장)

가져온 코드의 "팀 합류 승인"(구인자가 초대하면 운영자가 승인) 메뉴·화면을 지웠다. 팀 초대는 회원끼리 한다: 블로그 관리 → 팀블로그(8-13)에서 아이디로 초대, 초대한 사람·멤버 목록 확인(상태 "초대 중"·"활동 중"), 내보내기·초대 취소, 받은 사람은 같은 화면의 "받은 초대 · 참여 중인 팀"에서 수락·거절·나가기(0034).

### 10-4. (뺌) 활동 등급: 활동 현황·등급 관리·활동 점수 설정 (#431, 2026-12-12 팀장)

가져온 코드의 출석 관리·회원 등급·포인트 설정 화면이라 메뉴 묶음과 화면(`/moderator/activity`·`/moderator/grades`·`/moderator/points/**`)을 지웠다. 블로그에는 출석·포인트·등급 기능이 없다. 옛 주소 `/moderator/attendance`·`/moderator/member-grades`도 더는 넘기지 않는다(운영 홈으로 간다).

### 10-5. (뺌) 홈 노출: 홈 노출 자리·노출 상태·배지·스킨 (#432, 2026-12-12 팀장)

가져온 코드의 광고 상품 관리·결제 관리·포인트몰 관리 화면이라 메뉴 묶음과 화면(`/moderator/home-slots/**`·`/moderator/home-status`·`/moderator/rewards`)을 지웠다. 블로그에는 광고·결제·포인트 기능이 없다. 홈에 보일 블로그는 이달의 블로그 선정(10-2)이 정한다. 옛 주소 `/moderator/ad-products`·`/moderator/payments`·`/moderator/point-shop`도 더는 넘기지 않는다(운영 홈으로 간다).

### 10-6. 블로그 홈 관리 (/moderator/home, #433, 2026-12-12 팀장)

가져온 코드의 "주제 관리"(수다방 게시판 관리)를 바꿨다. 메뉴 이름 "블로그 홈 관리".

| 버튼·칸 | 동작 |
| --- | --- |
| 영역 줄(핫토픽 띠 · 인기글 · 이웃새글 · FOCUS) | 지금 순서대로. 줄마다 [↑] [↓] [보이기] 스위치 |
| [↑] [↓] | 화면 안에서 순서만 바꿈(저장 전) |
| [보이기] 스위치 | 끄면 블로그 홈에서 그 영역이 안 보임. 넷 다 끌 수는 없음("한 영역은 보여야 해요.") |
| 주제 묶음(문화·예술 · 생활 · 취미·여가 · 지식·동향) | 묶음마다 주제 줄: 이름 칸 · [숨김] 스위치 · [✕]. 아래 새 주제 칸 + [추가] (#434) |
| 이름 칸 | 고치면 저장할 때 이름이 바뀜. 그 주제로 쓴 글과 글쓰기 기본값의 주제도 같이 바뀜. 1~30자, 같은 이름 둘은 안 됨 |
| [숨김] 스위치 | 켜면 숨김(아래 설명) |
| [✕] | 화면에서 빠짐. 저장할 때 그 주제로 쓴 글이 있으면 400 "글이 있는 주제는 지울 수 없어요: 이름. 숨겨 주세요." |
| [추가] | 그 묶음 끝에 새 주제(저장 전). 60개까지 |
| [저장] | `PUT /api/admin/home-layout { sections: [{ key, visible }], topics: [{ name, group, hidden, was }] }` → "저장했어요. 블로그 홈에는 1분 안에 보여요." `was`는 바꾸기 전 이름(새 주제는 null) |
| [되돌리기] | 마지막으로 저장한 상태로 |

- 주제 목록은 서버(`blog_topics`, 0041)에 있고 `GET /api/home/layout`의 `topics`로 화면에 온다(#434). 주제별 보기 칩과 글쓰기 주제 고르기가 이 목록을 묶음(열) 그대로 쓴다.
- 숨긴 주제: 주제별 보기 칩과 글쓰기 주제 고르기에서 빠지고, 핫토픽에 나오지 않으며, 그 주제로 검색(`GET /api/search?topic=`)하면 빈 목록. 이미 그 주제로 쓴 글은 그대로 남는다(글 화면·블로그 목록에 보임).
- 로컬 로그인 모드: 저장은 이 탭에서만 기억

### 10-7. 레지스트로 소식 관리 (/moderator/issues, #433, 2026-12-12 팀장)

| 버튼·칸 | 동작 |
| --- | --- |
| 목록 | 새 글부터 20개씩: 제목 · 날짜 · 댓글 수 · 댓글 허용 · [수정] [삭제] |
| [새 글] | 아래 칸이 비워짐 |
| 제목 · 본문 | 제목 1~100자, 본문 1~20000자(줄바꿈 그대로 보임) |
| [댓글 허용] 체크 | 기본 켬. 끄면 회원이 댓글을 달 수 없음(이미 달린 댓글은 남음) |
| [위에 고정] 스위치 | 기본 끔. 켜면 목록 맨 위(고정 글끼리는 새 글부터), 블로그 홈 맨 위 한 줄 소식도 이 글(#434). 목록 줄에 📌 |
| [올리기] / [고친 내용 저장] | `POST /api/admin/issues` / `PATCH /api/admin/issues/:id { title, body, commentsAllowed, pinned }` → "올렸어요." / "저장했어요." |
| [삭제] | 확인 "이 글을 지울까요? 댓글도 함께 안 보여요." → `DELETE /api/admin/issues/:id` → "지웠어요." |
| [회원 화면에서 보기] | `/blog/issue/:id` |

### 10-8. 홈 글 고르기 (/moderator/home-picks, #434, 2026-12-12 팀장)

블로그 홈의 오늘의 블로그 · 핫토픽 묶음 · FOCUS 묶음에 넣을 공개 글을 운영자가 고른다. 메뉴 콘텐츠 → "홈 글 고르기".

| 버튼·칸 | 동작 |
| --- | --- |
| 글 찾기 칸 + [찾기] | `GET /api/search?q=` 공개 글(검색 허용 글)을 찾아 줄로 보임: 제목 · 쓴 사람 |
| 넣을 곳 고르기 | 오늘의 블로그 / 각 묶음 제목 |
| 찾은 줄 [넣기] | 고른 곳 끝에 붙음. 이미 있으면 "이미 넣은 글이에요.", 가득 차면 "n개까지 넣을 수 있어요." |
| 오늘의 블로그 | 5개까지. 줄마다 [↑] [↓] [✕] |
| [핫토픽 묶음 추가] / [FOCUS 묶음 추가] | 빈 묶음이 생김(각 5개까지). 묶음마다 제목 칸(1~40자), FOCUS는 한 줄 설명 칸(100자까지), 글 줄 [↑] [↓] [✕], [묶음 지우기] |
| 묶음 글 수 | 핫토픽 1~3개, FOCUS 1~5개 |
| [저장] | `PUT /api/admin/home-picks { featured: [postId], collections: [{ kind: "hot"\|"focus", title, lead, postIds }] }` → "저장했어요. 블로그 홈에는 1분 안에 보여요." 공개 글이 아니면 400 "공개 글만 고를 수 있어요.", 글이 없는 묶음은 400 |
| [되돌리기] | 마지막으로 저장한 상태로 |

- 고른 글이 나중에 비공개·삭제되면 블로그 홈에서 빠지고, 이 화면에는 "공개 아님"으로 보인다.
- 로컬 로그인 모드: 더미 글에서 찾고, 저장은 이 탭에서만 기억

### 10-9. 고객센터 (/moderator/support, #435, 2026-12-12 팀장)

가져온 코드의 "고객센터"(1:1 문의 답변 · FAQ 탭)와 "문의 채팅"(실시간 채팅 콘솔) 두 화면을 하나로 묶었다. 메뉴 "문의 채팅"은 뺐고 옛 주소 `/moderator/support-chats`는 여기로 온다. FAQ는 블로그에 없어서 뺐다.

| 버튼·칸 | 동작 |
| --- | --- |
| 상태 탭 | 답변 대기(기본) · 답변함 · 닫힘 · 전체. 각 탭에 개수 |
| 왼쪽 문의 목록 | 최근 대화부터 20개씩: 제목 · 회원 이름 · 마지막 대화 시각, 운영자가 아직 안 읽은 회원 말이 있으면 "새 문의" |
| 줄 누르기 | 오른쪽에 대화(회원 왼쪽, 운영자 오른쪽) · 회원 이름 · 시작 시각. 연 순간 읽은 것으로 표시 |
| 답변 칸 + [답변 보내기] | `POST /api/admin/support/threads/:id/messages { body }` 1~2000자 → 상태 답변함 |
| [문의 닫기] / [다시 열기] | `PATCH /api/admin/support/threads/:id { status: "closed" \| "open" }` |
| 새 문의 확인 | 화면을 열어 둔 동안 10초마다 목록과 연 대화를 다시 읽음 |

### 10-10. 댓글 관리 (/moderator/comments, #436, 2026-12-12 팀장)

사이트 전체의 댓글과 방명록 글을 운영자가 한곳에서 본다. 가져온 코드의 "리뷰 관리"(구인 리뷰)를 지우고 새로 만들었다. 블로그 주인이 자기 블로그에서 하는 댓글 관리(8장)와 따로다.

| 버튼·칸 | 동작 |
| --- | --- |
| [댓글] / [방명록] 탭 | 무엇을 볼지. 기본은 댓글 |
| [보이는 글] / [지운 글] | 지우지 않은 것 / 누가 지운 것(작성자·블로그 주인·운영자) |
| 찾기 칸 + [찾기] | 내용이나 작성자 별명·아이디에 그 글자가 든 것 |
| 줄 | 작성자 · 시각 · 내용 · 어디(댓글: 글 제목 링크, 방명록: 블로그 주인), 지운 글이면 누가 지웠는지 |
| [지우기] | `POST /api/admin/comments/:kind/:id/delete` → 지운 글로 옮김(운영자가 지움). 블로그 주인의 휴지통에도 보인다 |
| [되살리기] | `POST /api/admin/comments/:kind/:id/restore` → 다시 보임 |
| 쪽 번호 | 20개씩 |

### 10-11. 금칙어 (/moderator/banned-words, #436, 2026-12-12 팀장)

사이트 전체에서 쓸 수 없는 말. 가져온 코드의 금칙어 화면을 지우고 새로 만들었다. 블로그 주인이 자기 블로그에 거는 스팸 필터(8장 차단 설정)와 따로다.

| 버튼·칸 | 동작 |
| --- | --- |
| 금칙어 목록 | 단어마다 [✕]. 최대 200개, 한 단어 1~30자, 대소문자는 가리지 않음 |
| 단어 칸 + [추가] | 쉼표로 여러 개를 한 번에 넣을 수 있음. 이미 있는 단어는 건너뜀 |
| [저장] | `PUT /api/admin/banned-words { words }` 목록 통째로 |
| 걸리는 곳 | 댓글 쓰기·고치기, 방명록 쓰기, 글 발행·발행한 글 고치기(제목·본문), 문의하기. 들어 있으면 400 "쓸 수 없는 말이 들어 있어요: X" |

### 10-12. 운영자 매뉴얼 (/moderator/manual, #436, 2026-12-12 팀장)

운영자 메뉴마다 무엇을 하는 곳인지와 자주 하는 일을 적은 설명 화면. 가져온 코드의 매뉴얼(구인 서비스 설명)을 지우고 새로 썼다. 왼쪽 목차를 누르면 그 절로 간다.

### 10-13. (뺌) 외부 블로그 가져오기 · 공지 팝업 · 게시물 조치 (#436, 2026-12-12 팀장)

- 외부 블로그 가져오기(가져온 코드의 크롤러)와 공지 팝업은 메뉴·화면을 뺐다. 공지는 레지스트로 소식(10-7)으로 한다.
- 게시물 조치(가져온 코드의 커뮤니티 글·댓글·문의 통합 조치)는 글 관리·신고·댓글 관리와 겹쳐 뺐다.
- 옛 주소: `/moderator/content` → 글 관리, `/moderator/import`·`/moderator/popups` → 운영 홈.
- 이 화면들과 함께 쓰지 않게 된 가져온 코드(화면·부품·shims)는 모두 지웠다.

### 10-14. API 관리 (/moderator/api, #518, 2026-12-15 팀장)

- 메뉴: **사이트 관리** 아래 사이트 정보 · API 관리.
- 우리 API 전체를 기능별로 묶어 보인다. 맨 위는 과제 명세 (1)-필수1 게시글 CRUD REST API. 주소·기능 검색과 메서드 거르기.
- [Swagger에서 열기]: Swagger 공식 사이트가 `/openapi.json`을 읽어 보여 준다(로그인 없음). [문서 받기]: 그 파일을 받는다.
- 목록 원본은 `backend/src/openapi/catalog.ts`. API를 더하거나 지우면 고치고 `pnpm exec vitest run test/openapi.test.ts -u`로 `/openapi.json`을 다시 만든다(코드와 다르면 테스트가 실패한다).

### 10-15. 카테고리 (/moderator/categories, 2026-12-16 팀장)

모든 회원의 카테고리를 이름으로 모아 보고(같은 이름은 하나), 사유를 적어 지운다. 메뉴는 **콘텐츠** 아래 댓글 관리와 금칙어 사이. 표는 `0045_shared_categories.sql`.

| 버튼·칸 | 동작 |
| --- | --- |
| [전체] [새로 추가] [삭제 기록] | 새로 추가 = 7일 안에 생긴 것. 삭제 기록 = 이름·사유·지운 사람·글 수(최근 50개) |
| 이름 칸 | 이름으로 거르기 |
| [지우기] | 삭제 사유 창. 중복 · 도배 · 불건전 · 광고·홍보 · 의미 없는 이름 · 기타(직접 입력, 100자)를 골라야 [저장하고 지우기]가 켜진다 → `POST /api/admin/categories/delete { name, reason }` |

- 지우면 모든 블로그에서 그 이름이 없어진다. **글은 남고** 카테고리 없음(`category_id = NULL`)이 된다. 하위 카테고리는 위 단으로 올라온다. 되돌릴 수 없다.
- **작성자 안내:** 카테고리를 잃은 글을 작성자가 처음 열면 창이 한 번 뜬다: 운영자가 "양식"은 "중복"의 이유로 삭제했습니다. 작성하신 글은 카테고리가 지워져 카테고리 없음으로 분류됩니다. `GET /api/posts/:id`의 `categoryNotice`(작성자에게만), [확인] → `DELETE /api/posts/:id/category-notice`. 작성자가 먼저 다른 카테고리를 고르면 뜨지 않는다.

### 10-16. 값을 불러오지 못했을 때 (운영자 화면 공통, #607, 2026-12-20)

- 목록·상세를 받지 못하면(요청 수 제한 429, 연결 끊김 등) 빈 화면 대신 서버가 준 이유와 **[다시 시도]**를 보인다. 누르면 그 화면의 요청만 다시 보낸다(탭·검색어·쪽 번호는 그대로).
- 운영 홈: 실패해도 예시 숫자를 보이지 않는다(예시는 로컬 계정 모드에서만). 같은 기간의 지표를 이미 받았으면 그 값을 두고 위에 "새 지표를 불러오지 못해 … 값을 보여 줘요" 안내를 띄운다. 기간을 바꾸다 실패하면 다른 기간 숫자를 남기지 않고 실패 안내만 보인다.
- 금칙어·이달의 블로그는 저장된 목록을 받지 못한 동안 [저장]이 꺼진다(모르는 목록을 덮어쓰지 않게).

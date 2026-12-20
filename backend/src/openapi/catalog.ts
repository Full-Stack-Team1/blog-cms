// 우리 API 전체 목록과 설명 (운영자 [API 관리], Swagger 문서 /openapi.json의 원본).
// API를 더하거나 지우면 여기도 고친다: test/openapi.test.ts가 라우터 코드와 이 목록이 같은지 검사한다.
// 한 줄 = "메서드 주소 | 하는 일 | 누가 | 조회 조건(?)". 누가: 누구나 · 회원 · 운영자.

export const ACCESS = ["누구나", "회원", "운영자"] as const;
export type Access = (typeof ACCESS)[number];
export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiEntry {
  method: Method;
  /** Express path (":id"). */
  path: string;
  summary: string;
  access: Access;
  query: string[];
  group: string;
}

/** 과제 명세 (1)-필수1 "게시글 CRUD REST API 및 목록·상세(페이지네이션, 정렬 포함)". 화면과 Swagger 맨 위에 따로 묶는다. */
export const CRUD_GROUP = "필수 · 게시글 CRUD REST API";
/** CRUD 글자 순서대로(만들기 → 읽기 → 고치기 → 지우기). */
export const CRUD: Record<string, string> = {
  "POST /api/posts/drafts": "Create",
  "POST /api/posts/:id/publish": "Create",
  "GET /api/manage/posts": "Read",
  "GET /api/blogs/:userId/posts": "Read",
  "GET /api/posts/:id": "Read",
  "PATCH /api/posts/:id": "Update",
  "DELETE /api/posts": "Delete",
};

/** 그 밖의 필수 명세와 이어진 API. */
export const SPEC: Record<string, string> = {
  "GET /api/categories": "(1)-필수2", "PUT /api/categories": "(1)-필수2", "POST /api/categories": "(1)-필수2", "GET /api/tags": "(1)-필수2",
  "GET /api/blogs/:userId/categories": "(1)-필수2", "GET /api/blogs/:userId/tags": "(1)-필수2",
  "POST /api/auth/signup": "(2)-필수1", "POST /api/auth/login": "(2)-필수1", "GET /api/blog": "(2)-필수1",
  "PATCH /api/blog": "(2)-필수1", "PATCH /api/me": "(2)-필수1",
  "GET /api/posts/:postId/comments": "(2)-필수2", "POST /api/posts/:postId/comments": "(2)-필수2",
  "DELETE /api/comments/:id": "(2)-필수2", "POST /api/reports": "(2)-필수2",
  "GET /api/post-slug/:key": "(3)-필수2",
};

const TEXT = `
# ${CRUD_GROUP}
POST /api/posts/drafts | 글 만들기 1단계: 새 글을 임시저장한다 | 회원
POST /api/posts/:id/publish | 글 만들기 2단계: 임시저장한 글을 발행한다(카테고리·태그·공개 범위·예약) | 회원
GET /api/manage/posts | 내 글 목록 읽기: 페이지 번호·정렬·검색 | 회원 | page sort state category field q
GET /api/blogs/:userId/posts | 블로그 글 목록 읽기: 정렬·카테고리·태그·다음 쪽 | 누구나 | sort category tag cursor
GET /api/posts/:id | 글 상세 읽기 | 누구나 | for
PATCH /api/posts/:id | 발행한 글 고치기 | 회원
DELETE /api/posts | 글 지우기(휴지통으로, 여러 개 한 번에) | 회원

# 글쓰기 · 글
GET /api/posts/drafts | 임시저장 글 목록 | 회원 | sort cursor
GET /api/posts/drafts/count | 임시저장 글 개수 | 회원
GET /api/posts/drafts/:id | 임시저장 글 불러오기 | 회원
PUT /api/posts/drafts/:id | 임시저장 글 덮어쓰기(자동저장) | 회원
DELETE /api/posts/drafts/:id | 임시저장 글 지우기 | 회원
GET /api/posts/publish-defaults | 발행 창 기본값(지난 설정) | 회원
DELETE /api/posts/:id/schedule | 예약 발행 취소 | 회원
PATCH /api/posts/bulk | 여러 글의 공개 범위·카테고리 한 번에 바꾸기 | 회원
POST /api/posts/:id/unlock | 보호 글을 비밀번호로 열기 | 회원
GET /api/posts/:id/revisions | 글 수정 이력 목록 | 회원
GET /api/posts/:id/revisions/:rev | 글 수정 이력 한 판의 본문 | 회원
POST /api/posts/:id/revisions/:rev/restore | 글을 이전 판으로 되돌리기 | 회원
POST /api/link-preview | 링크 카드 미리보기(제목·설명·사진) | 회원
GET /api/post-slug/:key | 글 id와 글 주소(슬러그) 서로 찾기 | 누구나

# 글 관리 · 휴지통
GET /api/manage/notices | 공지 글 목록 | 회원 | page q
DELETE /api/manage/notices | 공지 글 지우기 | 회원
GET /api/manage/pages | 페이지 목록 | 회원 | page q
DELETE /api/manage/pages | 페이지 지우기 | 회원
GET /api/manage/templates | 서식 목록 | 회원 | page q
DELETE /api/manage/templates | 서식 지우기 | 회원
GET /api/manage/trash | 휴지통 글 목록 | 회원 | page q
GET /api/manage/trash/:id | 휴지통 글 하나 읽기 | 회원
POST /api/manage/trash/restore | 휴지통 글 되살리기 | 회원
DELETE /api/manage/trash | 휴지통 글 완전 삭제 | 회원

# 카테고리 · 태그
GET /api/categories | 내 카테고리 목록 | 회원
PUT /api/categories | 카테고리 저장(순서·이름·추가·삭제 전체) | 회원
GET /api/categories/shared | 함께 쓰는 카테고리 이름(모든 회원이 만든 것) | 회원
POST /api/categories | 카테고리 직접입력 저장(모두가 함께 쓴다) | 회원
DELETE /api/posts/:id/category-notice | 카테고리 삭제 안내 확인 | 회원
GET /api/blogs/:userId/categories | 블로그의 카테고리 목록 | 누구나
GET /api/tags | 내 블로그 태그 | 회원 | sort
GET /api/blogs/:userId/tags | 블로그의 태그 | 누구나 | sort

# 회원가입 · 로그인
POST /api/auth/signup | 이메일·비밀번호 회원가입 | 누구나
POST /api/auth/login | 로그인(JWT를 HttpOnly 쿠키로 발급) | 누구나
DELETE /api/session | 로그아웃 | 누구나
GET /api/auth/google/start | Google 로그인 시작(Google 화면으로 이동) | 누구나 | next
GET /api/auth/google/callback | Google 로그인이 끝나고 돌아오는 주소 | 누구나 | code state error
GET /api/me | 로그인한 나의 정보 | 회원
PATCH /api/me | 내 화면 테마 바꾸기 | 회원
DELETE /api/me | 회원 탈퇴 | 회원

# 블로그 프로필 · 설정
GET /api/blogs/:userId | 블로그 프로필(이름·별명·소개·사진) | 누구나
GET /api/blog | 내 블로그 프로필 | 회원
PATCH /api/blog | 내 프로필 수정(블로그명·별명·소개·사진) | 회원
GET /api/blog/settings | 내 블로그 설정 | 회원
PATCH /api/blog/settings | 내 블로그 설정 바꾸기 | 회원
PUT /api/blog/sidebar | 사이드바 구성 저장 | 회원
PUT /api/blog/menu | 메뉴 저장 | 회원
PUT /api/blog/links | 링크 목록 저장 | 회원
PUT /api/blog/plugins/:id | 플러그인 켜기·끄기 | 회원
PUT /api/blog/feed-hidden | 추천에서 숨길 글·블로그 저장 | 회원
POST /api/blog/reset | 블로그 초기화(내 글·댓글·설정 삭제) | 회원
GET /api/users/:id | 회원 이름 | 회원
GET /api/avatars | 여러 회원의 프로필 사진 한 번에 | 누구나 | ids

# 팀블로그
GET /api/blog/members | 내 팀블로그 구성원 목록 | 회원
POST /api/blog/members/invite | 구성원 초대 | 회원
PATCH /api/blog/members/:userId | 구성원 역할 바꾸기 | 회원
DELETE /api/blog/members/:userId | 구성원 내보내기 | 회원
GET /api/me/teams | 내가 받은 초대와 속한 팀 | 회원
POST /api/me/teams/:blogId/accept | 초대 받아들이기 | 회원
DELETE /api/me/teams/:blogId | 초대 거절·팀 나가기 | 회원

# 댓글 · 방명록
GET /api/posts/:postId/comments | 글의 댓글·답글 목록 | 누구나 | cursor
POST /api/posts/:postId/comments | 댓글·답글 쓰기 | 회원
PATCH /api/comments/:id | 댓글 고치기 | 회원
DELETE /api/comments/:id | 댓글 지우기 | 회원
POST /api/comments/:id/like | 댓글 공감 | 회원
DELETE /api/comments/:id/like | 댓글 공감 취소 | 회원
GET /api/posts/:postId/opinions | 글의 문장 의견 목록 | 누구나 | cursor
POST /api/posts/:postId/opinions | 문장 의견·답글 쓰기 | 회원
DELETE /api/opinions/:id | 문장 의견 지우기 | 회원
GET /api/me/comments | 내가 쓴 댓글 | 회원 | cursor
GET /api/manage/comments | 내 블로그 댓글·문장 의견 관리 목록 | 회원 | page view trash q
POST /api/manage/comments/trash | 댓글 여러 개 휴지통으로 | 회원
POST /api/manage/comments/restore | 댓글 되살리기 | 회원
DELETE /api/manage/comments | 휴지통 댓글 완전 삭제 | 회원
GET /api/blogs/:userId/guestbook | 방명록 보기 | 누구나 | cursor
POST /api/blogs/:userId/guestbook | 방명록 쓰기 | 회원
DELETE /api/blogs/:userId/guestbook/:id | 방명록 지우기 | 회원
GET /api/manage/guestbook | 내 방명록 관리 목록 | 회원 | trash q cursor
POST /api/manage/guestbook/trash | 방명록 여러 개 휴지통으로 | 회원
POST /api/manage/guestbook/restore | 방명록 되살리기 | 회원
DELETE /api/manage/guestbook | 휴지통 방명록 완전 삭제 | 회원
GET /api/blog/spam-filters | 댓글 차단 설정 | 회원
PUT /api/blog/spam-filters | 댓글 차단 설정 저장(낱말·주소) | 회원
GET /api/blog/blocked | 차단된 댓글 목록 | 회원 | page

# 공감 · 북마크 · 이웃
POST /api/posts/:id/like | 글 공감 | 회원
DELETE /api/posts/:id/like | 글 공감 취소 | 회원
GET /api/post-counts | 여러 글의 공감·댓글 수 한 번에 | 누구나 | ids
GET /api/bookmarks | 내 북마크 목록 | 회원 | cursor
PUT /api/bookmarks/:postId | 북마크 추가 | 회원
DELETE /api/bookmarks/:postId | 북마크 취소 | 회원
GET /api/neighbors | 이웃 목록(내가 추가한·나를 추가한) | 회원 | direction cursor
GET /api/neighbors/requests | 서로이웃 신청 목록 | 회원
POST /api/neighbors/:userId | 이웃 추가 | 회원
PATCH /api/neighbors/:userId | 이웃 그룹 옮기기 | 회원
DELETE /api/neighbors/:userId | 이웃 끊기 | 회원
GET /api/neighbor-groups | 이웃 그룹 목록 | 회원
POST /api/neighbor-groups | 이웃 그룹 만들기 | 회원
PATCH /api/neighbor-groups/:id | 이웃 그룹 이름 바꾸기 | 회원
DELETE /api/neighbor-groups/:id | 이웃 그룹 지우기 | 회원

# 블로그 홈 · 검색
GET /api/feed | 전체 공개 새 글 | 누구나
GET /api/home/layout | 블로그 홈 영역 순서·주제 | 누구나
GET /api/home/picks | 운영자가 고른 홈 글 | 누구나
GET /api/home/hot-topics | 핫토픽 | 누구나
GET /api/home/monthly-blogs | 이달의 블로그 | 누구나 | month
GET /api/search | 글 검색 | 회원 | q sort topic cursor

# 1:1 대화 (실시간 채팅)
GET /api/dm/socket | 실시간 채팅 연결(WebSocket) | 회원
GET /api/dm/rooms | 내 대화방 목록 | 회원 | cursor
POST /api/dm/rooms | 대화방 열기 | 회원
GET /api/dm/rooms/:id/messages | 대화 내용 | 회원 | before limit
POST /api/dm/rooms/:id/messages | 메시지 보내기 | 회원
POST /api/dm/rooms/:id/read | 읽음 표시 | 회원
POST /api/dm/rooms/:id/hide | 내 목록에서 대화방 빼기 | 회원
GET /api/dm/unread | 안 읽은 대화 수 | 회원
GET /api/dm/users | 받는 사람 찾기 | 회원 | q
PUT /api/users/:id/block | 상대 차단 | 회원
DELETE /api/users/:id/block | 차단 풀기 | 회원

# 알림 · 쪽지
GET /api/notifications | 내 알림 목록 | 회원 | cursor
POST /api/notifications/read | 알림 읽음 표시 | 회원
DELETE /api/notifications | 알림 모두 삭제 | 회원
DELETE /api/notifications/:id | 알림 하나 삭제 | 회원
GET /api/notes | 운영자가 보낸 쪽지 | 회원
POST /api/notes/read | 쪽지 읽음 표시 | 회원

# 사진 · 파일
POST /api/media/images | 사진 올리기 | 회원
POST /api/media/files | 첨부 파일 올리기 | 회원
GET /api/media/:id | 사진 보기(?size=small은 휴대폰용 작은 사진) | 누구나
GET /api/media/:id/download | 첨부 파일 내려받기 | 누구나

# 장소 · 지도
GET /api/places/config | 지도 설정 | 누구나
GET /api/places/search | 장소 검색 | 회원 | provider q
GET /api/places/route | 길찾기(자동차·도보) | 회원 | mode from to
POST /api/places/transit-call | 대중교통 길찾기 사용 횟수 세기 | 회원

# 통계
POST /api/posts/:id/read | 글 조회 기록 | 회원
GET /api/stats/summary | 블로그 관리 홈 요약 | 회원
GET /api/stats | 조회수·방문자 통계 | 회원 | metric period date count
GET /api/stats/referrers | 유입 경로 | 회원 | days sort

# 신고 · 고객센터 · 소식
POST /api/reports | 글·댓글·문장 의견·대화 신고하기 | 회원
GET /api/support/threads | 내 문의 목록 | 회원
POST /api/support/threads | 문의하기 | 회원
GET /api/support/threads/:id | 문의 내용 | 회원
POST /api/support/threads/:id/messages | 문의에 글 더 남기기 | 회원
GET /api/issues | 레지스트로 소식 목록 | 누구나 | page
GET /api/issues/:id | 레지스트로 소식 보기 | 누구나
POST /api/issues/:id/comments | 소식에 댓글 쓰기 | 회원
DELETE /api/issues/:id/comments/:commentId | 소식 댓글 지우기 | 회원

# 사이트 · 상태
GET /api/site-settings | 사이트 정보 | 누구나
GET /api/health | 서버·DB 상태 확인 | 누구나

# 운영자 · 사용자
GET /api/admin/users | 회원 목록 | 운영자 | page q
POST /api/admin/users | 회원 만들기 | 운영자
GET /api/admin/users/:id | 회원 상세 | 운영자
PATCH /api/admin/users/:id | 회원 권한 바꾸기 | 운영자
PUT /api/admin/users/:id/sanction | 회원 차단·활동정지 | 운영자
DELETE /api/admin/users/:id/sanction | 차단·활동정지 풀기 | 운영자
GET /api/admin/notes | 보낸 쪽지 목록 | 운영자 | userId
POST /api/admin/notes | 회원에게 쪽지 보내기 | 운영자
GET /api/admin/monthly-blogs | 이달의 블로그 고른 목록 | 운영자 | month
PUT /api/admin/monthly-blogs | 이달의 블로그 정하기 | 운영자

# 운영자 · 글 · 댓글 · 신고
GET /api/admin/posts | 전체 글 목록 | 운영자 | page tab q
GET /api/admin/posts/summary | 글 관리 위 숫자 | 운영자
POST /api/admin/posts/:id/hide | 글 숨기기 | 운영자
POST /api/admin/posts/:id/unhide | 글 숨김 풀기 | 운영자
GET /api/admin/posts/scheduled | 예약 글 목록 | 운영자 | page
GET /api/admin/posts/scheduled/:id | 예약 글 내용 | 운영자
POST /api/admin/posts/scheduled/cancel | 예약 글 취소 | 운영자
GET /api/admin/comments | 전체 댓글·방명록 | 운영자 | kind state q page
POST /api/admin/comments/:kind/:id/delete | 댓글·방명록 지우기 | 운영자
POST /api/admin/comments/:kind/:id/restore | 댓글·방명록 되살리기 | 운영자
GET /api/admin/reports | 신고 목록 | 운영자 | kind targetType status user cursor
GET /api/admin/reports/:id | 신고 상세 | 운영자
POST /api/admin/reports/:id/resolve | 신고 처리(조치·기각) | 운영자
GET /api/admin/categories | 전체 카테고리와 삭제 기록 | 운영자
POST /api/admin/categories/delete | 카테고리 지우기(삭제 사유 필수, 글은 카테고리 없음) | 운영자
GET /api/admin/banned-words | 금칙어 목록 | 운영자
PUT /api/admin/banned-words | 금칙어 저장 | 운영자
GET /api/admin/dm/rooms | 전체 대화방 | 운영자 | tab q cursor
GET /api/admin/dm/rooms/:id/messages | 대화 내용 열람 | 운영자 | before limit
POST /api/admin/dm/rooms/:id/block | 대화방 차단·풀기 | 운영자
DELETE /api/admin/dm/rooms/:id | 대화방 완전 삭제 | 운영자

# 운영자 · 사이트 관리
GET /api/admin/metrics | 운영 홈 지표 | 운영자 | range
GET /api/admin/home-layout | 홈 영역 설정 | 운영자
PUT /api/admin/home-layout | 홈 영역 설정 저장 | 운영자
GET /api/admin/home-picks | 홈에 고른 글 | 운영자
PUT /api/admin/home-picks | 홈 글 고르기 저장 | 운영자
GET /api/admin/site-settings | 사이트 정보 | 운영자
PUT /api/admin/site-settings | 사이트 정보 저장 | 운영자
GET /api/admin/issues | 소식 관리 목록 | 운영자 | page
POST /api/admin/issues | 소식 쓰기 | 운영자
PATCH /api/admin/issues/:id | 소식 고치기 | 운영자
DELETE /api/admin/issues/:id | 소식 지우기 | 운영자
GET /api/admin/support/threads | 문의 목록 | 운영자 | status page
GET /api/admin/support/threads/:id | 문의 내용 | 운영자
POST /api/admin/support/threads/:id/messages | 문의에 답하기 | 운영자
PATCH /api/admin/support/threads/:id | 문의 닫기·다시 열기 | 운영자
`;

export const API_CATALOG: ApiEntry[] = (() => {
  const list: ApiEntry[] = [];
  let group = "";
  for (const line of TEXT.split("\n")) {
    if (line.startsWith("# ")) group = line.slice(2);
    else if (line) {
      const [call = "", summary = "", access = "", query = ""] = line.split("|").map((s) => s.trim());
      const [method, path = ""] = call.split(" ");
      list.push({ method: method as Method, path, summary, access: access as Access, query: query.split(" ").filter(Boolean), group });
    }
  }
  return list;
})();

export const keyOf = (e: Pick<ApiEntry, "method" | "path">) => `${e.method} ${e.path}`;

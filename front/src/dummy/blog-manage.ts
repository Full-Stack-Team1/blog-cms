// Dummy data of the 블로그 관리 pages (laid out like Tistory 관리, measured 2026-11-20). Pictures are our own SVGs.
// The server replaces all of this (button_action.md 8-13).

/** Write menu under [글쓰기 ▾]. */
export const WRITE_KINDS = ["글", "공지", "서식", "페이지"] as const;

/** Post states a post can have in 글 관리. */
export const POST_STATES = ["공개", "비공개", "보호"] as const;
export type PostState = (typeof POST_STATES)[number];

/** Pages, notices and templates: none yet, like the measured blog. */
export const MANAGE_PAGES_LIST: { id: string; title: string; at: string }[] = [];
export const MANAGE_NOTICES: { id: string; title: string; at: string }[] = [];
export const MANAGE_TEMPLATES: { id: string; title: string; at: string }[] = [];
export const GUESTBOOK: { id: string; userId: string; text: string; at: string }[] = [];

/** Category settings (카테고리 설정) defaults. */
export const CATEGORY_SETTING = { nameLength: 27, showCount: true, showNew: true, newDays: 3 };
export const NEW_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
/** Most categories a blog may have. */
export const CATEGORY_MAX = 500;
/** Most links in 나의 링크. */
export const LINK_MAX = 100;

/** Content settings (콘텐츠 설정) defaults. */
export const CONTENT_SETTING = { defaultState: "비공개", paragraphSpace: "사용하지 않습니다", ccl: "표시하지 않습니다" };

/** Comment and guestbook settings (댓글·방명록 설정) defaults. */
export const COMMENT_SETTING = { comment: "로그인한 사용자만", guestbook: "허용", guestbookWho: "로그인한 사용자만", spamToTrash: "사용합니다." };

/** Visit stats breakdown for one day: search engines, SNS, other, device share. */
export const INFLOW_DETAIL = {
  search: [["네이버 검색", 3], ["다음 검색", 1], ["구글 검색", 6], ["줌 검색", 0], ["빙 검색", 0], ["야후 검색", 0], ["기타 검색", 1]] as [string, number][],
  sns: [["카카오톡", 1], ["카카오스토리", 0], ["페이스북", 0], ["트위터", 0], ["유튜브", 0], ["인스타그램", 1], ["기타 SNS", 0]] as [string, number][],
  other: [["직접 유입", 14], ["기타 유입", 2]] as [string, number][],
  device: [["PC", 64.3], ["모바일", 35.7]] as [string, number][],
};

/** 유입 경로 (last 3 days): ranking and log. */
export const REFERRERS = [
  { url: "https://www.google.com/", count: 6, at: "2026-11-20T21:10:00+09:00" },
  { url: "https://search.naver.com/", count: 3, at: "2026-11-20T18:42:00+09:00" },
  { url: "https://m.search.daum.net/", count: 1, at: "2026-11-19T09:05:00+09:00" },
];

/** 사이드바 modules: the unused ones and the ones on sidebar 1, in order. */
export const SIDEBAR_FREE = ["[플러그인] 검색창"];
export const SIDEBAR_ON = ["프로필", "방문자 수", "검색", "카테고리", "블로그 메뉴", "링크", "공지사항", "인기 글", "태그", "최근 댓글", "최근 글"];
export const SIDEBAR_SETTING = { posts: 5, postLength: 32, comments: 5, commentLength: 32, notices: 5, noticeLength: 32, archiveMonths: 5, linkLength: 30, tags: 20, tagOrder: "임의순" };

/** Blog menu items. */
export const BLOG_MENU = ["홈", "태그", "방명록"];

/** Plugins: a coloured banner with the name, on/off, description and tags. Brand-tied ones (portal search, analytics) are left out. */
export const PLUGIN_KINDS = ["전체", "Best", "글쓰기", "글보내기", "꾸미기", "관리 및 통계", "스팸/불펌 방지", "멀티미디어", "PC", "모바일"] as const;
export const PLUGINS = [
  { id: "drag", name: "드래그 검색", on: true, tone: "blue", text: "검색하고 싶은 문구를 드래그하면 자동으로 검색 버튼이 나타나며 검색을 클릭하면 새창으로 검색 결과를 보여줍니다.", tags: ["PC", "꾸미기", "Best"] },
  { id: "prev", name: "이전 발행 글 넣기", on: true, tone: "pink", text: "글을 작성할 때 전에 작성해 발행한 글의 링크를 추가할 수 있습니다.", tags: ["PC", "글쓰기", "Best"] },
  { id: "more", name: "카테고리 글 더 보기", on: true, tone: "dark", text: "해당 글이 속한 카테고리의 다른 글 목록을 보여줍니다. 설정을 통해 스타일과 표시 개수를 변경할 수 있습니다.", tags: ["PC", "꾸미기"] },
  { id: "code", name: "코드 문법 강조", on: true, tone: "dark", text: "본문 안의 코드블럭을 다양한 테마로 강조해보세요.", tags: ["PC", "모바일"] },
  { id: "captcha", name: "그림 문자", on: false, tone: "grey", text: "댓글/방명록 입력 시 그림 문자를 입력 받아 프로그램에 의한 스팸 등록을 방지할 수 있도록 도와줍니다.", tags: ["PC", "모바일", "스팸/불펌 방지"] },
  { id: "emoticon", name: "댓글/방명록 이모티콘 표시", on: false, tone: "yellow", text: "댓글/방명록에 이모티콘 기호를 포함해 글을 남기면 출력 시 아이콘으로 변경해 표시합니다.", tags: ["PC", "꾸미기"] },
  { id: "rightclick", name: "마우스 오른쪽 클릭 방지", on: false, tone: "grey", text: "마우스 오른쪽 클릭을 통한 복사 행위를 금지해 글 및 이미지 무단 복사를 제한합니다.", tags: ["PC", "스팸/불펌 방지"] },
  { id: "meta", name: "메타 태그 등록", on: false, tone: "blue", text: "메타 태그를 등록/관리해 검색 노출에 활용할 수 있습니다.", tags: ["PC", "모바일", "관리 및 통계"] },
] as const;

/** Blog settings (블로그 설정) defaults. */
export const BLOG_SETTING = { postAddress: "숫자", rss: "전체 공개", rssCount: 10, timezone: "Asia/Seoul" };
export const POST_ADDRESS = ["숫자", "문자"] as const;
export const RSS_OPEN = ["전체 공개", "부분 공개"] as const;
export const RSS_COUNTS = [10, 20, 30, 40, 50] as const;

/** Team blog (팀블로그) members. */
export const TEAM = [{ userId: "me", role: "소유자", posts: 6, joined: "2026-10-30" }];

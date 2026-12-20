// Made-up blog data for the blog screens until the server exists (button_action.md 8절).
// Pictures are drawn SVGs in public/dummy, not real photos.
// Visibility is per post: a 비공개 post shows only on its author's own blog (user decision 2026-11-20).
import type { JSONContent } from "@tiptap/core";
import type { PhotoSizes } from "@/utils/rich-doc";

export type Visibility = "public" | "private";
export type BlogUser = {
  id: string; name: string; blogTitle: string; avatar: string; intro: string;
  /** Saved blog photos as /api/media/<id> (#376, button_action.md 8-5), absent when the blog has none: avatar then shows DEFAULT_AVATAR. */
  image?: string; cover?: string; icon?: string; favicon?: string;
  /** From GET /api/blogs/:id (#390·#400, 8-5); absent for the dummy users, which then use the defaults. */
  phone?: string | null;
  sections?: { intro: boolean; popular: boolean };
  defaultView?: "grid" | "list" | "card";
  neighborCount?: number;
  categoryDisplay?: { nameLength: number; showCount: boolean };
  /** 콘텐츠 공유 설정 (GET /api/blogs/:id contentShare): 글 보기가 이 블로그 글에 적용한다. */
  contentShare?: { noRightClick: boolean; source: boolean; ccl: boolean; paragraphSpace?: boolean };
  /** 대표글 (GET /api/blogs/:id featuredPostIds), in order. */
  featured?: string[];
  /** 블로그 꾸미기 (GET /api/blogs/:id sidebarLayout, 유저 시나리오 C15): 사이드바 모듈 순서·메뉴·나의 링크. 예시 블로그는 없음. */
  sidebarLayout?: { modules: string[]; menu: string[]; links: { url: string; name: string }[] };
};
export type BlogComment = { id: string; postId: string; userId: string; text: string; at: string; likes: number; replies: BlogComment[] };
/** A file attached to a post (서버 글만): downloaded from /api/media/<id>/download. */
export type PostFile = { id: string; name: string; size: number };
export type BlogPost = {
  id: string; userId: string; category: string; title: string; body: string[]; photos: string[];
  at: string; visibility: Visibility; likes: number; shares: number; reads: number;
  /** 첨부파일 (button_action.md 3-5); the dummy posts have none. */
  files?: PostFile[];
  /** 발행할 때 넣은 태그. 글 하나를 서버에서 읽었을 때만 있다(목록 응답에는 없다). */
  tags?: string[];
  /** The whole TipTap 본문 of a post read from the server (drawn with its formatting); the dummy posts have none. */
  doc?: JSONContent;
  /** The uploaded size of the photos in doc by photo id, from the server (#624). */
  photoSizes?: PhotoSizes;
  /** 발행 설정의 공유 허용 (A22): share = 블로그/카페 공유(링크 복사), external = 외부 공유(기기 공유 창). 없으면 허용. */
  allowShare?: boolean;
  /** 공지사항으로 등록한 글 (A20): 글 화면 제목 위에 "공지". */
  isNotice?: boolean;
  allowExternal?: boolean;
};
export type BlogNotice = { id: string; kind: "like" | "comment" | "neighbor"; userId: string; postId?: string; at: string; read: boolean };
export type Neighbor = { userId: string; mutual: boolean; addedAt: string; /** My group for this neighbor (내가 추가한 only). */ groupId?: string | null };
/** 이웃 그룹 (button_action.md 8-7): my groups with how many of my neighbors each holds. */
export type NeighborGroup = { id: string; name: string; count: number };

/** The signed-in user's blog. Its name and title come from the account; the rest is dummy. */
export const ME = "me";
const photo = (n: string) => `/dummy/photo-${n}.svg`;
/** Cover picture of my blog (the 홈편집 default). */
export const COVER = "/dummy/cover-me.svg";
/** Profile picture of a blog that has not saved one (#395). */
export const DEFAULT_AVATAR = "/dummy/avatar-me.svg";

export const USERS: Record<string, BlogUser> = {
  me: { id: ME, name: "나", blogTitle: "나의 블로그", avatar: "/dummy/avatar-me.svg", intro: "일상과 여행을 기록하는 블로그" },
  hana: { id: "hana", name: "하나의 여행", blogTitle: "하나의 여행 노트", avatar: "/dummy/avatar-hana.svg", intro: "주말마다 떠나는 사람" },
  minjun: { id: "minjun", name: "민준개발", blogTitle: "민준의 개발 일지", avatar: "/dummy/avatar-minjun.svg", intro: "백엔드 공부 기록" },
  seoyeon: { id: "seoyeon", name: "서연의 부엌", blogTitle: "서연의 집밥 레시피", avatar: "/dummy/avatar-seoyeon.svg", intro: "오늘 뭐 먹지?" },
  jiho: { id: "jiho", name: "지호", blogTitle: "지호의 사진첩", avatar: "/dummy/avatar-jiho.svg", intro: "필름 감성 사진" },
};

export const CATEGORIES: Record<string, string[]> = {
  me: ["게시판", "여행", "일상", "개발"],
  hana: ["국내여행", "해외여행"],
  minjun: ["Spring", "React", "회고"],
  seoyeon: ["집밥", "베이킹"],
  jiho: ["풍경", "도시"],
};

const LOREM = [
  "오랜만에 시간을 내서 다녀왔다. 생각보다 사람이 많지 않아서 천천히 둘러볼 수 있었고, 날씨도 좋아서 사진이 잘 나왔다.",
  "가는 길은 조금 멀었지만 도착하자마자 보이는 풍경이 모든 피로를 잊게 해 주었다. 다음에는 조금 더 일찍 출발해서 해 뜨는 것도 보고 싶다.",
  "기억해 두고 싶은 것들을 짧게 정리해 둔다. 준비물, 걸린 시간, 좋았던 곳과 아쉬웠던 곳을 순서대로 적었다.",
  "마지막으로 다시 가고 싶은지 묻는다면 망설임 없이 그렇다고 답할 것 같다. 계절이 바뀌면 또 다른 모습일 테니까.",
];

const P = (id: string, userId: string, category: string, title: string, photos: string[], at: string, visibility: Visibility, likes: number, shares = 0, reads = 0, body = LOREM): BlogPost =>
  ({ id, userId, category, title, body, photos, at, visibility, likes, shares, reads });

export const POSTS: BlogPost[] = [
  P("p1", ME, "여행", "바다가 보이는 작은 마을에서 보낸 주말", [photo("01-sea"), photo("05-sunset"), photo("12-river")], "2026-11-20T09:40:00+09:00", "public", 12, 2, 48),
  P("p2", ME, "일상", "동네 카페에서 찾은 오늘의 커피", [photo("07-cafe")], "2026-11-19T15:10:00+09:00", "public", 5, 0, 21),
  P("p3", ME, "개발", "블로그 글쓰기 화면을 만들면서 배운 것", [photo("11-desk")], "2026-11-18T22:05:00+09:00", "public", 8, 1, 33,
    ["네이버와 티스토리 작성기를 비교하면서 두 곳에 모두 있는 기능만 남겼다.", "버튼 크기와 위치를 실제 화면에서 재고, 글꼴 파일도 직접 넣었다.", "다음에는 서버와 연결해서 실제로 저장되게 할 차례다."]),
  P("p4", ME, "게시판", "나만 보는 메모: 다음 달 계획", [], "2026-11-17T08:00:00+09:00", "private", 0, 0, 2,
    ["다음 달에 할 일을 적어 둔다. 이 글은 비공개라 다른 사람에게는 보이지 않는다."]),
  P("p5", ME, "여행", "겨울 산행 준비물 정리 (작성 중)", [photo("06-snow")], "2026-11-15T20:30:00+09:00", "private", 0, 0, 1),
  P("p6", ME, "일상", "꽃시장 다녀온 날", [photo("10-flower"), photo("04-forest")], "2026-11-12T13:00:00+09:00", "public", 17, 3, 75),

  P("h1", "hana", "국내여행", "가을 끝자락, 강 따라 걷는 산책길 추천", [photo("12-river"), photo("04-forest")], "2026-11-20T01:20:00+09:00", "public", 26, 2, 310),
  P("h2", "hana", "해외여행", "처음 가 본 산악 마을, 3일 일정 정리", [photo("02-mountain"), photo("06-snow"), photo("05-sunset")], "2026-11-16T18:00:00+09:00", "public", 41, 5, 520),
  P("h3", "hana", "국내여행", "아직 정리 중인 여행 메모", [], "2026-11-14T10:00:00+09:00", "private", 0, 0, 0),
  P("m1", "minjun", "Spring", "Spring Boot로 학생 목록 API 만들기", [photo("11-desk")], "2026-11-19T23:10:00+09:00", "public", 185, 22, 2100,
    ["매수한 이유를 되돌아보듯 처음 설계를 다시 본다. 핵심은 화면과 API의 주소를 나누는 것이고, 같은 저장소를 읽게 하는 것이다.", "처음에는 템플릿 이름으로 처리되는 바람에 한참 헤맸다. @RestController를 붙이고 나서야 응답 본문에 JSON이 들어갔다.", "다음 글에서는 React 화면에서 이 API를 불러오는 방법을 정리한다. 요청 주소, CORS 설정, 상태 관리까지 한 번에 다룬다."]),
  P("m2", "minjun", "회고", "한 달 동안 매일 커밋해 보고 느낀 점", [], "2026-11-11T21:00:00+09:00", "public", 64, 8, 880),
  P("s1", "seoyeon", "집밥", "10분 만에 만드는 한 그릇 비빔밥", [photo("08-food")], "2026-11-20T07:30:00+09:00", "public", 93, 11, 1450),
  P("s2", "seoyeon", "베이킹", "처음 구운 스콘, 실패와 성공 사이", [photo("07-cafe"), photo("08-food")], "2026-11-13T16:40:00+09:00", "public", 37, 1, 400),
  P("j1", "jiho", "도시", "비 갠 밤, 도시의 불빛", [photo("09-night"), photo("03-city")], "2026-11-19T02:15:00+09:00", "public", 58, 4, 760),
  P("j2", "jiho", "풍경", "노을이 예뻤던 어느 저녁", [photo("05-sunset")], "2026-11-10T18:50:00+09:00", "public", 22, 0, 190),
];

const C = (id: string, postId: string, userId: string, text: string, at: string, likes: number, replies: BlogComment[] = []): BlogComment =>
  ({ id, postId, userId, text, at, likes, replies });

export const COMMENTS: BlogComment[] = [
  C("c1", "p1", "hana", "바다 사진 너무 예뻐요. 여기 어디인가요?", "2026-11-20T10:02:00+09:00", 1, [C("c1r", "p1", ME, "동해 쪽 작은 마을이에요! 다음 글에 위치 적어 둘게요.", "2026-11-20T10:30:00+09:00", 0)]),
  C("c2", "p1", "jiho", "노을 사진 색감이 좋네요.", "2026-11-20T11:15:00+09:00", 2),
  C("c3", "p6", "seoyeon", "꽃시장 저도 가 보고 싶었는데 참고할게요.", "2026-11-12T19:20:00+09:00", 0),
  C("c4", "m1", "hana", "평소 이 블로그를 보면서 공부하는 1인입니다. 다음 글도 기다릴게요.", "2026-11-20T08:59:00+09:00", 0, [C("c4r", "m1", "jiho", "저도요. 정리가 깔끔해요.", "2026-11-20T09:07:00+09:00", 3)]),
  C("c5", "m1", "seoyeon", "CORS 부분에서 막혔었는데 덕분에 해결했어요.", "2026-11-20T14:01:00+09:00", 2),
  C("c6", "h1", ME, "주말에 가 봐야겠어요!", "2026-11-20T12:40:00+09:00", 1),
  C("c7", "s1", "minjun", "오늘 저녁 메뉴 정해졌네요.", "2026-11-20T08:10:00+09:00", 4),
];

/** Blogs I added (내가 추가한) and blogs that added me (나를 추가한). Mutual means 서로이웃. */
/** My 이웃 그룹; empty until I make one. */
export const NEIGHBOR_GROUPS: NeighborGroup[] = [];

export const MY_NEIGHBORS: Neighbor[] = [
  { userId: "hana", mutual: true, addedAt: "2026-11-01" },
  { userId: "minjun", mutual: false, addedAt: "2026-11-05" },
  { userId: "jiho", mutual: false, addedAt: "2026-11-09" },
];
export const NEIGHBORS_OF_ME: Neighbor[] = [
  { userId: "hana", mutual: true, addedAt: "2026-11-01" },
  { userId: "seoyeon", mutual: false, addedAt: "2026-11-14" },
];

export const NOTICES: BlogNotice[] = [
  { id: "n1", kind: "comment", userId: "jiho", postId: "p1", at: "2026-11-20T11:15:00+09:00", read: false },
  { id: "n2", kind: "comment", userId: "hana", postId: "p1", at: "2026-11-20T10:02:00+09:00", read: false },
  { id: "n3", kind: "like", userId: "minjun", postId: "p3", at: "2026-11-19T09:00:00+09:00", read: true },
  { id: "n4", kind: "neighbor", userId: "seoyeon", at: "2026-11-14T12:00:00+09:00", read: true },
];

/** Daily views for the 통계 screen: one number per day, oldest first, ending today. */
export const DAILY_VIEWS = [3, 5, 2, 8, 6, 4, 9, 12, 7, 5, 11, 14, 10, 8, 6, 13, 15, 9, 12, 18, 21, 16, 14, 19, 22, 17, 25, 20, 23, 28];
/** Daily visitors, same days as DAILY_VIEWS (one visitor can read several times). */
export const DAILY_VISITORS = [2, 4, 2, 5, 4, 3, 6, 8, 5, 4, 7, 9, 7, 6, 4, 9, 10, 6, 8, 12, 14, 11, 9, 13, 15, 11, 17, 13, 15, 19];
/** Where readers came from in the last 7 days, in percent (Tistory 관리 "유입 채널"). */
export const INFLOW_CHANNELS: [string, number][] = [["검색", 58], ["SNS", 12], ["기타", 30]];
/** Search words that brought readers in the last 7 days, with counts (Tistory 관리 "유입 키워드"). */
export const INFLOW_KEYWORDS: [string, number][] = [["바다 마을 주말 여행", 6], ["꽃시장 후기", 4], ["블로그 글쓰기 화면 만들기", 2]];
/** Today's likes and neighbour change on the 통계 일간현황 tab (other days show 0). */
export const TODAY_STATS = { likes: 3, neighborChange: 1 };
/** Share of views by who visited, for the 방문분석 table (피이웃 = people who added me, 서로이웃; the rest is 기타). */
export const VISIT_SPLIT = { follower: 0.2, mutual: 0.1 };
/** 사용자분석 breakdowns in percent, shown as bars. */
export const USER_BARS: Record<string, [string, number][]> = {
  유입분석: [["검색 유입", 62], ["사이트 유입", 38]],
  시간대분석: [["0~6시", 5], ["6~12시", 28], ["12~18시", 37], ["18~24시", 30]],
  성별연령별분포: [["10대", 8], ["20대", 41], ["30대", 29], ["40대 이상", 22]],
  "기기별 분포": [["모바일", 71], ["PC", 29]],
  이웃방문현황: [["서로이웃", 12], ["이웃", 21], ["이웃 아님", 67]],
};
export let TODAY = "2026-11-20";
/** TODAY at noon in Korea, so day arithmetic never crosses midnight. */
export let TODAY_DATE = new Date(`${TODAY}T12:00:00+09:00`);
/** The server's today (GET /api/stats/summary), so dates on the 통계 screens are real ones. */
export function setToday(day: string) {
  TODAY = day;
  TODAY_DATE = new Date(`${day}T12:00:00+09:00`);
}

/** 핫토픽 (Naver blog home band): a topic and up to four posts, paged 1..n. */
export const HOT_TOPICS: { topic: string; postIds: string[] }[] = [
  { topic: "가을 산책", postIds: ["h1", "j2", "h2", "j1"] },
  { topic: "오늘의 한 끼", postIds: ["s1", "s2", "m2"] },
  { topic: "밤 풍경", postIds: ["j1", "m1", "h1"] },
];
/** 오늘의 블로그 (Tistory home slideshow): featured posts. */
export const FEATURED: string[] = ["h2", "s1", "j1"];
/** Topic sections (Tistory "FOCUS"): a heading, a short line, and posts. */
export const FOCUS: { title: string; lead: string; postIds: string[] }[] = [
  { title: "주말에 떠나기 좋은 곳", lead: "가볍게 다녀올 수 있는 산책길과 마을을 모았어요.", postIds: ["h1", "h2", "j2"] },
];
/** 이달의 블로그: blogs picked for this month (button_action.md 8-11). */
export const MONTHLY_BLOGS: string[] = ["hana", "seoyeon", "minjun", "jiho"];

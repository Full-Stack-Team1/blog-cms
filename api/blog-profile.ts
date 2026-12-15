// 블로그 프로필: 블로그 이름·별명·소개 (명세 (2)-필수1 "프로필 수정", #108, button_action.md 8-5·8-6·8-15). Types only.
// The 별명 is the account's nickname (the same value GET /api/me answers), so changing it here changes it everywhere.

/** 홈편집의 보이기/숨기기 영역 (#390): 소개 · 인기글/대표글. */
export type BlogSectionKey = "intro" | "popular";
export interface BlogSection {
  key: BlogSectionKey;
  visible: boolean;
}
/** The list view the blog opens with (8-5 보기 3개); "card" until saved (#390). */
export type BlogView = "grid" | "list" | "card";

/**
 * GET /api/blogs/:userId → data (no sign-in needed).
 * `title` is the saved blog name, or "<닉네임>님의 블로그" when the owner never named the blog (null without a nickname too).
 * image (프로필 사진, 8-5's "avatar"), cover, icon and favicon are photo ids (draw them with /api/media/<id>) or null (#376).
 * phone, sections and defaultView are the 홈편집 boxes (#390): phone is null unless the owner made it public and shows
 * the intro section. neighborCount and categoryDisplay come from the neighbors and blog settings (#400); read-only here.
 * The views (todayViews, totalViews) are added by the stats work later.
 */
export interface BlogProfile {
  userId: string;
  title: string | null;
  nickname: string | null;
  intro: string;
  image: string | null;
  cover: string | null;
  icon: string | null;
  favicon: string | null;
  phone: string | null;
  /** Both sections, always in this order (intro, popular); all visible until first saved. */
  sections: BlogSection[];
  defaultView: BlogView;
  /** People who added this blog's owner as a neighbor (서로이웃 counts once), like the stats 구독자 count. */
  neighborCount: number;
  categoryDisplay: CategoryDisplay;
  /** 콘텐츠 공유 설정 (8-15): 글 보기 화면이 이 블로그 글에 적용한다(유저 시나리오 B 서체·공유 문제 1). */
  contentShare: ContentShare;
  /** 대표글 (홈편집, PATCH /api/blog/settings { featured }): post ids in order; the screen shows those this reader can see. */
  featuredPostIds: string[];
  /** 블로그 꾸미기 (유저 시나리오 C15): 사이드바 모듈 순서·메뉴·나의 링크. */
  sidebarLayout: SidebarLayout;
}

/** 관리 > 꾸미기에서 저장한 사이드바 모듈(순서대로)·메뉴·나의 링크. 저장 전이면 기본값. */
export interface SidebarLayout {
  modules: string[];
  menu: string[];
  links: { url: string; name: string }[];
}

/**
 * 콘텐츠 공유 설정 (PATCH /api/blog/settings { share }): noRightClick = 글에서 오른쪽 버튼 막기, source = 글을 복사하면
 * 출처(글 주소)를 붙이기, ccl = 글 아래에 저작물 사용 허가(CCL) 표시. Never saved: false, true, false.
 */
export interface ContentShare {
  noRightClick: boolean;
  source: boolean;
  /** 콘텐츠 공유 설정 ccl "사용" 또는 콘텐츠 설정 ccl "표시합니다"이면 true (A20, 2026-12-13). */
  ccl: boolean;
  /** 콘텐츠 설정 "단락 앞뒤 공백" = 사용합니다 (A20): 글 화면 문단 사이를 넓힌다. */
  paragraphSpace?: boolean;
}

/**
 * 카테고리 표시 설정 (#400): show category names up to nameLength characters, and post counts only when showCount.
 * The owner saves them with PATCH /api/blog/settings { category }; never saved: 27 and true.
 */
export interface CategoryDisplay {
  nameLength: number;
  showCount: boolean;
}

/**
 * GET /api/blog and PATCH /api/blog → data (my own profile; `revision` comes next to data for If-Match).
 * `titleSaved` is false while `title` is still the "<닉네임>님의 블로그" default, so the edit box can start empty
 * instead of saving the default as a fixed name.
 * Here `phone` is my saved phone whether public or not, and `phonePublic` says whether others see it (#390).
 */
export interface MyBlogProfile extends BlogProfile {
  titleSaved: boolean;
  phonePublic: boolean;
}

/**
 * PATCH /api/blog body: only the boxes sent change (at least one). Needs Idempotency-Key and If-Match.
 * The server trims each box. title 1–25자, nickname 2–10자, intro 0–200자 (emoji count as one).
 * image·cover·icon·favicon: the id of a photo I uploaded (POST /api/media/images), or null to take it off (#376).
 * #390: phone is digits, "-", spaces and a leading "+" (8–15 digits, up to 20 characters), or null to delete it with its
 * public flag and consent. Saving a phone needs phoneConsent: true in the same body ("개인정보 수집 및 이용 안내").
 * phonePublic true needs a saved phone. sections: only the sections sent change, each key at most once.
 */
export interface BlogProfilePatch {
  title?: string;
  nickname?: string;
  intro?: string;
  image?: string | null;
  cover?: string | null;
  icon?: string | null;
  favicon?: string | null;
  phone?: string | null;
  phoneConsent?: boolean;
  phonePublic?: boolean;
  sections?: BlogSection[];
  defaultView?: BlogView;
}

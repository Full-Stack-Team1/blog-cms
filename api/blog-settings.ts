// 블로그 꾸미기·콘텐츠·서체·공유 설정 (button_action.md 8-13, 8-15). Types only.
// Values are the same Korean option labels the screens show, so the front can put them in its selects as they are.

export type TagOrder = "임의순" | "이름순" | "인기순";

/** 사이드바 설정: how many items each module shows and how long the text may be. */
export interface SidebarSetting {
  posts: number;
  postLength: number;
  comments: number;
  commentLength: number;
  notices: number;
  noticeLength: number;
  archiveMonths: number;
  linkLength: number;
  tags: number;
  tagOrder: TagOrder;
}

/** 나의 링크: http/https only, up to 100. */
export interface BlogLink {
  url: string;
  name: string;
}

export interface MobileSetting {
  autoLink: "사용합니다." | "사용하지 않습니다.";
}

/** 콘텐츠 설정 (Tistory /manage/setting/contents). */
export interface ContentsSetting {
  defaultState: "공개" | "보호" | "비공개";
  paragraphSpace: "사용합니다" | "사용하지 않습니다";
  ccl: "표시합니다" | "표시하지 않습니다";
}

/** 기본 서체 설정: one of the write screen's fonts and sizes (px as text). */
export interface FontSetting {
  font: string;
  size: "11" | "13" | "15" | "16" | "19" | "24";
}

/** 콘텐츠 공유 설정. */
export interface ShareSetting {
  rightClick: "사용" | "사용 안 함";
  source: "사용" | "사용 안 함";
  ccl: "사용" | "사용 안 함";
}

/** 카테고리 설정 (8-13, #100): how the category window and left menu show categories. */
export interface CategorySetting {
  /** Characters of a category name shown (1–40). */
  nameLength: number;
  /** Show the post count of each category. */
  showCount: boolean;
  /** Mark a category that has a post published within newDays (the red N, 8-5). */
  showNew: boolean;
  /** 1–7 days. */
  newDays: number;
}

/** 댓글 쓰기 권한 (8-15 "댓글·안부글 권한"의 댓글 쪽, #329): who may write a comment or reply on my posts. */
export type CommentAudience = "public" | "neighbor" | "mutual" | "none";

/**
 * 댓글·방명록 설정 (8-13) and 차단 설정 (8-15), one section for both screens (#329). The screens show these as their own
 * labels ("사용합니다."·"사용", 전체공개·이웃·서로이웃·사용 안 함).
 */
export interface CommentSetting {
  /** 스팸 댓글 휴지통 보내기 / 스팸 차단: a new comment caught by the spam filters goes straight to the trash (#329 ②). */
  spamToTrash: boolean;
  /** public: anyone signed in; neighbor: who added me; mutual: both added; none: nobody. I can always write on my own posts. */
  commentAudience: CommentAudience;
  // [자리] guestbook
  /** 방명록 · 안부글 쓰기 (8-13 방명록 허용·작성 권한, 8-15 안부글 쓰기): the same four choices; none = 방명록을 받지 않음. I can always write on my own. */
  guestbookAudience: CommentAudience;
}

/** GET /api/blog/settings → data (revision comes with it). Unsaved parts hold the screens' starting values. */
export interface BlogSettings {
  /** Modules on 사이드바 1, top to bottom. The others are the unused ones. */
  sidebarModules: string[];
  sidebar: SidebarSetting;
  /** Blog menu names, in order. */
  menu: string[];
  links: BlogLink[];
  /** Plugin id → on/off. */
  plugins: Record<string, { on: boolean }>;
  mobile: MobileSetting;
  contents: ContentsSetting;
  font: FontSetting;
  share: ShareSetting;
  /** IANA time zone, e.g. "Asia/Seoul". */
  timezone: string;
  // 다른 담당의 설정 칸은 자기 "[자리] <영역>" 줄 바로 밑에만 쓴다.
  // [자리] comment
  comments: CommentSetting;
  // [자리] category
  category: CategorySetting;
  /** 대표글 (홈편집 인기글/대표글, 유저 시나리오 B 홈편집 문제 1): my post ids, at most 3, in order. */
  featured: string[];
}

/** PATCH /api/blog/settings body: any of these; a section may be partial and is merged into the saved one. */
export interface BlogSettingsPatch {
  sidebar?: Partial<SidebarSetting>;
  mobile?: Partial<MobileSetting>;
  contents?: Partial<ContentsSetting>;
  font?: Partial<FontSetting>;
  share?: Partial<ShareSetting>;
  timezone?: string;
  // [자리] comment
  comments?: Partial<CommentSetting>;
  // [자리] category
  category?: Partial<CategorySetting>;
  /** Replaces the whole list (0–3 post ids). Ids that are not my published posts are dropped when the blog is read. */
  featured?: string[];
}

/** PUT /api/blog/sidebar */
export interface SidebarModulesBody {
  modules: string[];
}
/** PUT /api/blog/menu */
export interface MenuBody {
  items: string[];
}
/** PUT /api/blog/links */
export interface LinksBody {
  items: BlogLink[];
}
/** PUT /api/blog/plugins/:id */
export interface PluginBody {
  on: boolean;
}

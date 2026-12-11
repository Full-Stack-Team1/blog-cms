// 블로그 홈 배치·주제 숨기기 (#433, button_action.md 8-10·10-6). Types only.
// GET /api/home/layout             → HomeLayout (누구나)
// PUT /api/admin/home-layout body PutHomeLayoutBody → HomeLayout (관리자만)

/** 넓은 화면 블로그 홈의 영역: 핫토픽 띠(오늘의 블로그 포함) · 인기글 · 이웃새글 · FOCUS. */
export type HomeSectionKey = "hot" | "popular" | "neighbor" | "focus";

export interface HomeSection {
  key: HomeSectionKey;
  visible: boolean;
}

export interface HomeLayout {
  /** 위에서부터 놓을 순서. 넷 다 한 번씩 있다. */
  sections: HomeSection[];
  /** 숨긴 글 주제(posts.topic과 같은 글자). */
  hiddenTopics: string[];
}

export interface PutHomeLayoutBody {
  sections: HomeSection[];
  hiddenTopics: string[];
}

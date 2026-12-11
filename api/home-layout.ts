// 블로그 홈 배치·주제 목록 (#433·#434, button_action.md 8-10·10-6). Types only.
// GET /api/home/layout             → HomeLayout (누구나)
// GET /api/admin/home-layout       → HomeLayout (관리자만, 캐시 없음)
// PUT /api/admin/home-layout body PutHomeLayoutBody → HomeLayout (관리자만)

/** 넓은 화면 블로그 홈의 영역: 핫토픽 띠(오늘의 블로그 포함) · 인기글 · 이웃새글 · FOCUS. */
export type HomeSectionKey = "hot" | "popular" | "neighbor" | "focus";

export interface HomeSection {
  key: HomeSectionKey;
  visible: boolean;
}

/** 글 주제 묶음(글쓰기 주제 고르기·주제별 보기의 열): 1 문화·예술, 2 생활, 3 취미·여가, 4 지식·동향. */
export type TopicGroup = 1 | 2 | 3 | 4;

export interface BlogTopic {
  /** posts.topic과 같은 글자. 1–30자 */
  name: string;
  group: TopicGroup;
  /** 운영자가 숨긴 주제: 주제별 보기·글쓰기 고르기·핫토픽에서 빠지고 그 주제 검색은 빈 목록. */
  hidden: boolean;
}

export interface HomeLayout {
  /** 위에서부터 놓을 순서. 넷 다 한 번씩 있다. */
  sections: HomeSection[];
  /** 주제 전체, 보일 순서대로(숨긴 것도). */
  topics: BlogTopic[];
}

export interface PutTopic extends BlogTopic {
  /** 바꾸기 전 이름(이름 바꾸기). 새 주제는 null. 목록에서 빠진 지금 주제는 지운다(그 주제 글이 있으면 400). */
  was: string | null;
}

export interface PutHomeLayoutBody {
  sections: HomeSection[];
  /** 60개까지 */
  topics: PutTopic[];
}

// 운영자 화면 설계서 2장 "메뉴 (최종 이름)" 24개. 메뉴 이름과 주소(7장)만 바꾸고 묶음·순서·화면은 그대로다.
// 데스크톱 머리글과 좁은 화면 메뉴가 같이 쓴다.
export type OperatorNavItem = { href: string; label: string };
export type OperatorNavGroup = { label: string; items: OperatorNavItem[] };
export type OperatorNavEntry = OperatorNavItem | OperatorNavGroup;

export const isNavGroup = (entry: OperatorNavEntry): entry is OperatorNavGroup => "items" in entry;

export const OPERATOR_NAV: OperatorNavEntry[] = [
  // 운영 홈(서비스 상태·지표·무료 한도·처리할 일). 검수 큐는 뺐다(발행 전 검수가 없다)
  { href: "/moderator", label: "운영 홈" },
  // 글 관리
  { href: "/moderator/posts", label: "글 관리" },
  {
    // 사용자 관리(화면 제목과 같게)
    label: "사용자 관리",
    items: [
      { href: "/moderator/users", label: "사용자" },
      { href: "/moderator/messages", label: "쪽지" },
      // 예약 발행: 회원들이 걸어 둔 예약 글을 보고 사유를 적어 취소한다(scheduled/page.tsx)
      { href: "/moderator/scheduled", label: "예약 발행" },
      // 이달의 블로그
      { href: "/moderator/monthly-blogs", label: "이달의 블로그" },
      // 팀블로그 초대
      { href: "/moderator/team-invites", label: "팀블로그 초대" },
    ],
  },
  {
    // 활동 등급
    label: "활동 등급",
    items: [
      // 활동 현황
      { href: "/moderator/activity", label: "활동 현황" },
      // 등급 관리(/moderator/grades)
      { href: "/moderator/grades", label: "등급 관리" },
      // 활동 점수 설정
      { href: "/moderator/points/settings", label: "활동 점수 설정" },
    ],
  },
  {
    // 홈 노출
    label: "홈 노출",
    items: [
      // 홈 노출 자리
      { href: "/moderator/home-slots", label: "홈 노출 자리" },
      // 노출 상태
      { href: "/moderator/home-status", label: "노출 상태" },
      // 배지·스킨
      { href: "/moderator/rewards", label: "배지·스킨" },
    ],
  },
  {
    label: "콘텐츠",
    items: [
      // 게시물 조치
      // 뺐다(발행 전 검수가 없다). 신고는 글·댓글을 처리하는 메뉴라 회원 관리에서 옮겼다.
      { href: "/moderator/content", label: "게시물 조치" },
      { href: "/moderator/reports", label: "신고" },
      // 주제 관리
      { href: "/moderator/topics", label: "주제 관리" },
      { href: "/moderator/support", label: "고객센터" },
      { href: "/moderator/support-chats", label: "문의 채팅" },
      { href: "/moderator/manual", label: "운영자 매뉴얼" },
      { href: "/moderator/banned-words", label: "금칙어" },
      // 댓글 관리
      { href: "/moderator/comments", label: "댓글 관리" },
      // 외부 블로그 가져오기
      { href: "/moderator/import", label: "외부 블로그 가져오기" },
      // 공지 팝업
      { href: "/moderator/popups", label: "공지 팝업" },
    ],
  },
  { href: "/moderator/site-settings", label: "사이트 정보" },
];

/**
 * 설계서 7장 "옛 주소로 들어오면 새 주소로 보낸다(한동안)". 옛 주소 → 새 주소.
 * (/moderator/points/attendance · /points/grades · /points/members는 원래부터 새 화면으로 보내는 페이지가 있다.)
 */
export const OLD_OPERATOR_PATHS: Record<string, string> = {
  jobs: "posts",
  interviews: "scheduled",
  employers: "monthly-blogs",
  attendance: "activity",
  "member-grades": "grades",
  "ad-products": "home-slots",
  payments: "home-status",
  "point-shop": "rewards",
  "community-boards": "topics",
  reviews: "comments",
  crawler: "import",
};

export const operatorLinks = (): OperatorNavItem[] => OPERATOR_NAV.flatMap((e) => (isNavGroup(e) ? e.items : [e]));

/** The menu item that matches the address best (longest match), so /moderator does not light up on every page. */
export function activeHref(pathname: string): string | undefined {
  let best: OperatorNavItem | undefined;
  for (const item of operatorLinks()) {
    const hit = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (hit && item.href.length > (best?.href.length ?? 0)) best = item;
  }
  return best?.href;
}

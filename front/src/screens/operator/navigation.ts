// 운영자 화면 설계서 2장 "메뉴 (최종 이름)" 24개. 메뉴 이름과 주소(7장)만 바꾸고 묶음·순서·화면은 그대로다.
// 데스크톱 머리글과 좁은 화면 메뉴가 같이 쓴다.
import { ISSUE_TITLE } from "@/utils/brand";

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
      // 이달의 블로그: 운영자가 달마다 직접 고른다(#430). 팀블로그 초대는 뺐다(회원끼리 블로그 관리 → 팀블로그에서 한다)
      { href: "/moderator/monthly-blogs", label: "이달의 블로그" },
    ],
  },
  // 활동 등급(활동 현황·등급 관리·활동 점수 설정)은 뺐다(#431): 가져온 코드의 출석·등급·포인트 화면이고 블로그에는 그 기능이 없다
  // 홈 노출(홈 노출 자리·노출 상태·배지·스킨)도 뺐다(#432): 가져온 코드의 광고·결제·포인트몰 화면이고 블로그에는 그 기능이 없다
  {
    label: "콘텐츠",
    items: [
      // 게시물 조치(가져온 통합 조치 화면)는 글 관리·신고·댓글 관리와 겹쳐 뺐다(#436). 신고는 글·댓글을 처리하는 메뉴라 회원 관리에서 옮겼다.
      { href: "/moderator/reports", label: "신고" },
      // 블로그 홈 관리: 영역 순서·보이기, 주제 숨기기(#433). 가져온 "게시판 관리"(수다방)를 바꿨다
      { href: "/moderator/home", label: "블로그 홈 관리" },
      // 홈 글 고르기: 오늘의 블로그·핫토픽 묶음·FOCUS 묶음(#434)
      { href: "/moderator/home-picks", label: "홈 글 고르기" },
      // 레지스트로 소식: 운영자가 올리는 블로그 소식(#433)
      { href: "/moderator/issues", label: ISSUE_TITLE },
      // 고객센터: 회원 문의(/blog/support)에 답한다(#435). 가져온 "고객센터"와 "문의 채팅"을 하나로 묶었다
      { href: "/moderator/support", label: "고객센터" },
      // 댓글 관리·금칙어·운영자 매뉴얼은 가져온 화면을 지우고 블로그에 맞게 새로 썼다(#436)
      { href: "/moderator/comments", label: "댓글 관리" },
      // 카테고리: 회원들이 함께 쓰는 카테고리를 보고 사유를 적어 지운다(팀장 2026-12-16)
      { href: "/moderator/categories", label: "카테고리" },
      { href: "/moderator/banned-words", label: "금칙어" },
      { href: "/moderator/manual", label: "운영자 매뉴얼" },
      // 외부 블로그 가져오기·공지 팝업은 뺐다(#436). 공지는 레지스트로 소식으로 한다
    ],
  },
  {
    label: "사이트 관리",
    items: [
      { href: "/moderator/site-settings", label: "사이트 정보" },
      // API 관리: 우리 API 전체를 기능별로 보고 찾는다. 원본은 backend/src/openapi/catalog.ts(/openapi.json)
      { href: "/moderator/api", label: "API 관리" },
    ],
  },
];

/**
 * 설계서 7장 "옛 주소로 들어오면 새 주소로 보낸다(한동안)". 옛 주소 → 새 주소.
 * 출석(attendance)·회원 등급(member-grades)은 화면을 지워서(#431), 광고(ad-products)·결제(payments)·포인트몰(point-shop)도
 * 지워서(#432), 외부 블로그 가져오기(import·crawler)·공지 팝업(popups)도 지워서(#436) 넘기지 않는다(운영 홈으로 간다).
 */
export const OLD_OPERATOR_PATHS: Record<string, string> = {
  jobs: "posts",
  interviews: "scheduled",
  employers: "monthly-blogs",
  "community-boards": "home",
  topics: "home",
  reviews: "comments",
  content: "posts",
  "support-chats": "support",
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

/** 매니저(#477)는 사용자 관리만 본다. */
export function navFor(level: "admin" | "manager" | "user"): OperatorNavEntry[] {
  return level === "manager" ? [{ href: "/moderator/users", label: "사용자 관리" }] : OPERATOR_NAV;
}

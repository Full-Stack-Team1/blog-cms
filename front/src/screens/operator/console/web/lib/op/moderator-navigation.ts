// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/lib/op/moderator-navigation.ts (설명 주석 없음)
import type { Route } from "@/screens/operator/shims/next";

import type { NavEntry } from "@/screens/operator/console/web/components/op/responsive-shell";
import { manualPath } from "@/screens/operator/console/web/lib/op/manual";

export interface ModeratorMoreGroup {
  items: { href: Route; label: string }[];
  label: string;
}

export const MODERATOR_ACCOUNT_CREATE_PATH = "/moderator/users/create" as Route;

/** 데스크톱 헤더와 모바일 더보기 메뉴가 함께 쓰는 운영자 전체 메뉴. */
export const MODERATOR_NAV_ITEMS: NavEntry[] = [
  { href: "/moderator", label: "검수 큐" },
  { href: "/moderator/posts" as Route, label: "공고 관리" },
  {
    label: "회원 관리",
    items: [
      { href: "/moderator/users", label: "사용자" },
      { href: "/moderator/messages" as Route, label: "쪽지" },
      { href: "/moderator/chats" as Route, label: "채팅" },
      { href: "/moderator/scheduled" as Route, label: "면접 일정" },
      { href: "/moderator/reports", label: "신고" },
      { href: "/moderator/monthly-blogs", label: "업소 승인" },
      { href: "/moderator/team-invites", label: "팀 합류 승인" },
    ],
  },
  {
    label: "포인트 관리",
    items: [
      { href: "/moderator/points/attendance" as Route, label: "출석 관리" },
      { href: "/moderator/points/grades" as Route, label: "등급 관리" },
      {
        href: "/moderator/points/settings" as Route,
        label: "기타 포인트 설정",
      },
    ],
  },
  {
    label: "광고·결제",
    items: [
      { href: "/moderator/home-slots", label: "광고 상품" },
      { href: "/moderator/home-status", label: "결제 관리" },
      { href: "/moderator/rewards" as Route, label: "포인트몰" },
    ],
  },
  {
    label: "콘텐츠",
    items: [
      { href: "/moderator/content" as Route, label: "게시물" },
      { href: "/moderator/topics" as Route, label: "게시판 관리" },
      { href: "/moderator/support" as Route, label: "고객센터" },
      { href: "/moderator/support-chats" as Route, label: "문의 채팅" },
      { href: manualPath("moderator"), label: "운영자 매뉴얼" },
      { href: "/moderator/banned-words" as Route, label: "금칙어" },
      { href: "/moderator/comments", label: "후기 관리" },
      { href: "/moderator/import" as Route, label: "크롤링" },
      { href: "/moderator/popups" as Route, label: "팝업" },
    ],
  },
  { href: "/moderator/site-settings" as Route, label: "사이트 정보" },
];

export const MODERATOR_MORE_GROUPS: ModeratorMoreGroup[] = [
  {
    label: "공고",
    items: [{ href: "/moderator/posts" as Route, label: "공고 관리" }],
  },
  ...MODERATOR_NAV_ITEMS.flatMap<ModeratorMoreGroup>((entry) => {
    if (!("items" in entry)) {
      if (entry.href === "/moderator" || entry.href === "/moderator/posts") {
        return [];
      }
      return [{ label: "사이트", items: [entry] }];
    }

    return [{ label: entry.label, items: entry.items }];
  }),
];

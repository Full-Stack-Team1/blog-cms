// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 페르소나별 앱 셸(하단 탭 내비게이션 + 운영자 콘솔 셸).
// 라우트 경로(usePathname)로 활성 탭과 셸 노출 여부를 결정한다.

import { cn } from "@/ui/lib/cn";
import type { Route } from "@/screens/operator/shims/next";
import { usePathname, useRouter } from "@/screens/operator/shims/next-navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { COACHMARK_TARGETS } from "@/screens/operator/console/web/lib/op/coachmark";
import { APP_CONTENT_WIDTH } from "@/screens/operator/console/web/lib/op/layout";
import { useMobileKeyboardState } from "@/screens/operator/console/web/lib/op/use-mobile-keyboard-state";
import { useOpAuth } from "@/screens/operator/console/web/components/op/auth-client-provider";
import { BOTTOM_NAV_CONTENT_SPACER, BottomNavShell } from "@/screens/operator/console/web/components/op/bottom-nav-shell";
import { BottomNav } from "@/screens/operator/console/web/components/op/ds";
import {
  ClipboardListIcon,
  PlusIcon,
  ShieldIcon,
  StoreIcon,
  UserIcon,
} from "@/screens/operator/console/web/components/op/icons";
import { MobileTabBar } from "@/screens/operator/console/web/components/op/mobile-tab-bar";
import {
  ConsoleToast,
  ConsoleTop,
  QueueActionBar,
} from "@/screens/operator/console/web/components/op/screens/moderator";
import { useMod } from "@/screens/operator/console/web/components/op/screens/moderator-context";
import { OperatorBottomTabs } from "@/screens/operator/components/operator-bottom-tabs";

function Content({
  children,
  withBottomNav = false,
}: {
  children: ReactNode;
  withBottomNav?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        withBottomNav && BOTTOM_NAV_CONTENT_SPACER,
        withBottomNav && "md:pb-0"
      )}
    >
      {children}
    </div>
  );
}

function NavBar({ children }: { children: ReactNode }) {
  return <BottomNavShell>{children}</BottomNavShell>;
}

// ---- 구직자 ----------------------------------------------------------------
export function SeekerNav({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { isKeyboardOpen } = useMobileKeyboardState();
  // 내 정보 하위 페이지(신고 내역·예정된 면접·차단 목록·계정 설정)도 하단 탭을
  // 유지한다 → /seeker/me 및 그 하위 경로 전체에서 노출.
  // 수다방도 마찬가지로 하위 전체(게시판·상세·수집 글 상세·글쓰기)에서 켠다 — 정확
  // 일치였을 때 상세로 들어가는 순간 탭바가 사라져 모바일에서 되돌아갈 길이 없었다.
  // 알림(/seeker/notifications)도 헤더 종 아이콘으로만 닿는 막다른 페이지라 함께 켠다.
  // 채팅은 목록(/seeker/chats)만 탭바를 켠다 — 상세(/seeker/chats/[id])는 카카오톡식
  // 풀스크린 채팅방이라 탭바도, Content의 하단 스페이서도 자리를 차지하면 안 된다.
  const showNav =
    path === "/seeker" ||
    path === "/seeker/attendance" ||
    path === "/seeker/chats" ||
    path === "/seeker/notifications" ||
    path.startsWith("/seeker/community") ||
    path === "/seeker/me" ||
    path.startsWith("/seeker/me/");
  return (
    <>
      <Content withBottomNav={showNav && !isKeyboardOpen}>{children}</Content>
      {showNav && !isKeyboardOpen ? <MobileTabBar homeHref="/seeker" /> : null}
    </>
  );
}

// ---- 구인자 ----------------------------------------------------------------
export function EmployerNav({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { accountStatus, isPending } = useOpAuth();
  const isRegistrationDisabled = isPending || accountStatus === "suspended";
  // 하단 탭은 구인자 주요 라우트에서 항상 노출한다(승인 상태와 무관).
  // 광고 안내·프로모션·성과 분석은 대시보드 퀵링크로만 닿는 하위 페이지지만, 하단 탭이
  // 사라지면 모바일에서 되돌아갈 길이 없어 함께 노출한다("내 공고" 활성 유지).
  // 광고 안내는 이 목록에서 빠져 있어 실제로 그 막다른 길이 났었다.
  const showNav =
    path === "/employer" ||
    path === "/employer/new" ||
    path === "/employer/me" ||
    path.startsWith("/employer/ad-guide") ||
    path.startsWith("/employer/attendance") ||
    path.startsWith("/employer/promotions") ||
    path.startsWith("/employer/analytics") ||
    path.startsWith("/employer/settings");
  let value = "postings";
  if (path === "/employer/me") {
    value = "business";
  } else if (path.startsWith("/employer/settings")) {
    value = "settings";
  } else if (path === "/employer/new") {
    value = "post";
  }
  const go = (v: string) => {
    if (v === "post") {
      if (isRegistrationDisabled) {
        return;
      }
      router.push("/employer/new");
    } else if (v === "settings") {
      router.push("/employer/settings" as Route);
    } else if (v === "business") {
      router.push("/employer/me");
    } else if (v === "me") {
      // 개인 계정은 role 공용 페이지(/seeker/me)를 재사용한다. 라우트
      // 세그먼트가 달라 SeekerNav 셸로 전환되는 것은 의도된 동작이다.
      router.push("/seeker/me");
    } else {
      router.push("/employer");
    }
  };
  return (
    <>
      <Content withBottomNav={showNav}>{children}</Content>
      {showNav ? (
        <NavBar>
          <BottomNav
            items={[
              { value: "postings", label: "내 공고", icon: ClipboardListIcon },
              {
                value: "business",
                label: "업체 정보",
                icon: StoreIcon,
                onboardingTarget: COACHMARK_TARGETS.employerBusiness,
              },
              {
                disabled: isRegistrationDisabled,
                value: "post",
                label: "공고 등록",
                icon: PlusIcon,
                onboardingTarget: COACHMARK_TARGETS.employerPost,
              },
              { value: "settings", label: "조직 설정", icon: ShieldIcon },
              { value: "me", label: "내 정보", icon: UserIcon },
            ]}
            onChange={go}
            value={value}
          />
        </NavBar>
      ) : null}
    </>
  );
}

// ---- 운영자 콘솔 -----------------------------------------------------------
const MOD_DETAIL_RE = /^\/moderator\/(?:queue|reports|users)\/[^/]+/;

export function ModeratorShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const previousPath = useRef(path);
  const {
    bulkAction,
    clearSelection,
    isBulkApplying,
    openReports,
    queue,
    selected,
    toast,
    warnedUsers,
  } = useMod();

  useEffect(() => {
    if (previousPath.current === path) {
      return;
    }

    previousPath.current = path;
    clearSelection();
  }, [clearSelection, path]);

  const isDetail = MOD_DETAIL_RE.test(path);
  if (isDetail) {
    return (
      <div
        className={cn(
          "mx-auto flex min-h-0 w-full flex-1 flex-col",
          APP_CONTENT_WIDTH
        )}
      >
        <Content>{children}</Content>
      </div>
    );
  }

  // 하단 탭은 검수·신고·사용자·광고 상품 4개만 노출하고, 나머지 목적지(업소 승인·팀 합류
  // 승인·결제 관리·게시물·고객센터·금칙어)는 "더보기" 시트로 접는다 → 그 경로에선 "more" 활성.
  let tab = "queue";
  if (path.startsWith("/moderator/reports")) {
    tab = "reports";
  } else if (path.startsWith("/moderator/users")) {
    tab = "users";
  } else if (path.startsWith("/moderator/comments")) {
    tab = "reviews";
  } else if (path.startsWith("/moderator/home-slots")) {
    tab = "adProducts";
  } else if (
    path.startsWith("/moderator/activity") ||
    path.startsWith("/moderator/points") ||
    path.startsWith("/moderator/monthly-blogs") ||
    path.startsWith("/moderator/team-invites") ||
    path.startsWith("/moderator/messages") ||
    path.startsWith("/moderator/home-status") ||
    path.startsWith("/moderator/content") ||
    path.startsWith("/moderator/support") ||
    path.startsWith("/moderator/banned-words")
  ) {
    tab = "more";
  }
  let bulkScope: "queue" | "reports" | "users" = "queue";
  if (tab === "reports") {
    bulkScope = "reports";
  } else if (tab === "users") {
    bulkScope = "users";
  }
  const showActionBar = selected.length > 0;

  return (
    <>
      <div
        className={cn(
          "mx-auto flex min-h-0 w-full flex-1 flex-col",
          APP_CONTENT_WIDTH
        )}
      >
        {/* 운영 홈(/moderator)은 자기 요약이 있고, 사이트 정보는 검수·신고와 상관없어 뺀다 */}
        {path === "/moderator" || path === "/moderator/site-settings" ? null : (
          <ConsoleTop
            counts={{
              queue: queue.length,
              reports: openReports,
              warned: warnedUsers,
            }}
          />
        )}
        <Content withBottomNav>{children}</Content>
        {showActionBar ? (
          <div className="max-md:fixed max-md:inset-x-0 max-md:bottom-(--op-bottom-nav-clear) max-md:z-30 md:sticky md:bottom-6 md:z-30">
            <QueueActionBar
              count={selected.length}
              isApplying={isBulkApplying}
              onAction={bulkAction}
              onClearSelection={clearSelection}
              scope={bulkScope}
            />
          </div>
        ) : null}
      </div>
      <NavBar>
        {/* 운영 홈·글 관리·회원·신고·더보기 */}
        <OperatorBottomTabs />
      </NavBar>
      {toast ? <ConsoleToast message={toast} /> : null}
    </>
  );
}

// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/auth-client-provider.tsx (설명 주석 없음)
import { useQuery } from "@/screens/operator/shims/react-query";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { authClient } from "@/screens/operator/shims/auth-client";
import {
  readGuestFromCookieString,
  readGuestGenderFromCookieString,
} from "@/screens/operator/console/web/lib/op/guest";
import { orpc } from "@/screens/operator/shims/orpc";
import { WarningRestrictionGuard } from "@/screens/operator/console/web/components/op/warning-restriction-guard";

type OpRole = "job_seeker" | "employer" | "admin" | "legal_advisor" | null;
type OpAccountStatus = "active" | "warned" | "suspended" | null;

interface OpAuthValue {
  accountSanctionCreatedAt: string | null;
  accountSanctionReason: string | null;
  accountStatus: OpAccountStatus;
  canAccessCommunity: boolean;
  guestGender: "female" | "male" | null;
  isAuthenticated: boolean;
  isGuest: boolean;
  isPending: boolean;
  role: OpRole;
  user: { id: string; email: string; name: string } | null;
  warningRestrictionUntil: string | null;
}

const OpAuthContext = createContext<OpAuthValue | null>(null);

export function AuthClientProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const session = authClient.useSession();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Better Auth는 브라우저 캐시에 세션이 있으면 hydration 첫 렌더부터 사용자가
  // 보일 수 있다. 서버는 그 캐시를 볼 수 없어 비로그인 HTML을 만들기 때문에,
  // 인증에 따라 알림 벨·채팅 배지·역할 버튼의 태그와 순서가 달라졌다. 마운트 전에는
  // 서버와 동일한 비로그인 스냅샷을 유지하고, hydration이 끝난 뒤 실제 세션을 반영한다.
  const isAuthenticated = mounted && Boolean(session.data?.user);
  const mineQuery = useQuery({
    ...orpc.op.onboarding.getMine.queryOptions(),
    enabled: isAuthenticated,
  });

  const isGuest =
    mounted && !isAuthenticated && readGuestFromCookieString(document.cookie);
  const guestGender = isGuest
    ? readGuestGenderFromCookieString(document.cookie)
    : null;

  // 여성 인증 게스트는 회원 수다방(/seeker/community)에 들어올 수 있다. 여기 판정은
  // 버튼·안내를 고르기 위한 UI 편의일 뿐이다 — 서명·만료·gid까지 보는 최종 강제는
  // 미들웨어(resolve-gate)와 서버(resolveCommunityActor)가 한다.
  const isCommunityGuest = isGuest && guestGender !== null;

  const community = mineQuery.data?.community;
  const value: OpAuthValue = {
    user:
      mounted && session.data?.user
        ? {
            id: session.data.user.id,
            email: session.data.user.email,
            name: session.data.user.name,
          }
        : null,
    role: (mineQuery.data?.opProfile?.role ?? null) as OpRole,
    accountStatus: (mineQuery.data?.opProfile?.status ??
      null) as OpAccountStatus,
    warningRestrictionUntil: mineQuery.data?.opProfile
      ?.warningRestrictionUntil
      ? new Date(
          mineQuery.data.opProfile.warningRestrictionUntil
        ).toISOString()
      : null,
    accountSanctionReason: mineQuery.data?.accountSanction?.reason ?? null,
    // 제재 시각. oRPC RPC 직렬화는 Date를 보존하지만(문자열로 올 수도 있어)
    // new Date(...)로 감싸 ISO 문자열로 정규화한다. 경고 배너 닫음 상태를
    // 제재 시각별로 분리 저장해, 새 경고가 오면(시각이 바뀌면) 다시 뜨게 하는 데 쓴다.
    accountSanctionCreatedAt: mineQuery.data?.accountSanction?.createdAt
      ? new Date(mineQuery.data.accountSanction.createdAt).toISOString()
      : null,
    canAccessCommunity: isAuthenticated
      ? (community?.canAccess ?? false)
      : isCommunityGuest,
    isAuthenticated,
    isGuest,
    guestGender,
    // 마운트 전에는 서버와 같은 "아직 모른다"(pending) 상태로 고정한다 — 위
    // isAuthenticated와 같은 이유다. 세션 캐시가 있는 브라우저는 첫 렌더부터
    // isPending이 false가 되는데, 서버는 true로 그리므로 이 값으로 태그가 갈리는
    // 화면(/employer/new 내비의 span↔a)에서 hydration 불일치가 났다.
    isPending:
      !mounted || session.isPending || (isAuthenticated && mineQuery.isLoading),
  };

  return (
    <OpAuthContext.Provider value={value}>
      <WarningRestrictionGuard
        role={value.role}
        until={value.warningRestrictionUntil}
      >
        {children}
      </WarningRestrictionGuard>
    </OpAuthContext.Provider>
  );
}

export function useOpAuth(): OpAuthValue {
  const value = useContext(OpAuthContext);
  if (!value) {
    throw new Error("useOpAuth must be used within AuthClientProvider");
  }
  return value;
}

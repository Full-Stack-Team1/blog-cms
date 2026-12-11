import { operatorId, operatorName } from "@/utils/operator";

// 블로그 로그인(GET /api/me, 개발 중엔 로컬 로그인)의
// 운영자 계정을 그대로 세션으로 돌려준다. /moderator는 utils/operator.ts isOperator()로 이미 막혀 있어 역할은 항상 admin.
const session = () => ({
  session: { id: "blog" },
  user: { id: operatorId(), name: operatorName(), role: "admin" as const },
});

export const authClient = {
  getSession: async () => ({ data: session() }),
  // [원본] 원래 기능: 로그아웃. 블로그는 블로그 쪽 로그아웃을 쓴다.
  signOut: async () => undefined,
  useSession: () => ({ data: session(), error: null, isPending: false, refetch: async () => undefined }),
};

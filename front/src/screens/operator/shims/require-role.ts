import type { ManualKey } from "@/screens/operator/console/web/lib/op/manual";

// /moderator는 이미
// utils/operator.ts isOperator()로 막혀 있어(screens/operator/index.tsx) 항상 "admin"으로 답한다.
export const enforceModeratorAccess = () => undefined;
export const enforceManualAccess = (_key: ManualKey) => ({ role: "admin" as const });

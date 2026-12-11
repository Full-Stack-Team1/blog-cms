// 운영자 모드 (#128, docs/operator-design.md 2장): who may open /moderator and see the [운영자 모드] button.
// With the server: the signed-in account's role from GET /api/me is "admin". In vite dev with local sign-in
// (no server): only the local account signed in as 아이디 admin · 비밀번호 admin1234 (LOCAL_OPERATOR in local-auth.ts).
// The server's operator APIs check the role again (requireAdmin).
import { LOCAL_OPERATOR, localUser, usesLocalAuth } from "@/utils/local-auth";
import { signedIn } from "@/utils/server-data";

export const LOCAL_OPERATOR_ID = LOCAL_OPERATOR.loginId;

export function isOperator(): boolean {
  if (usesLocalAuth()) return localUser()?.operator === true;
  return signedIn()?.role === "admin";
}

/** The operator's name for the console header. */
export function operatorName(): string {
  if (usesLocalAuth()) return localUser()?.nickname ?? "운영자";
  const me = signedIn();
  return me?.nickname ?? me?.loginId ?? "운영자";
}

export function operatorId(): string {
  if (usesLocalAuth()) return localUser()?.loginId ?? LOCAL_OPERATOR_ID;
  return signedIn()?.id ?? "";
}

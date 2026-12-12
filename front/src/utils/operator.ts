// 운영자 모드 (#128, docs/operator-design.md 2장): who may open /moderator and see the [운영자 모드] button.
// With the server: the signed-in account's role from GET /api/me is "admin". In vite dev with local sign-in
// (no server): only the local account signed in as 아이디 admin · 비밀번호 admin1234 (LOCAL_OPERATOR in local-auth.ts).
// The server's operator APIs check the role again (requireAdmin).
import { LOCAL_OPERATOR, localUser, usesLocalAuth } from "@/utils/local-auth";
import { signedIn } from "@/utils/server-data";

export const LOCAL_OPERATOR_ID = LOCAL_OPERATOR.loginId;

/** 운영자 모드에 들어가는 사람: 운영자(admin)와 매니저(#477, 사용자 관리만). */
export function isOperator(): boolean {
  if (usesLocalAuth()) return localUser()?.operator === true;
  const me = signedIn();
  return me?.role === "admin" || me?.staff === "manager";
}

/** 운영 단계 (#477): admin = 넷 다, manager = 활동정지·해제만, user = 없음. */
export function staffLevel(): "admin" | "manager" | "user" {
  if (usesLocalAuth()) return localUser()?.operator === true ? "admin" : "user";
  const me = signedIn();
  if (me?.role === "admin") return "admin";
  return me?.staff === "manager" ? "manager" : "user";
}

/** 매니저가 볼 수 있는 운영자 화면: 사용자 관리(목록·상세)만. */
export const MANAGER_PATHS = ["/moderator/users"];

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

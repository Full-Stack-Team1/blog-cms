// 비밀번호 해시: bcrypt only (명세 (2)-필수1 — 다른 방식으로 바꾸지 않는다). No Workers imports, so it is unit-tested.
// bcryptjs is plain JavaScript, so it runs on Workers without native code.
// 규칙 예외: 이 부분 기존 개발규칙에는 "기술 스택은 아래 '확정 기술 스택'을 따른다"라고 적혀있는데 표에 bcrypt 라이브러리가 없고 명세 (2)-필수1의 bcrypt 해시를 Workers에서 돌리려면 순수 JS 라이브러리(bcryptjs)가 필요하기 때문에 예외처리하고 진행함
import bcrypt from "bcryptjs";

/**
 * bcrypt cost (2^cost rounds). Each +1 doubles the time; measured on Node v26 (#78): 7 ≈ 7ms, 8 ≈ 14ms, 10 ≈ 56ms per hash.
 * Workers Free allows 10ms CPU per request, so the number waits for the plan decision on #78 (Free + 7 or Paid + 10).
 */
export const BCRYPT_COST = 10;

/**
 * A hash of a random password nobody knows, made with BCRYPT_COST. Login compares against it when the email has no
 * password, so "no such account" takes as long as "wrong password" and the timing does not tell which emails exist.
 * Remake it when BCRYPT_COST changes (a test checks they match).
 */
export const DUMMY_HASH = "$2b$10$e4ynO.Ic8Pl4ptJRgnqJ8ODwIQK1TWKJ9j35gRfCt3lhhUxl.Nxza";

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_COST);
}

/** True only for the right password. A missing hash (Google-only account, no account) is still compared, then fails. */
export function checkPassword(password: string, hash: string | null | undefined): boolean {
  const matches = bcrypt.compareSync(password, hash ?? DUMMY_HASH);
  return matches && hash != null;
}

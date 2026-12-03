// 비밀번호 해시: bcrypt only (명세 (2)-필수1 — 다른 방식으로 바꾸지 않는다). No Workers imports, so it is unit-tested.
// bcryptjs is plain JavaScript, so it runs on Workers without native code.
// 규칙 예외: 이 부분 기존 개발규칙에는 "기술 스택은 아래 '확정 기술 스택'을 따른다"라고 적혀있는데 표에 bcrypt 라이브러리가 없고 명세 (2)-필수1의 bcrypt 해시를 Workers에서 돌리려면 순수 JS 라이브러리(bcryptjs)가 필요하기 때문에 예외처리하고 진행함
import bcrypt from "bcryptjs";

/**
 * bcrypt cost (2^cost rounds). Each +1 doubles the time; measured on Node v26 (#78): 7 ≈ 7ms, 8 ≈ 14ms, 10 ≈ 56ms per hash.
 * 7 because Workers Free allows 10ms CPU per request; that is below the usual minimum of 10, so it goes up to 10
 * when the team moves to the Paid plan (팀장 결정 2026-12-03, #78). Accounts then move up at their next login (needsRehash).
 */
export const BCRYPT_COST = 7;

/**
 * A hash of a random password nobody knows, made with BCRYPT_COST. Login compares against it when the email has no
 * password, so "no such account" takes as long as "wrong password" and the timing does not tell which emails exist.
 * Remake it when BCRYPT_COST changes (a test checks they match).
 */
export const DUMMY_HASH = "$2b$07$jvclYzUspiAVJgb7OnUXs.k6PbKYIjK2h0ucykiYOwlcBx6Yp.PlO";

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_COST);
}

/** True only for the right password. A missing hash (Google-only account, no account) is still compared, then fails. */
export function checkPassword(password: string, hash: string | null | undefined): boolean {
  const matches = bcrypt.compareSync(password, hash ?? DUMMY_HASH);
  return matches && hash != null;
}

/**
 * True when a stored hash was made with a lower cost than BCRYPT_COST, so login should save a new one.
 * Only lower: a higher cost is already stronger. Rehashing doubles that one login's CPU, which only happens after
 * the cost goes up (on the Paid plan).
 */
export function needsRehash(hash: string): boolean {
  try {
    return bcrypt.getRounds(hash) < BCRYPT_COST;
  } catch {
    return false;
  }
}

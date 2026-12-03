// 비밀번호 bcrypt 해시 (명세 (2)-필수1).
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { BCRYPT_COST, DUMMY_HASH, checkPassword, hashPassword, needsRehash } from "../src/routes/auth-password";

describe("bcrypt 해시", () => {
  it("원문이 아닌 bcrypt 해시($2b$, 정한 cost)를 만든다", () => {
    const hash = hashPassword("password1");
    expect(hash).not.toContain("password1");
    expect(hash).toMatch(/^\$2b\$\d{2}\$/);
    expect(bcrypt.getRounds(hash)).toBe(BCRYPT_COST);
  });

  it("같은 비밀번호도 해시가 매번 다르다(솔트)", () => {
    expect(hashPassword("password1")).not.toBe(hashPassword("password1"));
  });

  it("맞는 비밀번호만 통과", () => {
    const hash = hashPassword("password1");
    expect(checkPassword("password1", hash)).toBe(true);
    expect(checkPassword("password2", hash)).toBe(false);
    expect(checkPassword("PASSWORD1", hash)).toBe(false);
  });

  it("해시가 없으면(없는 계정·Google 전용) 어떤 비밀번호도 실패", () => {
    expect(checkPassword("password1", null)).toBe(false);
    expect(checkPassword("password1", undefined)).toBe(false);
  });

  it("시간 맞추기용 가짜 해시는 진짜 계정과 같은 cost여야 한다", () => {
    expect(bcrypt.getRounds(DUMMY_HASH)).toBe(BCRYPT_COST);
  });

  it("무료 요금제 CPU 10ms 안에 들도록 cost는 7(유료 전환 때 10, #78 팀장 결정)", () => {
    expect(BCRYPT_COST).toBe(7);
  });
});

describe("cost 올리기(로그인 때 다시 해시)", () => {
  it("지금 cost보다 낮은 해시만 다시 해시한다", () => {
    expect(needsRehash(bcrypt.hashSync("password1", BCRYPT_COST - 1))).toBe(true);
    expect(needsRehash(hashPassword("password1"))).toBe(false);
    expect(needsRehash(bcrypt.hashSync("password1", BCRYPT_COST + 1))).toBe(false);
  });

  it("다시 만든 해시도 같은 비밀번호로 로그인된다", () => {
    const upgraded = hashPassword("password1");
    expect(checkPassword("password1", upgraded)).toBe(true);
    expect(bcrypt.getRounds(upgraded)).toBe(BCRYPT_COST);
  });

  it("해시 모양이 아니면 다시 해시하지 않는다(오류 없이 false)", () => {
    expect(needsRehash("not-a-hash")).toBe(false);
  });
});

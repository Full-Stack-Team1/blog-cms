// @vitest-environment jsdom
// 운영자 모드는 로컬 로그인에서 아이디 admin · 비밀번호 admin1234로 들어온 계정만 (utils/operator.ts).
import { beforeEach, describe, expect, it } from "vitest";
import { localSignIn, localSignUp } from "@/utils/local-auth";
import { isOperator } from "@/utils/operator";

describe("isOperator (로컬 로그인)", () => {
  beforeEach(() => localStorage.clear());

  it("admin · admin1234만 운영자", () => {
    localSignIn("admin", "admin1234");
    expect(isOperator()).toBe(true);
  });
  it("admin이어도 비밀번호가 다르면 아니다", () => {
    localSignIn("admin", "1234");
    expect(isOperator()).toBe(false);
  });
  it("다른 아이디나 회원가입으로는 안 된다", () => {
    localSignIn("hana-trip", "admin1234");
    expect(isOperator()).toBe(false);
    localSignUp({ nickname: "가짜", loginId: "admin", email: "a@example.com" });
    expect(isOperator()).toBe(false);
  });
});

describe("localSignOut", () => {
  it("로그아웃하면 운영자도 풀린다", async () => {
    const { localSignOut, localUser } = await import("@/utils/local-auth");
    localSignIn("admin", "admin1234");
    localSignOut();
    expect(localUser()).toBeNull();
    expect(isOperator()).toBe(false);
  });
});

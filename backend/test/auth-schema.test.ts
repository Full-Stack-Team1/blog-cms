// 회원가입·로그인 입력 검사 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import { EMAIL_MAX, LoginBody, PASSWORD_MAX_BYTES, PASSWORD_MIN, SignupBody } from "../src/routes/auth-schema";

const failedPaths = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return (error.extra?.fields as { path: string }[]).map((f) => f.path);
    throw error;
  }
  return [];
};

const signup = (body: unknown) => parseInput(SignupBody, body);
const login = (body: unknown) => parseInput(LoginBody, body);

describe("이메일", () => {
  it("앞뒤 공백을 지우고 소문자로 바꾼다", () => {
    expect(signup({ email: "  Hana@Example.COM ", password: "password1" }).email).toBe("hana@example.com");
    expect(login({ email: "HANA@example.com", password: "x" }).email).toBe("hana@example.com");
  });

  it("형식이 틀리거나 비었거나 글자가 아니면 400", () => {
    for (const email of ["", "   ", "hana", "hana@", "@example.com", "ha na@example.com", 123, null]) {
      expect(failedPaths(() => signup({ email, password: "password1" }))).toContain("email");
    }
  });

  it(`${EMAIL_MAX}자를 넘으면 400`, () => {
    const long = `${"a".repeat(EMAIL_MAX - "@example.com".length + 1)}@example.com`;
    expect(long).toHaveLength(EMAIL_MAX + 1);
    expect(failedPaths(() => signup({ email: long, password: "password1" }))).toContain("email");
  });
});

describe("비밀번호", () => {
  it(`가입은 ${PASSWORD_MIN}자 이상: 7자 400, 8자 통과`, () => {
    expect(failedPaths(() => signup({ email: "a@b.co", password: "a".repeat(PASSWORD_MIN - 1) }))).toEqual(["password"]);
    expect(signup({ email: "a@b.co", password: "a".repeat(PASSWORD_MIN) }).password).toBe("a".repeat(PASSWORD_MIN));
  });

  it(`${PASSWORD_MAX_BYTES}바이트까지: 72바이트 통과, 73바이트 400(한글은 3바이트)`, () => {
    expect(signup({ email: "a@b.co", password: "a".repeat(PASSWORD_MAX_BYTES) }).password).toHaveLength(PASSWORD_MAX_BYTES);
    expect(failedPaths(() => signup({ email: "a@b.co", password: "a".repeat(PASSWORD_MAX_BYTES + 1) }))).toEqual(["password"]);
    expect(signup({ email: "a@b.co", password: "가".repeat(24) }).password).toHaveLength(24);
    expect(failedPaths(() => signup({ email: "a@b.co", password: "가".repeat(24) + "a" }))).toEqual(["password"]);
  });

  it("공백도 비밀번호 글자로 그대로 둔다", () => {
    expect(signup({ email: "a@b.co", password: "  pass word  " }).password).toBe("  pass word  ");
  });

  it("로그인은 8자 규칙을 걸지 않는다(짧아도 401로 같은 답), 빈 값만 400", () => {
    expect(login({ email: "a@b.co", password: "short" }).password).toBe("short");
    expect(failedPaths(() => login({ email: "a@b.co", password: "" }))).toEqual(["password"]);
  });
});

describe("본문 모양", () => {
  it("모르는 칸(role 등)을 보내면 400 — 역할은 요청으로 정할 수 없다", () => {
    expect(failedPaths(() => signup({ email: "a@b.co", password: "password1", role: "admin" }))).toEqual([""]);
  });

  it("칸이 없으면 400", () => {
    expect(failedPaths(() => signup({}))).toEqual(["email", "password"]);
    expect(failedPaths(() => login(null))).toEqual([""]);
  });
});

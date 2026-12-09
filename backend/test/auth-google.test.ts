// Google 로그인 규칙 (명세 (2)-필수1, button_action.md 9절).
import { describe, expect, it } from "vitest";
import {
  CALLBACK_PATH, EmailAccountExists, STATE_COOKIE, authUrl, callbackUrl, loginErrorPath, nicknameFrom, readGoogleAccount, readStateCookie, safeNext, sameState, stateCookie,
} from "../src/routes/auth-google";

describe("돌아갈 주소", () => {
  it("사이트 안 주소만, 나머지는 /", () => {
    expect(safeNext("/blog/a?x=1")).toBe("/blog/a?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", undefined, ["/a"]]) expect(safeNext(bad)).toBe("/");
  });
});

describe("콜백 주소", () => {
  it("로컬은 http, 운영은 https", () => {
    expect(callbackUrl("127.0.0.1:8794")).toBe(`http://127.0.0.1:8794${CALLBACK_PATH}`);
    expect(callbackUrl("localhost:5173")).toBe(`http://localhost:5173${CALLBACK_PATH}`);
    expect(callbackUrl("blog-cms.example.workers.dev")).toBe(`https://blog-cms.example.workers.dev${CALLBACK_PATH}`);
  });
  it("인가 주소에 client_id·redirect_uri·state·scope", () => {
    const url = new URL(authUrl("cid", "https://x/cb", "st"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "cid", redirect_uri: "https://x/cb", state: "st", response_type: "code", scope: "openid email profile" });
  });
});

describe("state 쿠키", () => {
  it("만든 값을 그대로 읽는다", () => {
    const header = stateCookie("abc", "/blog/a?x=1").split(";")[0];
    expect(readStateCookie(`other=1; ${header}`)).toEqual({ state: "abc", next: "/blog/a?x=1" });
  });
  it("콜백 경로에만, HttpOnly", () => {
    expect(stateCookie("a", "/")).toContain(`Path=${CALLBACK_PATH}`);
    expect(stateCookie("a", "/")).toContain("HttpOnly");
  });
  it("없거나 깨진 쿠키는 null, 바깥 next는 /", () => {
    expect(readStateCookie(undefined)).toBeNull();
    expect(readStateCookie(`${STATE_COOKIE}=%E0`)).toBeNull();
    expect(readStateCookie(`${STATE_COOKIE}=nobar`)).toBeNull();
    expect(readStateCookie(`${STATE_COOKIE}=${encodeURIComponent("s|//evil.com")}`)).toEqual({ state: "s", next: "/" });
  });
  it("state 비교", () => {
    expect(sameState("abc", "abc")).toBe(true);
    expect(sameState("abc", "abd")).toBe(false);
    expect(sameState("abc", "ab")).toBe(false);
  });
});

describe("Google 계정 정보", () => {
  it("확인된 이메일만, 소문자로", () => {
    expect(readGoogleAccount({ sub: "1", email: " A@X.com ", email_verified: true, name: "홍길동" })).toEqual({ sub: "1", email: "a@x.com", name: "홍길동" });
    expect(readGoogleAccount({ sub: "1", email: "a@x.com", email_verified: false })).toBeNull();
    expect(readGoogleAccount({ email: "a@x.com", email_verified: true })).toBeNull();
    expect(readGoogleAccount(null)).toBeNull();
  });
  it("닉네임은 2~10자, 짧으면 null", () => {
    expect(nicknameFrom("홍길동")).toBe("홍길동");
    expect(nicknameFrom("가나다라마바사아자차카")).toBe("가나다라마바사아자차");
    expect(nicknameFrom("A")).toBeNull();
    expect(nicknameFrom(null)).toBeNull();
  });
});

describe("같은 이메일 계정", () => {
  it("자동으로 연결하지 않고 /login?error=exists로 보낸다", () => {
    expect(new EmailAccountExists()).toBeInstanceOf(Error);
    expect(loginErrorPath("exists")).toBe("/login?error=exists");
  });
});

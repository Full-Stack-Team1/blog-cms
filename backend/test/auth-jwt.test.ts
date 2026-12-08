// 로그인 JWT 서명·확인과 쿠키 (명세 (2)-필수1, button_action.md 0절 "로그인").
import { describe, expect, it } from "vitest";
import {
  SECRET_MIN_LENGTH, SESSION_COOKIE, clearedSessionCookie, SESSION_SECONDS, readCookie, sessionCookie, sessionFromCookie, signSession, usableSecret,
  verifySession,
} from "../src/routes/auth-jwt";

const SECRET = "test-secret-0123456789-abcdefghijklmnop";
const NOW = 1_800_000_000;
const user = { userId: "3f2b8c1e-9d4a-4b6e-8f00-123456789abc", role: "user" as const };

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const parts = (token: string) => token.split(".") as [string, string, string];

describe("서명·확인", () => {
  it("만든 토큰을 같은 키로 읽으면 사용자 id·역할이 나온다", async () => {
    const token = await signSession(user, SECRET, NOW);
    expect(await verifySession(token, SECRET, NOW + 1)).toEqual(user);
    expect(await verifySession(await signSession({ ...user, role: "admin" }, SECRET, NOW), SECRET, NOW)).toEqual({ ...user, role: "admin" });
  });

  it("7일 지나면 만료(직전까지는 된다)", async () => {
    const token = await signSession(user, SECRET, NOW);
    expect(await verifySession(token, SECRET, NOW + SESSION_SECONDS - 1)).toEqual(user);
    expect(await verifySession(token, SECRET, NOW + SESSION_SECONDS)).toBeNull();
  });

  it("다른 키로 서명한 토큰은 거절", async () => {
    const token = await signSession(user, `${SECRET}-other`, NOW);
    expect(await verifySession(token, SECRET, NOW)).toBeNull();
  });

  it("내용을 바꾸면(관리자로 올리기, 다른 사람 id) 서명이 안 맞아 거절", async () => {
    const [head, body, sig] = parts(await signSession(user, SECRET, NOW));
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    expect(await verifySession(`${head}.${b64({ ...payload, role: "admin" })}.${sig}`, SECRET, NOW)).toBeNull();
    expect(await verifySession(`${head}.${b64({ ...payload, sub: "someone-else" })}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it("서명의 어느 글자를 바꿔도 거절(마지막 글자의 남는 비트만 바꾼 것 포함)", async () => {
    const token = await signSession(user, SECRET, NOW);
    const [head, body, sig] = parts(token);
    const swap = (c: string) => (c === "A" ? "B" : "A");
    for (const at of [0, Math.floor(sig.length / 2), sig.length - 1]) {
      const changed = sig.slice(0, at) + swap(sig[at]!) + sig.slice(at + 1);
      expect(await verifySession(`${head}.${body}.${changed}`, SECRET, NOW)).toBeNull();
    }
    // Same bytes, other spelling: flip only the spare low bits of the last character.
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alphabet.indexOf(sig.at(-1)!);
    const sameBytes = sig.slice(0, -1) + alphabet[last ^ 1];
    expect(Buffer.from(sameBytes, "base64url")).toEqual(Buffer.from(sig, "base64url"));
    expect(await verifySession(`${head}.${body}.${sameBytes}`, SECRET, NOW)).toBeNull();
  });

  it("서명 없는 alg:none 토큰은 거절", async () => {
    const [, body] = parts(await signSession(user, SECRET, NOW));
    expect(await verifySession(`${b64({ alg: "none", typ: "JWT" })}.${body}.`, SECRET, NOW)).toBeNull();
  });

  it("모양이 틀린 값은 오류 없이 거절", async () => {
    for (const bad of ["", "abc", "a.b", "a.b.c.d", "!!.??.**", "e30.e30.e30"]) expect(await verifySession(bad, SECRET, NOW)).toBeNull();
  });

  it("키가 너무 짧으면 서명하지 않는다(설정 오류)", async () => {
    await expect(signSession(user, "x".repeat(SECRET_MIN_LENGTH - 1), NOW)).rejects.toThrow(/JWT_SECRET/);
  });
});

describe("쿠키", () => {
  it("HttpOnly·Secure·SameSite=Lax·Path=/·7일", () => {
    const cookie = sessionCookie("t.o.k");
    expect(cookie.startsWith(`${SESSION_COOKIE}=t.o.k;`)).toBe(true);
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", `Max-Age=${SESSION_SECONDS}`]) expect(cookie).toContain(part);
  });

  it("로그아웃 쿠키는 같은 이름·경로·속성에 빈 값과 Max-Age=0이라 브라우저가 지운다", () => {
    const cleared = clearedSessionCookie();
    expect(cleared).toBe(`${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`);
    const flags = (cookie: string) => cookie.split("; ").slice(1).filter((part) => !part.startsWith("Max-Age="));
    expect(flags(cleared)).toEqual(flags(sessionCookie("t.o.k")));
  });

  it("Cookie 헤더에서 이름이 정확히 같은 것만 꺼낸다", () => {
    expect(readCookie("a=1; session=t.o.k; b=2", SESSION_COOKIE)).toBe("t.o.k");
    expect(readCookie("my_session=x; session2=y", SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(undefined, SESSION_COOKIE)).toBeUndefined();
    expect(readCookie("", SESSION_COOKIE)).toBeUndefined();
  });
});

describe("로그인 미들웨어가 쓰는 키·쿠키 확인", () => {
  it("키는 32자 이상 문자열일 때만 쓴다(없음·짧음·문자열 아님은 null)", () => {
    expect(usableSecret(SECRET)).toBe(SECRET);
    expect(usableSecret("x".repeat(SECRET_MIN_LENGTH))).toBe("x".repeat(SECRET_MIN_LENGTH));
    for (const bad of [undefined, null, "", "x".repeat(SECRET_MIN_LENGTH - 1), 123]) expect(usableSecret(bad)).toBeNull();
  });

  it("맞는 쿠키면 사용자, 쿠키가 없거나 틀리면 null", async () => {
    const token = await signSession(user, SECRET, NOW);
    expect(await sessionFromCookie(`a=1; ${SESSION_COOKIE}=${token}`, SECRET, NOW)).toEqual(user);
    expect(await sessionFromCookie(undefined, SECRET, NOW)).toBeNull();
    expect(await sessionFromCookie(`${SESSION_COOKIE}=x.y.z`, SECRET, NOW)).toBeNull();
  });

  it("키가 없으면 쿠키가 있어도 오류 없이 비로그인(null) — 모든 API가 500이 되지 않게", async () => {
    const token = await signSession(user, SECRET, NOW);
    await expect(sessionFromCookie(`${SESSION_COOKIE}=${token}`, null, NOW)).resolves.toBeNull();
  });
});

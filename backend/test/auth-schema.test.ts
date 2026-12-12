// 회원가입·로그인 입력 검사 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절, #107 아이디·닉네임).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  EMAIL_MAX,
  LOGIN_ID_MAX,
  LOGIN_ID_MIN,
  LoginBody,
  NICKNAME_MAX,
  NICKNAME_MIN,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN,
  PatchMeBody,
  SignupBody,
  loginColumn,
  meFromRow,
} from "../src/routes/auth-schema";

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
/** A sign-up body that passes; each test changes one box. */
const ok = { nickname: "하나", loginId: "hana", email: "a@b.co", password: "password1" };

describe("이메일", () => {
  it("앞뒤 공백을 지우고 소문자로 바꾼다", () => {
    expect(signup({ ...ok, email: "  Hana@Example.COM " }).email).toBe("hana@example.com");
  });

  it("형식이 틀리거나 비었거나 글자가 아니면 400", () => {
    for (const email of ["", "   ", "hana", "hana@", "@example.com", "ha na@example.com", 123, null]) {
      expect(failedPaths(() => signup({ ...ok, email }))).toContain("email");
    }
  });

  it(`${EMAIL_MAX}자를 넘으면 400`, () => {
    const long = `${"a".repeat(EMAIL_MAX - "@example.com".length + 1)}@example.com`;
    expect(long).toHaveLength(EMAIL_MAX + 1);
    expect(failedPaths(() => signup({ ...ok, email: long }))).toContain("email");
  });
});

describe("아이디", () => {
  it(`${LOGIN_ID_MIN}~${LOGIN_ID_MAX}자: 2자·31자 400, 3자·30자 통과`, () => {
    expect(failedPaths(() => signup({ ...ok, loginId: "a".repeat(LOGIN_ID_MIN - 1) }))).toEqual(["loginId"]);
    expect(failedPaths(() => signup({ ...ok, loginId: "a".repeat(LOGIN_ID_MAX + 1) }))).toEqual(["loginId"]);
    expect(signup({ ...ok, loginId: "a".repeat(LOGIN_ID_MIN) }).loginId).toHaveLength(LOGIN_ID_MIN);
    expect(signup({ ...ok, loginId: "a".repeat(LOGIN_ID_MAX) }).loginId).toHaveLength(LOGIN_ID_MAX);
  });

  it("앞뒤 공백을 지우고 소문자로 바꾼 뒤 길이를 잰다", () => {
    expect(signup({ ...ok, loginId: "  A.b_c-1 " }).loginId).toBe("a.b_c-1");
    expect(failedPaths(() => signup({ ...ok, loginId: " ab " }))).toEqual(["loginId"]);
  });

  it("영문·숫자·_·.·-만: @·한글·공백·다른 기호는 400", () => {
    for (const loginId of ["a@b", "하나둘", "ha na", "hana!", "hana+1", "", 123, null]) {
      // "" breaks both the length and the shape rule, so the same box can come back twice.
      expect(new Set(failedPaths(() => signup({ ...ok, loginId })))).toEqual(new Set(["loginId"]));
    }
  });
});

describe("닉네임", () => {
  it(`${NICKNAME_MIN}~${NICKNAME_MAX}자: 1자·11자 400, 2자·10자 통과`, () => {
    expect(failedPaths(() => signup({ ...ok, nickname: "가" }))).toEqual(["nickname"]);
    expect(failedPaths(() => signup({ ...ok, nickname: "가".repeat(NICKNAME_MAX + 1) }))).toEqual(["nickname"]);
    expect(signup({ ...ok, nickname: "가".repeat(NICKNAME_MIN) }).nickname).toBe("가".repeat(NICKNAME_MIN));
    expect(signup({ ...ok, nickname: "가".repeat(NICKNAME_MAX) }).nickname).toHaveLength(NICKNAME_MAX);
  });

  it("앞뒤 공백은 지우고 잰다(가운데 공백은 그대로), 대소문자는 그대로", () => {
    expect(signup({ ...ok, nickname: "  Ha Na  " }).nickname).toBe("Ha Na");
    expect(failedPaths(() => signup({ ...ok, nickname: "  가  " }))).toEqual(["nickname"]);
  });

  it("글자가 아니면 400", () => {
    expect(failedPaths(() => signup({ ...ok, nickname: 12 }))).toEqual(["nickname"]);
  });

  it("이모지는 DB(length())처럼 한 글자로 센다: 1개 400, 2개·10개 통과, 11개 400", () => {
    expect(failedPaths(() => signup({ ...ok, nickname: "😀" }))).toEqual(["nickname"]);
    expect(signup({ ...ok, nickname: "😀😀" }).nickname).toBe("😀😀");
    expect(signup({ ...ok, nickname: "가😀" }).nickname).toBe("가😀");
    expect(signup({ ...ok, nickname: "😀".repeat(NICKNAME_MAX) }).nickname).toBe("😀".repeat(NICKNAME_MAX));
    expect(failedPaths(() => signup({ ...ok, nickname: "😀".repeat(NICKNAME_MAX + 1) }))).toEqual(["nickname"]);
  });
});

describe("비밀번호", () => {
  it(`가입은 ${PASSWORD_MIN}자 이상: 7자 400, 8자 통과`, () => {
    expect(failedPaths(() => signup({ ...ok, password: "a".repeat(PASSWORD_MIN - 1) }))).toEqual(["password"]);
    expect(signup({ ...ok, password: "a".repeat(PASSWORD_MIN) }).password).toBe("a".repeat(PASSWORD_MIN));
  });

  it(`${PASSWORD_MAX_BYTES}바이트까지: 72바이트 통과, 73바이트 400(한글은 3바이트)`, () => {
    expect(signup({ ...ok, password: "a".repeat(PASSWORD_MAX_BYTES) }).password).toHaveLength(PASSWORD_MAX_BYTES);
    expect(failedPaths(() => signup({ ...ok, password: "a".repeat(PASSWORD_MAX_BYTES + 1) }))).toEqual(["password"]);
    expect(signup({ ...ok, password: "가".repeat(24) }).password).toHaveLength(24);
    expect(failedPaths(() => signup({ ...ok, password: "가".repeat(24) + "a" }))).toEqual(["password"]);
  });

  it("공백도 비밀번호 글자로 그대로 둔다", () => {
    expect(signup({ ...ok, password: "  pass word  " }).password).toBe("  pass word  ");
  });

  it("로그인은 8자 규칙을 걸지 않는다(짧아도 401로 같은 답), 빈 값만 400", () => {
    expect(login({ loginId: "hana", password: "short" }).password).toBe("short");
    expect(failedPaths(() => login({ loginId: "hana", password: "" }))).toEqual(["password"]);
  });
});

describe("로그인 아이디(이메일) 한 칸", () => {
  it("앞뒤 공백을 지우고 소문자로 바꾼다", () => {
    expect(login({ loginId: "  HANA ", password: "x" }).loginId).toBe("hana");
    expect(login({ loginId: " Hana@Example.com", password: "x" }).loginId).toBe("hana@example.com");
  });

  it("@가 있으면 이메일 칸, 없으면 아이디 칸에서 찾는다", () => {
    expect(loginColumn("hana@example.com")).toBe("email");
    expect(loginColumn("hana")).toBe("login_id");
    expect(loginColumn("a.b_c-1")).toBe("login_id");
  });

  it("모양은 검사하지 않는다(틀린 값도 없는 계정과 같은 401), 비었거나 너무 길면 400", () => {
    expect(login({ loginId: "하나!", password: "x" }).loginId).toBe("하나!");
    expect(failedPaths(() => login({ loginId: "   ", password: "x" }))).toEqual(["loginId"]);
    expect(failedPaths(() => login({ loginId: "a".repeat(EMAIL_MAX + 1), password: "x" }))).toEqual(["loginId"]);
  });

  it("예전 필드 이름 email로 보내면 400", () => {
    const paths = failedPaths(() => login({ email: "a@b.co", password: "x" }));
    expect(paths).toContain("loginId");
    expect(paths).toContain("");
  });
});

describe("본문 모양", () => {
  it("모르는 칸(role 등)을 보내면 400 — 역할은 요청으로 정할 수 없다", () => {
    expect(failedPaths(() => signup({ ...ok, role: "admin" }))).toEqual([""]);
  });

  it("칸이 없으면 400", () => {
    expect(failedPaths(() => signup({}))).toEqual(["nickname", "loginId", "email", "password"]);
    expect(failedPaths(() => signup({ email: "a@b.co", password: "password1" }))).toEqual(["nickname", "loginId"]);
    expect(failedPaths(() => login(null))).toEqual([""]);
  });
});

describe("내 정보 테마 저장 (PATCH /api/me, #105)", () => {
  const patch = (body: unknown) => parseInput(PatchMeBody, body);

  it("light·dark만 받는다", () => {
    expect(patch({ theme: "light" })).toEqual({ theme: "light" });
    expect(patch({ theme: "dark" })).toEqual({ theme: "dark" });
  });

  it("다른 값·대문자·빈 본문·글자 아닌 값은 400 theme", () => {
    for (const theme of ["blue", "Dark", "", " dark", null, 1, true]) expect(failedPaths(() => patch({ theme }))).toEqual(["theme"]);
    expect(failedPaths(() => patch({}))).toEqual(["theme"]);
    expect(failedPaths(() => patch(undefined))).toEqual([""]);
  });

  it("모르는 칸(role·nickname 등)은 400 — 역할을 이 API로 바꿀 수 없다", () => {
    expect(failedPaths(() => patch({ theme: "dark", role: "admin" }))).toEqual([""]);
    expect(failedPaths(() => patch({ theme: "dark", nickname: "새별명" }))).toEqual([""]);
  });
});

describe("내 정보 응답 만들기 (GET·PATCH /api/me, #105)", () => {
  const row = {
    id: "3f2b8c1e-9d4a-4b6e-8f00-123456789abc", email: "hana@example.com", login_id: "hana", nickname: "하나", role: "admin" as const,
    theme: "dark" as const,
  };

  it("DB 칸 이름을 화면 이름으로 바꾸고 역할·테마는 DB 값 그대로", () => {
    expect(meFromRow(row)).toEqual({ id: row.id, email: row.email, loginId: "hana", nickname: "하나", role: "admin", staff: "admin", theme: "dark" });
  });

  it("아이디·닉네임이 없는 옛 계정은 null 그대로", () => {
    expect(meFromRow({ ...row, login_id: null, nickname: null })).toMatchObject({ loginId: null, nickname: null });
  });

  it("사용자 행이 없으면(지워진 계정) null → 라우터가 401과 쿠키 지우기", () => {
    expect(meFromRow(null)).toBeNull();
  });
});

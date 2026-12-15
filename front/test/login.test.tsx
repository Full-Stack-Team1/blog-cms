// @vitest-environment jsdom
// 로그인 화면(/login): 아이디·비밀번호 로그인, Google 로그인 버튼 주소, 돌아갈 주소 검사, 오류 문구 (button_action.md 9).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render as draw, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import LoginScreen from "../src/screens/login";
import {
  EMAIL_LOGIN_PATH, EMAIL_SIGNUP_PATH, GOOGLE_START_PATH, LOGIN_ERRORS, LOGIN_ERROR_FALLBACK, LOGIN_FORM_ERRORS,
  LOGIN_ID_HELP, NICKNAME_MAX_LENGTH, charCount, checkLoginForm, checkSignupForm, clipNickname, googleStartHref, safeNext, signInWithEmail, signUpWithEmail,
} from "../src/utils/login";
import { BLOG_INFO_MAX } from "../src/dummy/blog-settings";
import { LOCAL_SESSION_KEY, localUser, usesLocalAuth } from "../src/utils/local-auth";
import { render } from "./render";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

const googleLink = () => screen.getByRole("link", { name: "Google로 로그인" });
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Stand-in page that shows where the screen went. */
function Where() {
  const at = useLocation();
  return <p>도착 <span data-testid="at">{at.pathname + at.search}</span></p>;
}
/** Draws /login with a stand-in page at the place it goes to after signing in. */
function drawWithTarget(path: string) {
  draw(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/onboarding" element={<Where />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}
function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("아이디"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "로그인" }));
}


/** Server calls other than the footer's GET /api/site-settings (LegalFooter reads the operator's 사이트 정보)
 * and the first GET /api/me (이미 로그인돼 있는지, 유저 시나리오 C1). */
const authCalls = (send: { mock: { calls: unknown[][] } }) =>
  (send.mock.calls as unknown as [string, RequestInit][]).filter(([url, init]) => url !== "/api/site-settings" && !(url === "/api/me" && (!init?.method || init.method === "GET")));
describe("로그인 화면 배치", () => {
  it("브랜드·제목, 아이디·비밀번호 칸, 로그인 버튼, 회원가입 안내, 또는, Google 버튼 순서로 그린다", () => {
    render(<LoginScreen />, "/login");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("레지스트로 로그인");
    expect(screen.getByLabelText("아이디").getAttribute("placeholder")).toBe("아이디(이메일)를 입력해주세요.");
    expect(screen.getByLabelText("비밀번호").getAttribute("type")).toBe("password");
    expect(screen.getByText("또는")).toBeTruthy();
    const order = ["로그인", "회원가입", "또는", "Google로 로그인"].map((t) => screen.getAllByText(t).at(-1)!);
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("눈 버튼으로 비밀번호를 보였다 숨기고, 눈 버튼은 로그인을 보내지 않는다", () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    render(<LoginScreen />, "/login");
    const eye = screen.getByRole("button", { name: "비밀번호 보기" });
    fireEvent.click(eye);
    expect(screen.getByLabelText("비밀번호").getAttribute("type")).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 숨기기" }));
    expect(screen.getByLabelText("비밀번호").getAttribute("type")).toBe("password");
    expect(send).not.toHaveBeenCalled();
  });
});

/** Fills every sign-up box (and leaves the agreement to the test). */
function fillSignup(f: { nickname?: string; loginId?: string; email?: string; password?: string; confirm?: string } = {}) {
  const v = { nickname: "하나의 여행", loginId: "hana-trip", email: "me@example.com", password: "password1", confirm: "password1", ...f };
  fireEvent.change(screen.getByLabelText("닉네임"), { target: { value: v.nickname } });
  fireEvent.change(screen.getByLabelText("아이디"), { target: { value: v.loginId } });
  fireEvent.change(screen.getByLabelText("이메일"), { target: { value: v.email } });
  fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: v.password } });
  fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: v.confirm } });
}
const ACCOUNT = { nickname: "하나", loginId: "hana", email: "a@b.co", password: "password1" };
const signUpButton = () => screen.getByRole("button", { name: "회원가입" });

describe("프론트만 쓰는 로컬 로그인(개발 서버)", () => {
  it("개발 서버에서는 백엔드 없이 동작하고, VITE_AUTH_MODE=api면 백엔드로 보낸다", () => {
    expect(usesLocalAuth()).toBe(true);
    vi.stubEnv("VITE_AUTH_MODE", "api");
    expect(usesLocalAuth()).toBe(false);
  });

  it("회원가입은 서버에 보내지 않고 바로 로그인한 뒤 온보딩으로 간다", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    drawWithTarget("/login?mode=signup&next=%2Fblog%2Fwrite");
    fillSignup({ loginId: "Hana-Trip" });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(signUpButton());
    await screen.findByTestId("at");
    expect(screen.getByTestId("at").textContent).toBe("/onboarding?next=%2Fblog%2Fwrite");
    expect(send).not.toHaveBeenCalled();
    expect(localUser()).toEqual({ nickname: "하나의 여행", loginId: "hana-trip", email: "me@example.com", operator: false });
    expect(localStorage.getItem(LOCAL_SESSION_KEY)).not.toContain("password1");
  });

  it("로그인은 아이디나 이메일 어느 쪽이든 비밀번호와 상관없이 바로 로그인하고 ?next=로 간다", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    drawWithTarget("/login?next=%2Fblog%2Fwrite");
    fill("tester", "anything");
    await screen.findByTestId("at");
    expect(screen.getByTestId("at").textContent).toBe("/blog/write");
    expect(send).not.toHaveBeenCalled();
    expect(localUser()?.loginId).toBe("tester");
  });
});

describe("이미 로그인한 사람 (유저 시나리오 C1)", () => {
  it("백엔드 모드: 로그인돼 있으면 가입·로그인 폼 대신 ?next= 주소로 보낸다", async () => {
    vi.stubEnv("VITE_AUTH_MODE", "api");
    vi.stubGlobal("fetch", vi.fn(async () => answer(200, { data: { id: "u1" } })));
    drawWithTarget("/login?mode=signup&next=%2Fblog%2Fwrite");
    await screen.findByTestId("at");
    expect(screen.getByTestId("at").textContent).toBe("/blog/write");
  });
});

describe("아이디·비밀번호 로그인", () => {
  it("빈 칸은 보내지 않고 안내하고, 한 칸에 아이디도 이메일도 받는다", () => {
    render(<LoginScreen />, "/login");
    fill("", "");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_FORM_ERRORS.empty);
    expect(checkLoginForm("blogger", "password1")).toBeNull();
    expect(checkLoginForm("me@example.com", "password1")).toBeNull();
  });

  it("백엔드 모드: 맞으면 아이디·비밀번호를 로그인 API로 보내고 ?next= 주소로 간다", async () => {
    vi.stubEnv("VITE_AUTH_MODE", "api");
    // 처음 GET /api/me는 로그아웃 상태(401): 로그인돼 있으면 /login을 떠나므로 (유저 시나리오 C1).
    const send = vi.fn(async (url: string, init?: RequestInit) => (url === "/api/me" && (!init?.method || init.method === "GET") ? answer(401, { error: "로그인이 필요합니다.", code: "UNAUTHORIZED" }) : answer(200, { data: { id: "u1" } })));
    vi.stubGlobal("fetch", send);
    drawWithTarget("/login?next=%2Fblog%2Fwrite");
    fill("  Me@Example.com ", "password1");
    await screen.findByTestId("at");
    expect(screen.getByTestId("at").textContent).toBe("/blog/write");
    expect(authCalls(send)).toHaveLength(1);
    const [url, init] = authCalls(send)[0];
    expect(url).toBe(EMAIL_LOGIN_PATH);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ loginId: "Me@Example.com", password: "password1" });
  });

  it("백엔드 모드: 틀리면(401) 어느 쪽이 틀렸는지 말하지 않는 한 문구를 보이고 화면에 남는다", async () => {
    vi.stubEnv("VITE_AUTH_MODE", "api");
    vi.stubGlobal("fetch", vi.fn(async () => answer(401, { error: "로그인 정보가 맞지 않아요.", code: "UNAUTHORIZED" })));
    drawWithTarget("/login");
    fill("me@example.com", "wrong-pass");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(LOGIN_FORM_ERRORS.wrong));
    expect(screen.queryByTestId("at")).toBeNull();
    expect((screen.getByRole("button", { name: "로그인" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("회원가입 모드(?mode=signup)", () => {
  it("회원가입 글자를 누르면 닉네임·아이디·이메일·비밀번호·비밀번호 확인 칸이 나오고, 로그인을 누르면 돌아온다", () => {
    render(<LoginScreen />, "/login");
    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("레지스트로 계정 만들기");
    for (const name of ["닉네임", "아이디", "이메일", "비밀번호", "비밀번호 확인"]) expect(screen.getByLabelText(name)).toBeTruthy();
    expect(screen.getByText(LOGIN_ID_HELP)).toBeTruthy();
    expect(screen.getByText("이미 계정이 있으신가요?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("레지스트로 로그인");
    expect(screen.queryByLabelText("닉네임")).toBeNull();
    expect(screen.queryByLabelText("비밀번호 확인")).toBeNull();
  });

  it("빈 칸, 짧은(1자, 이모지 1개도 1자) 닉네임, 규칙에 안 맞는 아이디, 이메일 형식, 짧거나 다른 비밀번호, 약관 미동의는 가입하지 않는다", () => {
    const cases: [Parameters<typeof fillSignup>[0], string][] = [
      [{ nickname: "" }, LOGIN_FORM_ERRORS.signupEmpty],
      [{ nickname: "하" }, LOGIN_FORM_ERRORS.nickname],
      [{ nickname: "😀" }, LOGIN_FORM_ERRORS.nickname],
      [{ loginId: "ab" }, LOGIN_FORM_ERRORS.loginIdShort],
      [{ loginId: "a".repeat(31) }, LOGIN_FORM_ERRORS.loginIdLong],
      [{ loginId: "하나여행" }, LOGIN_FORM_ERRORS.loginIdShape],
      [{ email: "me-at-example" }, LOGIN_FORM_ERRORS.email],
      [{ password: "short", confirm: "short" }, LOGIN_FORM_ERRORS.tooShort],
      [{ confirm: "password2" }, LOGIN_FORM_ERRORS.mismatch],
      [{}, LOGIN_FORM_ERRORS.agree],
    ];
    render(<LoginScreen />, "/login?mode=signup");
    for (const [values, error] of cases) {
      fillSignup(values);
      fireEvent.click(signUpButton());
      expect(screen.getByRole("alert").textContent).toBe(error);
    }
    expect(localUser()).toBeNull();
  });

  it("닉네임은 블로그 설정 별명과 같은 2~10자: 칸에 10자까지만 들어가고, 10자는 통과한다", () => {
    render(<LoginScreen />, "/login?mode=signup");
    const box = screen.getByLabelText<HTMLInputElement>("닉네임");
    fireEvent.change(box, { target: { value: "가".repeat(11) } });
    expect(box.value).toBe("가".repeat(BLOG_INFO_MAX.nick));
    expect(NICKNAME_MAX_LENGTH).toBe(10);
    const ok = { loginId: "hana", email: "a@b.co", password: "password1", confirm: "password1" };
    expect(checkSignupForm({ ...ok, nickname: "가".repeat(10) })).toBeNull();
    expect(checkSignupForm({ ...ok, nickname: "가".repeat(11) })).toBe(LOGIN_FORM_ERRORS.nickname);
    expect(checkSignupForm({ ...ok, nickname: "  하나  " })).toBeNull();
    expect(LOGIN_FORM_ERRORS.nickname).toBe("닉네임은 2~10자로 입력해 주세요.");
  });

  it("닉네임은 서버(#112)처럼 실제 글자 수로 센다: 이모지 1개는 1자, 칸에는 이모지도 10개까지", () => {
    const ok = { loginId: "hana", email: "a@b.co", password: "password1", confirm: "password1" };
    expect(charCount("😀")).toBe(1);
    expect(checkSignupForm({ ...ok, nickname: "😀" })).toBe(LOGIN_FORM_ERRORS.nickname);
    expect(checkSignupForm({ ...ok, nickname: "😀😀" })).toBeNull();
    expect(checkSignupForm({ ...ok, nickname: "가😀" })).toBeNull();
    expect(checkSignupForm({ ...ok, nickname: "😀".repeat(10) })).toBeNull();
    expect(checkSignupForm({ ...ok, nickname: "😀".repeat(11) })).toBe(LOGIN_FORM_ERRORS.nickname);
    expect(clipNickname("😀".repeat(11))).toBe("😀".repeat(10));
    expect(clipNickname("하나의 여행")).toBe("하나의 여행");

    render(<LoginScreen />, "/login?mode=signup");
    const box = screen.getByLabelText<HTMLInputElement>("닉네임");
    fireEvent.change(box, { target: { value: "😀".repeat(11) } });
    expect(box.value).toBe("😀".repeat(10));
  });

  it("백엔드 모드: 약관에 동의하면 이메일·비밀번호만 가입 API로 보낸 뒤(가입하면 바로 로그인) 온보딩으로 간다", async () => {
    vi.stubEnv("VITE_AUTH_MODE", "api");
    const send = vi.fn(async (url: string, init?: RequestInit) => (url === "/api/me" && (!init?.method || init.method === "GET") ? answer(401, { error: "로그인이 필요합니다.", code: "UNAUTHORIZED" }) : answer(201, { data: { id: "u1" } })));
    vi.stubGlobal("fetch", send);
    drawWithTarget("/login?mode=signup&next=%2Fblog%2Fwrite");
    fillSignup();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(signUpButton());
    await screen.findByTestId("at");
    expect(screen.getByTestId("at").textContent).toBe("/onboarding?next=%2Fblog%2Fwrite");
    const [url, init] = authCalls(send)[0];
    expect(url).toBe(EMAIL_SIGNUP_PATH);
    expect(JSON.parse(String(init.body))).toEqual({ nickname: "하나의 여행", loginId: "hana-trip", email: "me@example.com", password: "password1" });
  });

  it("백엔드 모드: 이미 있는 이메일·아이디(409)는 서버 문구를 보여 준다", async () => {
    expect(await signUpWithEmail(ACCOUNT, async () => answer(409, { error: "이미 쓰고 있는 아이디예요.", code: "CONFLICT", field: "loginId" }))).toEqual({ ok: false, message: "이미 쓰고 있는 아이디예요." });
    expect(checkSignupForm({ nickname: "하나", loginId: "hana", email: "a@b.co", password: "password1", confirm: "password1" })).toBeNull();
  });
});

describe("로그인 요청(signInWithEmail)", () => {
  it("400·429는 서버의 한국어 문구, 그 밖의 실패와 연결 오류는 기본 문구", async () => {
    expect(await signInWithEmail("a@b.co", "x", async () => answer(400, { error: "이메일 형식이 아니에요.", code: "VALIDATION_FAILED" }))).toEqual({ ok: false, message: "이메일 형식이 아니에요." });
    expect(await signInWithEmail("a@b.co", "x", async () => answer(429, { error: "잠시 후 다시 시도해 주세요.", code: "TOO_MANY_REQUESTS" }))).toEqual({ ok: false, message: "잠시 후 다시 시도해 주세요." });
    expect(await signInWithEmail("a@b.co", "x", async () => answer(500, { error: "서버 오류" }))).toEqual({ ok: false, message: LOGIN_FORM_ERRORS.failed });
    expect(await signInWithEmail("a@b.co", "x", async () => { throw new TypeError("offline"); })).toEqual({ ok: false, message: LOGIN_FORM_ERRORS.failed });
    expect(await signUpWithEmail(ACCOUNT, async () => answer(404, {}))).toEqual({ ok: false, message: LOGIN_FORM_ERRORS.signupFailed });
  });

  it("비밀번호는 72바이트까지 보낸다(한글은 한 글자 3바이트)", () => {
    expect(checkLoginForm("a@b.co", "a".repeat(72))).toBeNull();
    expect(checkLoginForm("a@b.co", "a".repeat(73))).toBe(LOGIN_FORM_ERRORS.tooLong);
    expect(checkLoginForm("a@b.co", "가".repeat(25))).toBe(LOGIN_FORM_ERRORS.tooLong);
  });
});

describe("약관 연결", () => {
  it("가입 동의 글자와 아래 푸터가 이용약관·개인정보 처리방침으로 이어진다", () => {
    render(<LoginScreen />, "/login?mode=signup");
    const terms = screen.getAllByRole("link", { name: "이용약관" }).map((a) => a.getAttribute("href"));
    const privacy = screen.getAllByRole("link", { name: "개인정보 처리방침" }).map((a) => a.getAttribute("href"));
    expect(terms).toEqual(["/terms", "/terms"]);
    expect(privacy).toEqual(["/privacy", "/privacy"]);
  });
});

describe("Google 로그인 버튼", () => {
  it("로그인 시작 API로 가고, 돌아갈 주소가 없으면 블로그 첫 화면으로 돌아온다", () => {
    render(<LoginScreen />, "/login");
    expect(googleLink().getAttribute("href")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog`);
  });

  it("?next=에 사이트 안 주소가 있으면 로그인 후 그 주소로 돌아온다", () => {
    render(<LoginScreen />, "/login?next=%2Fblog%2Fwrite");
    expect(googleLink().getAttribute("href")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog%2Fwrite`);
  });

  it("오류 코드가 있으면 정해진 문구만 보이고, 모르는 코드는 주소의 글자 대신 기본 문구를 보인다", () => {
    render(<LoginScreen />, "/login?error=denied");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_ERRORS.denied);
    cleanup();
    render(<LoginScreen />, "/login?error=exists");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_ERRORS.exists);
    cleanup();
    render(<LoginScreen />, "/login?error=%EA%B0%80%EC%A7%9C%20%EC%95%88%EB%82%B4");
    expect(screen.getByRole("alert").textContent).toBe(LOGIN_ERROR_FALLBACK);
  });

  it("오류가 없으면 오류 상자를 그리지 않는다", () => {
    render(<LoginScreen />, "/login");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("돌아갈 주소 검사(safeNext)", () => {
  it("다른 사이트로 보내는 주소는 받지 않는다", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "blog", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/blog");
    }
  });

  it("사이트 안 주소는 그대로 쓰고, 버튼 주소에서는 인코딩된다", () => {
    expect(safeNext("/blog/p/1?x=1")).toBe("/blog/p/1?x=1");
    expect(googleStartHref("/blog/p/1?x=1")).toBe(`${GOOGLE_START_PATH}?next=%2Fblog%2Fp%2F1%3Fx%3D1`);
  });
});

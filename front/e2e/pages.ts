// Steps shared by the stories: what a person does on the screens, found by the names they see.
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PORT } from "./accounts.mjs";

type Account = { loginId: string; nickname: string; password: string };

/** A new browser profile: nobody is signed in. */
export async function guest(browser: Browser, options: Parameters<Browser["newContext"]>[0] = {}): Promise<Page> {
  const context = await browser.newContext(options);
  // The first-visit opening covers the page for a moment; it is not what these stories check.
  await context.addInitScript(() => sessionStorage.setItem("registro.intro", "1"));
  return context.newPage();
}

export async function signIn(page: Page, who: Account, password = who.password): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("아이디", { exact: true }).fill(who.loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.locator("form").getByRole("button", { name: "로그인", exact: true }).click();
}

export async function signedIn(browser: Browser, who: Account): Promise<Page> {
  const page = await guest(browser);
  await signIn(page, who);
  await expect(page).toHaveURL(/\/blog\/?$/);
  return page;
}

export async function signUp(page: Page, who: Account): Promise<void> {
  await page.goto("/login?mode=signup");
  await page.getByLabel("닉네임").fill(who.nickname);
  await page.getByLabel("아이디", { exact: true }).fill(who.loginId);
  await page.getByLabel("이메일").fill(`${who.loginId}@example.test`);
  await page.getByLabel("비밀번호", { exact: true }).fill(who.password);
  await page.getByLabel("비밀번호 확인").fill(who.password);
  await page.locator(".lg-agree").getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "회원가입", exact: true }).click();
}

/** Writes and publishes a public post; returns its address and the fields the editor sent. */
export async function writePost(page: Page, title: string, text: string): Promise<{ path: string; sent: Record<string, unknown> }> {
  await page.goto("/blog/write");
  await page.getByRole("textbox", { name: "제목", exact: true }).fill(title);
  await page.locator(".pe-canvas .ProseMirror").first().click();
  await page.keyboard.type(text);
  await page.locator(".pe-publish").click();
  const settings = page.getByRole("dialog", { name: "발행 설정" });
  await settings.getByText("전체공개", { exact: true }).click();
  const answer = page.waitForResponse((r) => r.url().endsWith("/publish") && r.request().method() === "POST");
  await settings.getByRole("button", { name: "발행", exact: true }).click();
  const id = new URL((await answer).url()).pathname.split("/").at(-2);
  expect((await answer).ok(), "발행된다").toBe(true);
  await expect(page.locator("h1", { hasText: title })).toBeVisible();
  const { publishAt: _when, ...sent } = (await answer).request().postDataJSON() as Record<string, unknown>;
  return { path: `/blog/p/${id}`, sent };
}

/** The API a person could call by hand, past what the screens offer. */
export function call(context: BrowserContext, method: string, path: string, data?: unknown, headers: Record<string, string> = {}) {
  return context.request.fetch(path, { method, data, headers: { origin: `http://localhost:${PORT}`, "idempotency-key": crypto.randomUUID(), ...headers } });
}

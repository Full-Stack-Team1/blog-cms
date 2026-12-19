// 유저 시나리오를 실제 브라우저로 (#612). 앞 이야기에서 만든 계정과 글을 뒤에서 이어 쓴다.
import { expect, test } from "@playwright/test";
import { ADMIN, READER, WRITER } from "./accounts.mjs";
import { call, guest, signIn, signUp, signedIn, writePost } from "./pages";

test.describe.configure({ mode: "serial" });
const TITLE = "시험으로 쓴 첫 글", TEXT = "브라우저가 직접 쓴 본문이에요.";
let post = "";
let sent: Record<string, unknown> = {};
const idOf = (path: string) => path.split("/").pop()!;

test("회원가입하면 사용법 안내를 거쳐 로그인된 블로그 홈으로 간다", async ({ browser }) => {
  for (const who of [WRITER, READER]) {
    const page = await guest(browser);
    await signUp(page, who);
    await expect(page).toHaveURL(/\/onboarding/);
    await page.locator(".ob-skip").click();
    await expect(page).toHaveURL(/\/blog\/?$/);
    expect(await (await page.request.get("/api/me")).json()).toMatchObject({ data: { nickname: who.nickname, role: "user" } });
    await page.context().close();
  }
});

test("이미 있는 아이디로는 가입할 수 없고, 비밀번호가 틀리면 로그인되지 않는다", async ({ browser }) => {
  const page = await guest(browser);
  await signUp(page, WRITER);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/mode=signup/);
  await signIn(page, WRITER, "wrong-password-1");
  await expect(page.getByRole("alert")).toBeVisible();
  expect((await page.request.get("/api/me")).status()).toBe(401);
  await signIn(page, WRITER);
  await expect(page).toHaveURL(/\/blog\/?$/);
  await page.context().close();
});

test("글을 써서 발행하면 로그인하지 않은 사람도 읽는다", async ({ browser }) => {
  const writer = await signedIn(browser, WRITER);
  ({ path: post, sent } = await writePost(writer, TITLE, TEXT));
  await writer.context().close();
  const visitor = await guest(browser);
  await visitor.goto(post);
  await expect(visitor.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(visitor.getByRole("article", { name: TITLE }).getByText(TEXT)).toBeVisible();
  await visitor.context().close();
});

test("댓글과 답글이 저장되어 다시 열어도 순서대로 보인다", async ({ browser }) => {
  const reader = await signedIn(browser, READER);
  await reader.goto(post);
  await reader.getByLabel("댓글 입력").fill("잘 읽었어요");
  await reader.getByRole("button", { name: "등록" }).click();
  await expect(reader.locator(".bl-comment-text", { hasText: "잘 읽었어요" })).toBeVisible();
  const writer = await signedIn(browser, WRITER);
  await writer.goto(post);
  await writer.locator(".bl-comment", { hasText: "잘 읽었어요" }).getByRole("button", { name: "답글" }).click();
  await writer.getByLabel("댓글 입력").fill("고맙습니다");
  await writer.getByRole("button", { name: "등록" }).click();
  await expect(writer.locator(".bl-comment.is-reply")).toContainText("고맙습니다");
  await reader.reload();
  await expect(reader.locator(".bl-comment-text")).toHaveText(["잘 읽었어요", "고맙습니다"]);
  await reader.context().close();
  await writer.context().close();
});

test("지운 글은 휴지통으로 가고, 복구하면 다시 읽을 수 있다", async ({ browser }) => {
  const writer = await signedIn(browser, WRITER);
  const visitor = await guest(browser);
  writer.on("dialog", (d) => void d.accept());
  await writer.goto(post);
  await writer.getByRole("button", { name: "더보기" }).first().click();
  await writer.getByRole("button", { name: "삭제하기" }).click();
  await expect(writer.getByText("글을 삭제했어요.")).toBeVisible();
  expect((await visitor.request.get(`/api/posts/${idOf(post)}`)).status()).toBe(404);
  await writer.goto("/blog/manage/posts/trash");
  await writer.getByRole("checkbox", { name: `${TITLE} 선택` }).check();
  await writer.getByRole("button", { name: "복구" }).first().click();
  await writer.locator("[role=menuitem], li button", { hasText: /^복구$/ }).last().click();
  await expect(writer.getByText("휴지통이 비어 있습니다.")).toBeVisible();
  await visitor.goto(post);
  await expect(visitor.getByRole("article", { name: TITLE }).getByText(TEXT)).toBeVisible();
  await visitor.context().close();
  await writer.context().close();
});

test("남의 글은 고치거나 지울 수 없고, 로그인하지 않으면 쓸 수 없다", async ({ browser }) => {
  const reader = await signedIn(browser, READER);
  await reader.goto(post);
  await reader.getByRole("button", { name: "더보기" }).first().click();
  const menu = reader.getByRole("dialog", { name: "글 메뉴" });
  await expect(menu.getByRole("button", { name: "신고하기" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "수정하기" })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "삭제하기" })).toHaveCount(0);
  // The same by hand, past the screens.
  const id = idOf(post);
  const edited = await call(reader.context(), "PATCH", `/api/posts/${id}`, { ...sent, title: "바꿔치기" }, { "if-match": "1" });
  expect([403, 404], await edited.text()).toContain(edited.status());
  const removed = await call(reader.context(), "DELETE", "/api/posts", { ids: [id] });
  expect([403, 404], await removed.text()).toContain(removed.status());
  expect((await call(reader.context(), "GET", "/api/admin/reports")).status()).toBe(403);
  await reader.goto("/moderator");
  await expect(reader).toHaveURL(/\/blog\/?$/);
  await reader.context().close();
  const visitor = await guest(browser);
  await visitor.goto("/blog/write");
  await expect(visitor).toHaveURL(/\/login/);
  expect((await call(visitor.context(), "POST", `/api/posts/${id}/comments`, { text: "몰래" })).status()).toBe(401);
  await visitor.goto(post);
  await expect(visitor.getByRole("heading", { name: TITLE })).toBeVisible();
  await visitor.context().close();
});

test("신고된 글을 관리자가 숨기면 아무도 읽지 못하고, 글쓴이는 다시 공개할 수 없다", async ({ browser }) => {
  const reader = await signedIn(browser, READER);
  await reader.goto(post);
  await reader.getByRole("button", { name: "더보기" }).first().click();
  await reader.getByRole("button", { name: "신고하기" }).click();
  const report = reader.getByRole("dialog", { name: "글 신고" });
  await expect(report.getByRole("button", { name: "신고하기" })).toBeDisabled();
  await report.getByRole("radio").first().check();
  await report.getByRole("button", { name: "신고하기" }).click();
  await expect(reader.getByText("신고를 받았어요. 운영자가 확인할게요.")).toBeVisible();

  const admin = await signedIn(browser, ADMIN);
  await admin.goto("/moderator/reports");
  await admin.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  const hide = admin.getByRole("button", { name: "글 숨기기" });
  await expect(hide).toBeDisabled();
  await admin.getByLabel("처리 사유").fill("시험 신고라서 숨겨요");
  await hide.click();
  await expect(admin.getByText("조치함").first()).toBeVisible();
  await admin.context().close();

  const id = idOf(post);
  expect((await reader.request.get(`/api/posts/${id}`)).status()).toBe(404);
  await reader.context().close();
  const writer = await signedIn(browser, WRITER);
  const bulk = await call(writer.context(), "PATCH", "/api/posts/bulk", { ids: [id], visibility: "public" });
  expect(bulk.status()).toBe(403);
  expect(await bulk.text()).toContain("관리자가 비공개로 바꾼 글");
  await writer.context().close();
});

test("휴대폰 크기에서도 로그인하고 댓글을 쓸 수 있다", async ({ browser }) => {
  const writer = await signedIn(browser, WRITER);
  const { path } = await writePost(writer, "휴대폰에서 읽을 글", "짧은 본문");
  await writer.context().close();
  const phone = await guest(browser, { viewport: { width: 375, height: 750 }, isMobile: true, hasTouch: true });
  await signIn(phone, READER);
  await expect(phone).toHaveURL(/\/blog\/?$/);
  await phone.goto(path);
  await phone.getByRole("button", { name: "댓글", exact: true }).click();
  await phone.getByLabel("댓글 입력").fill("휴대폰에서 썼어요");
  await phone.getByRole("button", { name: "등록" }).click();
  await expect(phone.locator(".bl-comment-text", { hasText: "휴대폰에서 썼어요" })).toBeVisible();
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await phone.context().close();
});

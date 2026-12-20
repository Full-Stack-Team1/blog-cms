// @vitest-environment jsdom
// 문장 의견 (#610): 글을 고친 뒤 문장 다시 찾기, ▼ 끼우기, 상자 열고 쓰기·답글·삭제, 권한 없는 사람, 사라진 문장.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "./render";
import { PostOpinions } from "@/components/blog/post-opinions";
import { BlogContext, type BlogCtx } from "@/contexts/blog-context";
import { anchorAt, blockTexts, findSpot, withOpinions, type OpinionThread } from "@/utils/post-opinions";

const p = (...content: object[]) => ({ type: "paragraph", content });
const t = (text: string, ...marks: string[]) => ({ type: "text", text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const doc = (...content: object[]) => ({ type: "doc", content });

describe("문장 다시 찾기", () => {
  it("같은 문장이 여러 번 있으면 앞뒤 글자가 가장 비슷한 곳을 고른다", () => {
    const text = "좋아요 하나. 좋아요 둘. 좋아요 셋.";
    const a = anchorAt(text, 8, 11);
    expect(a.quote).toBe("좋아요");
    expect(findSpot([text], a)).toEqual({ block: 0, from: 8, to: 11 });
    expect(findSpot(["새 문단", `앞에 더 썼다. ${text}`], a)).toEqual({ block: 1, from: 17, to: 20 });
  });
  it("문장이 바뀌었으면 없다고 하고, 짧은 말은 앞뒤가 모두 다르면 다른 곳에 붙이지 않는다", () => {
    const a = anchorAt("오늘은 날씨가 정말 좋아요.", 4, 14);
    expect(findSpot(["오늘은 비가 와요."], a)).toBeNull();
    expect(findSpot(["가 이 나"], { quote: "이", before: "다른 ", after: " 문장" })).not.toBeNull();
    expect(findSpot(["가이나"], { quote: "이", before: "다른 ", after: " 문장" })).toBeNull();
    expect(findSpot(["길고 분명한 문장은 남는다"], { quote: "길고 분명한 문장", before: "앞", after: "뒤" })).toEqual({ block: 0, from: 0, to: 9 });
  });
  it("문단 전체가 고른 문장이면 짧아도 찾고, 앞뒤 글자는 이모지를 반으로 자르지 않는다", () => {
    expect(findSpot(["다른 글", "짧음"], anchorAt("짧음", 0, 2))).toEqual({ block: 1, from: 0, to: 2 });
    const emoji = "😀".repeat(50);
    expect([...anchorAt(`${emoji}가`, 100, 101).before]).toHaveLength(40);
    expect(anchorAt(`${emoji}가`, 100, 101).before).toBe("😀".repeat(40));
  });
  it("표·목록·제목 안의 글도 문단 순서대로 센다", () => {
    const d = doc({ type: "heading", attrs: { level: 2 }, content: [t("제목")] }, { type: "bulletList", content: [{ type: "listItem", content: [p(t("항목"))] }] }, p(t("가"), { type: "hardBreak" }, t("나", "bold")));
    expect(blockTexts(d)).toEqual(["제목", "항목", "가나"]);
  });
  it("서식이 섞인 문장도 글자를 바꾸지 않고 나눠 칠하며 ▼는 문장 끝에 하나만 넣는다", () => {
    const d = doc(p(t("앞 문"), t("장 굵", "bold"), t("게 뒤")));
    const out = withOpinions(d, [{ key: "k", block: 0, from: 2, to: 7, count: 2, open: false }]);
    expect(blockTexts(out)).toEqual(blockTexts(d));
    const line = out.content![0].content!;
    expect(line.map((n) => (n.type === "text" ? `${n.text}:${(n.marks ?? []).map((m) => m.type).join()}` : n.type))).toEqual(["앞 :", "문:opinion", "장 굵:opinion,bold", "게:opinion", "opinionMark", " 뒤:"]);
    expect(withOpinions(d, [])).toBe(d);
  });
});

const thread = (id: string, quote: string, over: Partial<OpinionThread> = {}): OpinionThread => ({
  id, author: { id: "u2", nickname: "독자" }, text: `의견 ${id}`, createdAt: "2026-12-20T00:00:00.000Z", deleted: false, canDelete: false, canReport: false, anchor: { quote, before: "", after: "" }, replies: [], ...over,
});
const DOC = doc(p(t("첫 문장이에요. 둘째 문장이에요.")), p(t("다음 문단이에요.")));
let page: { threads: OpinionThread[]; canWrite: boolean };
let sent: { method: string; path: string; body: unknown }[];
let reply: { status: number; body: object };
const say = vi.fn();
beforeEach(() => {
  sent = [];
  say.mockReset();
  page = { threads: [thread("a", "둘째 문장이에요.", { canDelete: true })], canWrite: true };
  vi.stubGlobal("confirm", () => true);
  vi.stubGlobal("fetch", vi.fn(async (path: string, init: RequestInit) => {
    if (init.method === "GET") return new Response(JSON.stringify({ data: page, nextCursor: null }), { status: 200 });
    sent.push({ method: init.method!, path, body: init.body ? JSON.parse(String(init.body)) : null });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }));
  reply = { status: 201, body: { data: { id: "new", author: { id: "me", nickname: "나" }, text: "새 글", createdAt: "2026-12-20T01:00:00.000Z", deleted: false, canDelete: true } } };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const open = (loginHref?: string) => render(<PostOpinions postId="p1" doc={DOC} title="글" className="bl-post-body" loginHref={loginHref} say={say} />);
/** Inside the app, where the report dialog can say the result; `api` sends it to the server. */
const openInApp = () => { vi.stubEnv("VITE_AUTH_MODE", "api"); return render(<BlogContext.Provider value={{ b: { say } } as unknown as BlogCtx}><PostOpinions postId="p1" doc={DOC} title="글" className="bl-post-body" say={say} /></BlogContext.Provider>); };
const openBoxOf = async (n: number) => { fireEvent.click(await screen.findByRole("button", { name: `이 문장의 의견 ${n}개` })); return screen.findByRole("dialog", { name: "문장 의견" }); };
const openBox = () => openBoxOf(1);

describe("의견 상자", () => {
  it("▼를 누르면 열리고 Esc로 닫히며 초점이 ▼로 돌아온다", async () => {
    open();
    const box = await openBox();
    expect(box.textContent).toContain("의견 a");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "이 문장의 의견 1개" }));
  });
  it("의견과 답글을 보내면 목록에 붙고 ▼의 수가 는다", async () => {
    open();
    const box = await openBox();
    fireEvent.change(within(box).getByLabelText("의견 쓰기"), { target: { value: " 새 글 " } });
    fireEvent.click(within(box).getByRole("button", { name: "남기기" }));
    await screen.findByRole("button", { name: "이 문장의 의견 2개" });
    expect(sent[0]).toEqual({ method: "POST", path: "/api/posts/p1/opinions", body: { text: "새 글", anchor: { quote: "둘째 문장이에요.", before: "", after: "" } } });
    expect(document.activeElement).toBe(within(box).getByLabelText("의견 쓰기"));
    fireEvent.click(within(box).getAllByRole("button", { name: "답글" })[0]);
    fireEvent.change(within(box).getByLabelText("답글 쓰기"), { target: { value: "답" } });
    fireEvent.submit(within(box).getByLabelText("답글 쓰기").closest("form")!);
    await screen.findByRole("button", { name: "이 문장의 의견 3개" });
    expect(sent[1].body).toEqual({ text: "답", parentId: "a" });
  });
  it("실패하면 서버 문구를 보이고 쓰던 글을 지우지 않으며, 쓰는 중에는 바깥을 눌러도 닫히지 않는다", async () => {
    open();
    const box = await openBox();
    reply = { status: 400, body: { error: "금칙어가 있어요." } };
    fireEvent.change(within(box).getByLabelText("의견 쓰기"), { target: { value: "나쁜 말" } });
    fireEvent.click(within(box).getByRole("button", { name: "남기기" }));
    expect((await within(box).findByRole("alert")).textContent).toBe("금칙어가 있어요.");
    expect((within(box).getByLabelText("의견 쓰기") as HTMLTextAreaElement).value).toBe("나쁜 말");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    fireEvent.change(within(box).getByLabelText("의견 쓰기"), { target: { value: "" } });
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("남의 의견에만 [신고]가 있고, 신고 창에서 Esc를 눌러도 의견 상자는 남는다", async () => {
    page.threads = [thread("a", "둘째 문장이에요.", { canReport: true, replies: [thread("r", "", { author: { id: "me", nickname: "나" } })] })];
    openInApp();
    const box = await openBoxOf(2);
    expect(within(box).getAllByRole("button", { name: /의견 신고$/ })).toHaveLength(1);
    fireEvent.click(within(box).getByRole("button", { name: "독자 의견 신고" }));
    const ask = await screen.findByRole("dialog", { name: "의견 신고" });
    fireEvent.pointerDown(ask);
    fireEvent.keyDown(within(box).getByRole("button", { name: "독자 의견 신고" }), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "의견 신고" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "문장 의견" })).toBeTruthy();
    fireEvent.click(within(box).getByRole("button", { name: "독자 의견 신고" }));
    reply = { status: 201, body: { data: { id: "r1", status: "pending" } } };
    fireEvent.click(await screen.findByLabelText("스팸·광고"));
    fireEvent.click(screen.getByRole("button", { name: "신고하기" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "의견 신고" })).toBeNull());
    expect(sent.at(-1)).toEqual({ method: "POST", path: "/api/reports", body: { targetType: "opinion", targetId: "a", reason: "spam" } });
  });
  it("마지막 의견을 지우면 ▼와 상자가 사라진다", async () => {
    open();
    const box = await openBox();
    reply = { status: 200, body: { data: null } };
    fireEvent.click(within(box).getByRole("button", { name: "독자 의견 삭제" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent[0]).toMatchObject({ method: "DELETE", path: "/api/opinions/a" });
    expect(screen.queryByRole("button", { name: /이 문장의 의견/ })).toBeNull();
  });
  it("쓸 수 없는 사람에게는 쓰기·답글·삭제가 없고, 로그인하지 않았으면 로그인 링크가 있다", async () => {
    page = { threads: [thread("a", "둘째 문장이에요.")], canWrite: false };
    open("/login?next=x");
    const box = await openBox();
    expect(within(box).queryByRole("textbox")).toBeNull();
    expect(within(box).queryByRole("button", { name: /답글|삭제/ })).toBeNull();
    expect(within(box).getByRole("link", { name: "로그인" }).getAttribute("href")).toBe("/login?next=x");
  });
  it("고쳐져 사라진 문장의 의견은 글 아래에 원래 문장과 함께 나온다", async () => {
    page = { ...page, threads: [thread("gone", "지금은 없는 아주 긴 문장이에요.")] };
    open();
    const lost = await screen.findByRole("region", { name: "고쳐진 문장의 의견" });
    expect(lost.querySelector("blockquote")?.textContent).toBe("지금은 없는 아주 긴 문장이에요.");
    expect(lost.textContent).toContain("의견 gone");
  });
  it("문장을 끌어 고르면 [의견 달기]가 나오고, 여러 문단을 골라도 첫 문단까지만 고른다", async () => {
    const { container } = open();
    await screen.findByRole("button", { name: "이 문장의 의견 1개" });
    const blocks = container.querySelectorAll("[data-text]");
    const range = document.createRange();
    range.setStart(blocks[0].firstChild!, 2);
    range.setEnd(blocks[1].firstChild!, 2);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    fireEvent.click(await screen.findByRole("button", { name: "의견 달기" }));
    const box = await screen.findByRole("dialog", { name: "문장 의견" });
    expect(box.querySelector("q")?.textContent).toBe("문장이에요. 둘째 문장이에요.");
    expect(document.activeElement).toBe(within(box).getByLabelText("의견 쓰기"));
  });
});

// @vitest-environment jsdom
// 1:1 대화(docs/dm-chat-design.md, 가짜 데이터): 말풍선 묶기·날짜·시각 계산, 신고 사유 검사, 휴대폰 메시지 화면 흐름
// (목록 → 방 → 보내기, 한글 조합 중 Enter 무시, 글에서 종이비행기 → 글 카드가 먼저 감, 내 글엔 버튼 없음, 차단·나가기·신고).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import { ME, POSTS } from "../src/dummy/blog";
import { annotateChatMessages, formatChatDateLabel, formatChatListTime, formatChatTimeLabel } from "../src/utils/chat-grouping";
import { reportReady } from "../src/utils/report-reasons";
import { badgeText, roomIdWith } from "../src/dummy/chat";
import BlogApp from "../src/screens/blog";
import { App } from "../src/app";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => true }));
afterEach(cleanup);

const msg = (id: string, senderId: string, at: string, kind: "text" | "post" = "text") => ({ id, senderId, kind, at });

describe("말풍선 묶기 (chat-grouping)", () => {
  it("같은 사람이 같은 분에 보낸 것은 한 묶음, 날짜가 바뀌면 날짜 칩", () => {
    const out = annotateChatMessages([
      msg("a", "x", "2026-12-07T23:59:10+09:00"),
      msg("b", "x", "2026-12-08T00:00:05+09:00"),
      msg("c", "x", "2026-12-08T00:00:40+09:00"),
      msg("d", "y", "2026-12-08T00:00:50+09:00"),
    ]);
    expect(out.map((m) => m.dateLabel)).toEqual(["2026년 12월 7일 월요일", "2026년 12월 8일 화요일", null, null]);
    expect(out.map((m) => [m.groupStart, m.groupEnd])).toEqual([[true, true], [true, false], [false, true], [true, true]]);
  });

  it("글 카드는 앞뒤 묶음을 끊는다", () => {
    const out = annotateChatMessages([
      msg("a", "x", "2026-12-08T09:00:00+09:00"),
      msg("b", "x", "2026-12-08T09:00:01+09:00", "post"),
      msg("c", "x", "2026-12-08T09:00:02+09:00"),
    ]);
    expect(out.every((m) => m.groupStart && m.groupEnd)).toBe(true);
  });

  it("시각·목록 시각 표시", () => {
    expect(formatChatTimeLabel("2026-12-08T00:05:00+09:00")).toBe("오전 12:05");
    expect(formatChatTimeLabel("2026-12-08T13:30:00+09:00")).toBe("오후 1:30");
    expect(formatChatDateLabel("2026-12-08T13:30:00+09:00")).toBe("2026년 12월 8일 화요일");
    const now = new Date("2026-12-08T15:00:00+09:00");
    expect(formatChatListTime("2026-12-08T09:40:00+09:00", now)).toBe("오전 9:40");
    expect(formatChatListTime("2026-12-07T22:00:00+09:00", now)).toBe("어제");
    expect(formatChatListTime("2026-12-03T13:00:00+09:00", now)).toBe("12월 3일");
    expect(formatChatListTime("2025-12-03T13:00:00+09:00", now)).toBe("2025. 12. 3.");
  });

  it("배지는 9개 넘으면 9+, 방 id는 두 사람 id를 정렬해 만든다", () => {
    expect(badgeText(9)).toBe("9");
    expect(badgeText(10)).toBe("9+");
    expect(roomIdWith("seoyeon")).toBe(`${ME}:seoyeon`);
    expect(roomIdWith("hana")).toBe(`hana:${ME}`);
  });

  it("신고는 사유가 있어야 하고, 기타는 설명 2자 이상", () => {
    expect(reportReady(null, "")).toBe(false);
    expect(reportReady("spam", "")).toBe(true);
    expect(reportReady("other", " a ")).toBe(false);
    expect(reportReady("other", "광고")).toBe(true);
  });
});

describe("휴대폰 메시지 화면", () => {
  it("종이비행기 탭에 안 읽은 수, 줄을 누르면 방이 열리고 아래 탭이 숨는다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    expect(screen.getByRole("link", { name: /메시지, 안 읽은 메시지 3개/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /서연의 부엌과의 대화, 안 읽은 메시지 2개/ }));
    expect(screen.getByRole("region", { name: "서연의 부엌과의 대화" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "블로그 메뉴" })).toBeNull();
    expect(screen.getByText("레시피 그대로 해봤는데 맛있었어요!")).toBeTruthy();
    // The card sent first in this room.
    expect(screen.getByRole("link", { name: /10분 만에 만드는 한 그릇 비빔밥/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "대화 목록으로" }));
    expect(screen.getByRole("link", { name: /메시지, 안 읽은 메시지 1개/ })).toBeTruthy();
  });

  it("Enter로 보내고, 한글 조합 중 Enter와 Shift+Enter는 보내지 않는다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    fireEvent.click(screen.getByRole("button", { name: /민준개발/ }));
    const box = screen.getByRole("textbox", { name: "메시지" });
    fireEvent.change(box, { target: { value: "내일 봬요" } });
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(screen.queryByText("내일 봬요", { selector: ".bl-chat-bubble" })).toBeNull();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByText("내일 봬요", { selector: ".bl-chat-bubble" })).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("");
  });

  it("차단하면 입력창 대신 안내, 나가면 목록에서 빠진다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    fireEvent.click(screen.getByRole("button", { name: /지호/ }));
    fireEvent.click(screen.getByRole("button", { name: "대화방 메뉴" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "차단하기" }));
    expect(screen.queryByRole("textbox", { name: "메시지" })).toBeNull();
    expect(screen.getByText(/차단한 사람이에요/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "차단 풀기" }));
    expect(screen.getByRole("textbox", { name: "메시지" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "대화방 메뉴" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "나가기" }));
    expect(screen.queryByRole("button", { name: /지호/ })).toBeNull();
  });

  it("대화방 신고: 사유를 골라야 보낼 수 있다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    fireEvent.click(screen.getByRole("button", { name: /하나/ }));
    fireEvent.click(screen.getByRole("button", { name: "대화방 메뉴" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "대화방 신고하기" }));
    const dialog = screen.getByRole("dialog", { name: "대화방 신고" });
    const submit = within(dialog).getByRole("button", { name: "신고하기" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("radio", { name: "기타" }));
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole("textbox", { name: "신고 사유 설명" }), { target: { value: "계속 광고를 보내요" } });
    fireEvent.click(submit);
    expect(screen.queryByRole("dialog", { name: "대화방 신고" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("신고를 받았어요");
  });

  it("메시지 하나 신고: 상대 메시지에만 신고 버튼이 있다", () => {
    render(<BlogApp slug={["messages"]} category={null} />, "/blog/messages");
    fireEvent.click(screen.getByRole("button", { name: /민준/ }));
    const buttons = screen.getAllByRole("button", { name: /이 메시지 신고$/ });
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]);
    const dialog = screen.getByRole("dialog", { name: "대화 메시지 신고" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "스팸·광고" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "신고하기" }));
    expect(screen.getByRole("status").textContent).toContain("신고를 받았어요");
  });
});

describe("글 아래 종이비행기", () => {
  it("남의 글: 공유 버튼은 Share2로 바뀌고, 메시지 보내기 → 글 카드가 첫 메시지와 함께 간다", () => {
    const post = POSTS.find((p) => p.userId === "jiho" && p.visibility === "public")!;
    render(<App />, `/blog/p/${post.id}`);
    expect(screen.getAllByRole("button", { name: "공유하기" }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "메시지 보내기" })[0]);
    // Phones go to the 메시지 screen with the room open.
    expect(screen.getByText("보낼 글")).toBeTruthy();
    const box = screen.getByRole("textbox", { name: "메시지" });
    fireEvent.change(box, { target: { value: "사진 어디서 찍으셨어요?" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.queryByText("보낼 글")).toBeNull();
    const card = screen.getAllByRole("link", { name: new RegExp(post.title) }).at(-1)!;
    const text = screen.getByText("사진 어디서 찍으셨어요?");
    expect(card.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("내 글에는 메시지 보내기 버튼이 없다 (D3)", () => {
    const mine = POSTS.find((p) => p.userId === ME && p.visibility === "public")!;
    render(<BlogApp slug={["p", mine.id]} category={null} />, `/blog/p/${mine.id}`);
    expect(screen.queryByRole("button", { name: "메시지 보내기" })).toBeNull();
  });
});

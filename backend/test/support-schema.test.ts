// 문의하기·고객센터(#435): 본문 검사, 상태 고르기, 응답 모양.
import { describe, expect, it } from "vitest";
import { MessageBody, NewThreadBody, StatusBody, parseStatusFilter, parseThreadId, toMessage, toThread } from "../src/routes/support-schema";

const message = (r: { error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message;

describe("본문", () => {
  it("새 문의는 제목 1~100자·내용 1~2000자, 앞뒤 공백을 지운다", () => {
    expect(NewThreadBody.parse({ subject: " 로그인이 안 돼요 ", body: " 도와주세요 " })).toEqual({ subject: "로그인이 안 돼요", body: "도와주세요" });
    expect(message(NewThreadBody.safeParse({ subject: " ", body: "b" }))).toBe("제목을 적어 주세요.");
    expect(message(NewThreadBody.safeParse({ subject: "가".repeat(101), body: "b" }))).toBe("제목은 100자까지 쓸 수 있어요.");
    expect(message(MessageBody.safeParse({ body: "가".repeat(2001) }))).toBe("내용은 2000자까지 쓸 수 있어요.");
  });
  it("상태 바꾸기는 closed·open만", () => {
    expect(StatusBody.safeParse({ status: "answered" }).success).toBe(false);
    expect(StatusBody.parse({ status: "closed" }).status).toBe("closed");
  });
});

describe("주소", () => {
  it("상태 고르기 기본은 open, 이상한 값은 400. 이상한 id는 404", () => {
    expect(parseStatusFilter(undefined)).toBe("open");
    expect(parseStatusFilter("all")).toBe("all");
    expect(() => parseStatusFilter("x")).toThrow("status는 open, answered, closed, all 중 하나로 보내 주세요.");
    expect(() => parseThreadId("../x")).toThrow("문의를 찾을 수 없어요.");
  });
});

describe("응답 모양", () => {
  it("문의 줄과 말", () => {
    expect(toThread({ id: "t", user_id: "u", nickname: null, login_id: "one", subject: "s", status: "answered", created_at: "a", last_message_at: "b", unread: 1 }))
      .toEqual({ id: "t", subject: "s", status: "answered", createdAt: "a", lastMessageAt: "b", unread: true, userId: "u", userName: "one" });
    expect(toMessage({ id: "m", from_staff: 1, body: "답", created_at: "c" })).toEqual({ id: "m", fromStaff: true, body: "답", createdAt: "c" });
  });
});

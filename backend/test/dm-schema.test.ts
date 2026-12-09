// 1:1 대화 입력 검사·화면 모양·페이지 나누기 (docs/dm-chat-design.md 4-2, 4-4, 7장).
import { describe, expect, it } from "vitest";
import { decodeCursor } from "../src/http/cursor";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  AdminBlockBody, MESSAGE_MAX, POST_PREVIEW, ROOM_PAGE_SIZE, SEND_PER_MINUTE, SendBody, UserSearchQuery, blockedBy, cardAllowed,
  laterRead, messageLimit, pairOf, postCard, previewOf, roomIdOf, sendTimes, startsWithSql, containsSql, toAdminRoom, toMessagePage, toRoom,
  toRoomPage, withinSendLimit, type AdminRoomRow, type MessageRow, type RoomRow,
} from "../src/routes/dm-schema";

const room = (i: number, over: Partial<RoomRow> = {}): RoomRow => ({
  id: `a:r${String(i).padStart(3, "0")}`,
  last_message_at: `2026-12-08T10:${String(59 - (i % 60)).padStart(2, "0")}:00.000Z`,
  last_message_preview: "안녕",
  admin_blocked: 0,
  o_id: "hana",
  o_nickname: "하나",
  o_login_id: "hana",
  unread: 0,
  i_blocked: 0,
  they_blocked: 0,
  ...over,
});

const message = (i: number, over: Partial<MessageRow> = {}): MessageRow => ({
  id: `m${String(i).padStart(3, "0")}`,
  room_id: "a:b",
  sender_id: "a",
  kind: "text",
  body: `메시지 ${i}`,
  post_id: null,
  created_at: `2026-12-08T10:00:${String(59 - i).padStart(2, "0")}.000Z`,
  p_id: null, p_title: null, p_text: null, p_status: null, p_visibility: null, p_deleted: null, p_author: null, p_cover: null,
  pu_nickname: null, pu_login_id: null,
  ...over,
});

const postRow = (over: Partial<MessageRow> = {}) =>
  message(0, {
    kind: "post", body: "", post_id: "p1", p_id: "p1", p_title: "비빔밥", p_text: "오랜만에\n  시간을 내서", p_status: "PUBLISHED",
    p_visibility: "public", p_deleted: null, p_author: "b", p_cover: "ph1", pu_nickname: "서연", pu_login_id: "seoyeon",
    ...over,
  });

describe("방 하나(D1)", () => {
  it("두 사람 순서와 상관없이 같은 방 id·같은 정렬", () => {
    expect(roomIdOf("b", "a")).toBe("a:b");
    expect(roomIdOf("a", "b")).toBe("a:b");
    expect(pairOf("z", "c")).toEqual({ a: "c", b: "z" });
  });
});

describe("보내기 본문(D2)", () => {
  it("글자만, 또는 글 카드 → 글자 순서", () => {
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "안녕" }] }).success).toBe(true);
    expect(SendBody.safeParse({ items: [{ kind: "post", postId: "p1" }, { kind: "text", body: "이거 봤어?" }] }).success).toBe(true);
  });

  it("카드만 보내거나, 순서가 반대거나, 셋 이상이면 거절", () => {
    expect(SendBody.safeParse({ items: [{ kind: "post", postId: "p1" }] }).success).toBe(false);
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "a" }, { kind: "post", postId: "p1" }] }).success).toBe(false);
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "a" }, { kind: "text", body: "b" }] }).success).toBe(false);
    expect(SendBody.safeParse({ items: [] }).success).toBe(false);
  });

  it("빈 메시지·1000자 넘는 메시지는 거절, 딱 1000자는 통과(D7)", () => {
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "   " }] }).success).toBe(false);
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "가".repeat(MESSAGE_MAX + 1) }] }).success).toBe(false);
    expect(SendBody.safeParse({ items: [{ kind: "text", body: "가".repeat(MESSAGE_MAX) }] }).success).toBe(true);
  });

  it("목록 미리보기: 마지막 글자(줄바꿈은 한 칸, 100자), 카드면 '글을 보냈어요'", () => {
    expect(previewOf([{ kind: "text", body: "  안녕\n\n잘 지내?  " }])).toBe("안녕 잘 지내?");
    expect(previewOf([{ kind: "text", body: "가".repeat(150) }])).toHaveLength(100);
    expect(POST_PREVIEW).toBe("글을 보냈어요");
  });

  it("카드와 첫 메시지는 1ms 차이로 카드가 먼저", () => {
    const [card, text] = sendTimes(2, Date.UTC(2026, 11, 8, 10, 0, 0, 0));
    expect(card).toBe("2026-12-08T10:00:00.000Z");
    expect(text).toBe("2026-12-08T10:00:00.001Z");
  });

  it("1분에 10개까지(D7)", () => {
    expect(withinSendLimit(SEND_PER_MINUTE - 1, 1)).toBe(true);
    expect(withinSendLimit(SEND_PER_MINUTE - 1, 2)).toBe(false);
    expect(withinSendLimit(SEND_PER_MINUTE, 1)).toBe(false);
  });
});

describe("보내기 규칙 4-4", () => {
  const ok = { status: "PUBLISHED", deleted_at: null, visibility: "public", author_id: "b" };
  it("글 카드는 받는 사람이 쓴 발행·공개 글만", () => {
    expect(cardAllowed(ok, "b")).toBe(true);
    expect(cardAllowed({ ...ok, visibility: "neighbor" }, "b")).toBe(true);
    expect(cardAllowed(ok, "c")).toBe(false);
    expect(cardAllowed({ ...ok, status: "DRAFT" }, "b")).toBe(false);
    expect(cardAllowed({ ...ok, deleted_at: "2026-12-01T00:00:00.000Z" }, "b")).toBe(false);
    expect(cardAllowed({ ...ok, visibility: "private" }, "b")).toBe(false);
    expect(cardAllowed(null, "b")).toBe(false);
  });

  it("차단은 운영자 → 나 → 상대 순으로 알려 준다", () => {
    expect(blockedBy({ admin_blocked: 0, i_blocked: 0, they_blocked: 0 })).toBeNull();
    expect(blockedBy({ admin_blocked: 1, i_blocked: 1, they_blocked: 1 })).toBe("admin");
    expect(blockedBy({ admin_blocked: 0, i_blocked: 1, they_blocked: 1 })).toBe("me");
    expect(blockedBy({ admin_blocked: 0, i_blocked: 0, they_blocked: 1 })).toBe("them");
  });

  it("읽음 기준선은 앞으로만 간다", () => {
    expect(laterRead(null, "2026-12-08T10:00:00.000Z")).toBe("2026-12-08T10:00:00.000Z");
    expect(laterRead("2026-12-08T11:00:00.000Z", "2026-12-08T10:00:00.000Z")).toBe("2026-12-08T11:00:00.000Z");
  });
});

describe("글 카드(R5·D5)", () => {
  it("작성자·제목·본문 앞부분(공백 정리)·대표 사진 주소", () => {
    expect(postCard(postRow())).toEqual({
      unavailable: false, postId: "p1", title: "비빔밥", excerpt: "오랜만에 시간을 내서", coverUrl: "/api/media/ph1",
      author: { id: "b", nickname: "서연", loginId: "seoyeon", avatarUrl: null },
    });
    expect(postCard(postRow({ p_cover: null }))).toMatchObject({ coverUrl: null });
  });

  it("지워졌거나 비공개·임시저장이면 '볼 수 없는 글'", () => {
    for (const over of [{ p_id: null }, { p_deleted: "2026-12-01T00:00:00.000Z" }, { p_visibility: "private" }, { p_status: "DRAFT" }]) {
      expect(postCard(postRow(over))).toEqual({ unavailable: true, postId: "p1" });
    }
  });

  it("글자 메시지에는 카드가 없다", () => {
    expect(postCard(message(1))).toBeNull();
  });
});

describe("목록·메시지 페이지", () => {
  it("방 목록: 20개 + 1이면 다음 위치를 준다", () => {
    const rows = Array.from({ length: ROOM_PAGE_SIZE + 1 }, (_, i) => room(i));
    const page = toRoomPage(rows);
    expect(page.items).toHaveLength(ROOM_PAGE_SIZE);
    const last = rows[ROOM_PAGE_SIZE - 1];
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: last.last_message_at, id: last.id });
    expect(toRoomPage(rows.slice(0, 3)).nextCursor).toBeNull();
  });

  it("방 한 줄: 상대·안 읽은 수·차단", () => {
    expect(toRoom(room(1, { unread: 3, they_blocked: 1 }))).toMatchObject({
      other: { id: "hana", nickname: "하나", loginId: "hana", avatarUrl: null }, unreadCount: 3, blockedBy: "them",
    });
  });

  it("메시지는 오래된 것부터 보여 주고, 다음 위치는 가장 오래된 것", () => {
    const rows = Array.from({ length: 4 }, (_, i) => message(i)); // newest first
    const page = toMessagePage(rows, 3);
    expect(page.items.map((m) => m.id)).toEqual(["m002", "m001", "m000"]);
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: rows[2].created_at, id: "m002" });
    expect(toMessagePage(rows, 10).nextCursor).toBeNull();
  });

  it("limit은 1~50, 없으면 30", () => {
    expect(messageLimit(undefined)).toBe(30);
    expect(messageLimit("50")).toBe(50);
    for (const bad of ["0", "51", "abc", ["1"]]) expect(() => messageLimit(bad)).toThrow(ApiError);
  });
});

describe("사람 찾기", () => {
  it("검색어 1~30자", () => {
    expect(UserSearchQuery.safeParse({ q: " 하나 " }).success).toBe(true);
    expect(UserSearchQuery.safeParse({ q: " " }).success).toBe(false);
    expect(UserSearchQuery.safeParse({}).success).toBe(false);
  });

  it("이름 검색은 LIKE 대신 instr(D1 LIKE 50바이트 제한, %·_ 는 글자 그대로)", () => {
    expect(startsWithSql("u.nickname")).toBe("instr(lower(u.nickname), lower(?)) = 1");
    expect(containsSql("ua.nickname")).toBe("instr(lower(ua.nickname), lower(?)) > 0");
    expect(startsWithSql("u.login_id")).not.toMatch(/LIKE/);
  });
});

describe("운영자", () => {
  const adminRow = (over: Partial<AdminRoomRow> = {}): AdminRoomRow => ({
    id: "a:b", last_message_at: null, admin_blocked: 0, a_hidden_at: null, b_hidden_at: null, created_at: "2026-12-08T10:00:00.000Z",
    sort_at: "2026-12-08T10:00:00.000Z", a_id: "a", a_nickname: "가", a_login_id: "a1", b_id: "b", b_nickname: "나", b_login_id: "b1",
    message_count: 2, reported: 0, ...over,
  });

  it("신고됨·차단됨·삭제됨(두 사람 모두 지움)", () => {
    expect(toAdminRoom(adminRow())).toMatchObject({ isReported: false, isBlocked: false, isDeleted: false, messageCount: 2 });
    expect(toAdminRoom(adminRow({ reported: 1, admin_blocked: 1 }))).toMatchObject({ isReported: true, isBlocked: true });
    expect(toAdminRoom(adminRow({ a_hidden_at: "x" })).isDeleted).toBe(false);
    expect(toAdminRoom(adminRow({ a_hidden_at: "x", b_hidden_at: "y" })).isDeleted).toBe(true);
  });

  it("차단·해제 사유는 2자 이상", () => {
    expect(() => parseInput(AdminBlockBody, { blocked: true, reason: "a" })).toThrow(ApiError);
    expect(parseInput(AdminBlockBody, { blocked: false, reason: " 오해 " })).toEqual({ blocked: false, reason: "오해" });
  });
});

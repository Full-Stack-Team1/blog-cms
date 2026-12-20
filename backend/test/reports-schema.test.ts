// 공용 신고 입력 검사·목록 모양 (button_action.md 8-2).
import { describe, expect, it } from "vitest";
import { decodeCursor } from "../src/http/cursor";
import {
  CreateReportBody,
  DETAIL_MAX,
  REASONS,
  REASON_LABELS,
  REPORT_PAGE_SIZE,
  ReportListQuery,
  KIND_TYPES,
  ResolveBody,
  ownTarget,
  parseReportId,
  reportTargetNotFound,
  toReportPage,
  type ReportRow,
} from "../src/routes/reports-schema";

const row = (i: number): ReportRow => ({
  id: `r${String(i).padStart(3, "0")}`,
  reporter_id: "a",
  target_type: "post",
  target_id: "p1",
  reason: "abuse",
  detail: null,
  status: "pending",
  resolved_by: null,
  resolved_at: null,
  resolve_reason: null,
  created_at: `2026-12-08T10:${String(59 - (i % 60)).padStart(2, "0")}:00.000Z`,
  reporter_name: "가",
  owner_id: "b",
  owner_name: "나",
  preview: "제목",
  room_id: null,
});

describe("신고하기 입력", () => {
  it("사유는 7개, 화면 이름과 같다", () => {
    expect(REASONS).toEqual(["spam", "abuse", "sexual", "privacy", "copyright", "illegal", "other"]);
    expect(Object.values(REASON_LABELS)).toEqual(["스팸·광고", "욕설·괴롭힘", "음란·선정적 내용", "개인정보 노출", "저작권 침해", "불법 정보", "기타"]);
  });

  it("대상 종류 5개는 입력으로 받고, 모르는 종류·사유는 400", () => {
    for (const targetType of ["post", "comment", "opinion", "dm_room", "dm_message"]) {
      expect(CreateReportBody.safeParse({ targetType, targetId: "x", reason: "spam" }).success).toBe(true);
    }
    expect(CreateReportBody.safeParse({ targetType: "user", targetId: "x", reason: "spam" }).success).toBe(false);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "boring" }).success).toBe(false);
  });

  it("대상 id는 id 모양만(빈 값·공백·65자 400)", () => {
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "", reason: "spam" }).success).toBe(false);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "a b", reason: "spam" }).success).toBe(false);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "a".repeat(65), reason: "spam" }).success).toBe(false);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "a".repeat(64), reason: "spam" }).success).toBe(true);
  });

  it("기타는 설명 2자 이상 필수, 빈 설명은 null, 500자까지", () => {
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "other" }).success).toBe(false);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "other", detail: " a " }).success).toBe(false);
    expect(CreateReportBody.parse({ targetType: "post", targetId: "x", reason: "other", detail: " 도배해요 " }).detail).toBe("도배해요");
    expect(CreateReportBody.parse({ targetType: "post", targetId: "x", reason: "spam", detail: "  " }).detail).toBeNull();
    expect(CreateReportBody.parse({ targetType: "post", targetId: "x", reason: "spam", detail: null }).detail).toBeNull();
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "spam", detail: "가".repeat(DETAIL_MAX) }).success).toBe(true);
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "spam", detail: "가".repeat(DETAIL_MAX + 1) }).success).toBe(false);
  });

  // The DB counts characters as SQLite length() does (code points), so "😀" is 1 there and must be 1 here (#156 review).
  it("글자 수는 DB와 같게 센다: 이모지 1개는 1자", () => {
    const other = (detail: string) => CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "other", detail }).success;
    expect(other("😀")).toBe(false);
    expect(other("  😀  ")).toBe(false);
    expect(other("😀😀")).toBe(true);
    expect(other("é")).toBe(true);
    expect(other("👨‍👩‍👧")).toBe(true);
    expect(other("😀".repeat(DETAIL_MAX))).toBe(true);
    expect(other("😀".repeat(DETAIL_MAX + 1))).toBe(false);
  });

  // SQLite length() stops at NUL, so "a\u0000b" would be 1 character in the DB CHECK (500 before this check).
  it("NUL 문자가 든 설명·처리 사유는 400", () => {
    const body = (reason: string, detail: string) => CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason, detail }).success;
    expect(body("other", "a\u0000b")).toBe(false);
    expect(body("spam", "\u0000")).toBe(false);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: "확인\u0000함" }).success).toBe(false);
  });

  it("모르는 칸은 400", () => {
    expect(CreateReportBody.safeParse({ targetType: "post", targetId: "x", reason: "spam", reporterId: "b" }).success).toBe(false);
  });
});

describe("받는 대상", () => {
  it("목록 탭: 댓글은 문장 의견, 대화는 대화방·메시지 신고를 함께", () => {
    expect(KIND_TYPES).toEqual({ post: ["post"], comment: ["comment", "opinion"], dm: ["dm_room", "dm_message"] });
    expect(ReportListQuery.safeParse({ kind: "dm" }).success).toBe(true);
    expect(ReportListQuery.safeParse({ kind: "chat" }).success).toBe(false);
  });

  it("찾을 수 없음·내 것 문구는 대상마다 따로", () => {
    expect(reportTargetNotFound("dm_room").message).toBe("신고할 대화방을 찾을 수 없어요.");
    expect(reportTargetNotFound("dm_message").message).toBe("신고할 메시지를 찾을 수 없어요.");
    expect(ownTarget("dm_message").message).toBe("내가 보낸 메시지는 신고할 수 없어요.");
    expect(reportTargetNotFound("post").status).toBe(404);
    expect(reportTargetNotFound("post").message).toBe("신고할 글을 찾을 수 없어요.");
    expect(reportTargetNotFound("comment").status).toBe(404);
    expect(reportTargetNotFound("comment").message).toBe("신고할 댓글을 찾을 수 없어요.");
    expect(ownTarget("post").status).toBe(400);
    expect(ownTarget("post").message).toBe("내가 쓴 글은 신고할 수 없어요.");
    expect(ownTarget("comment").status).toBe(400);
    expect(ownTarget("comment").message).toBe("내가 쓴 댓글은 신고할 수 없어요.");
  });
});

describe("관리자", () => {
  it("처리: 기각 또는 조치, 사유 2~500자", () => {
    expect(ResolveBody.safeParse({ action: "act", reason: "욕설 확인" }).success).toBe(true);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: " 문제없음 " }).success).toBe(true);
    expect(ResolveBody.safeParse({ action: "delete", reason: "욕설 확인" }).success).toBe(false);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: " a " }).success).toBe(false);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: "가".repeat(501) }).success).toBe(false);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: "😀" }).success).toBe(false);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: "😀😀" }).success).toBe(true);
    expect(ResolveBody.safeParse({ action: "dismiss", reason: "😀".repeat(500) }).success).toBe(true);
  });

  it("목록 거르기 값", () => {
    expect(ReportListQuery.safeParse({ targetType: "post", status: "pending", user: "hana" }).success).toBe(true);
    expect(ReportListQuery.safeParse({ status: "closed" }).success).toBe(false);
    expect(ReportListQuery.safeParse({ user: "a b" }).success).toBe(false);
    expect(ReportListQuery.safeParse({ sort: "old" }).success).toBe(false);
  });

  it("신고 id가 아닌 주소 값은 없는 신고와 같은 404", () => {
    expect(parseReportId("abc-123")).toBe("abc-123");
    expect(() => parseReportId("a b")).toThrow("신고를 찾을 수 없어요.");
  });

  it("20개 + 1이면 다음 위치, 20개 이하면 null", () => {
    const rows = Array.from({ length: REPORT_PAGE_SIZE + 1 }, (_, i) => row(i));
    const page = toReportPage(rows);
    expect(page.items).toHaveLength(REPORT_PAGE_SIZE);
    expect(page.items[0]).toMatchObject({
      targetType: "post", targetId: "p1", reason: "abuse", status: "pending", resolvedBy: null,
      reporterName: "가", ownerId: "b", ownerName: "나", preview: "제목", roomId: null,
    });
    const last = rows[REPORT_PAGE_SIZE - 1];
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: last.created_at, id: last.id });
    expect(toReportPage(rows.slice(0, REPORT_PAGE_SIZE)).nextCursor).toBeNull();
  });
});

// 운영자 예약 발행(utils/admin-scheduled.ts): 로컬 더미 목록·상세·사유 필수 취소.
import { describe, expect, it } from "vitest";
import { cancelSchedules, loadScheduledPost, loadScheduledPosts, untilText } from "../src/utils/admin-scheduled";

describe("예약 발행 (로컬 더미)", () => {
  it("여러 회원의 예약 글을 예약 시각이 가까운 순으로 보인다", async () => {
    const r = await loadScheduledPosts(1);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.total).toBe(9);
    expect(new Set(r.data.items.map((p) => p.authorId)).size).toBeGreaterThan(1);
    const times = r.data.items.map((p) => p.publishAt);
    expect([...times].sort()).toEqual(times);
  });

  it("상세는 본문을 같이 준다", async () => {
    const r = await loadScheduledPost("sp2");
    expect(r.ok && r.data.doc.type).toBe("doc");
    expect((await loadScheduledPost("없음")).ok).toBe(false);
  });

  it("사유 없이는 취소되지 않고, 사유를 적으면 목록에서 빠진다", async () => {
    expect(await cancelSchedules(["sp2"], "   ")).toEqual({ ok: false, error: "취소 사유를 5자 이상 써 주세요." });
    expect(await cancelSchedules(["sp2", "sp5"], "광고·홍보성 글")).toEqual({ ok: true, data: ["sp2", "sp5"] });
    const r = await loadScheduledPosts(1);
    expect(r.ok && r.data.items.some((p) => p.id === "sp2")).toBe(false);
    expect(await cancelSchedules(["sp2"], "다시 취소해 봄")).toEqual({ ok: false, error: "취소할 예약 글이 없어요." });
  });

  it("남은 때 문구", () => {
    const now = Date.parse("2026-12-11T00:00:00Z");
    expect(untilText("2026-12-11T02:00:00Z", now)).toBe("2시간 뒤");
    expect(untilText("2026-12-14T00:00:00Z", now)).toBe("3일 뒤");
    expect(untilText("2026-12-10T00:00:00Z", now)).toBe("곧 발행");
  });
});

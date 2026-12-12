// @vitest-environment jsdom
// 차단·활동정지 안내 (#477): 서버 403 본문 읽기, 창 글, Google 로그인 차단 주소.
import { describe, expect, it, vi } from "vitest";
import { announceSanction, onSanction, sanctionFromBody, sanctionFromLoginParams, sanctionLines } from "@/utils/sanction";

describe("sanctionFromBody", () => {
  it("reads BANNED and SUSPENDED with reason, days and until", () => {
    expect(sanctionFromBody({ error: "차단된 유저입니다.", code: "BANNED", reason: "사기", days: 7, until: "2026-12-19T00:00:00.000Z" })).toEqual({
      kind: "ban", reason: "사기", days: 7, until: "2026-12-19T00:00:00.000Z",
    });
    expect(sanctionFromBody({ code: "SUSPENDED", reason: "도배", days: null, until: null })).toEqual({ kind: "suspend", reason: "도배", days: null, until: null });
  });
  it("is null for other errors", () => {
    expect(sanctionFromBody({ code: "FORBIDDEN" })).toBeNull();
    expect(sanctionFromBody(null)).toBeNull();
  });
});

describe("sanctionLines", () => {
  it("writes 차단사유·차단기간 and 정지사유·정지기간, 영구 when no days", () => {
    expect(sanctionLines({ kind: "ban", reason: "사기", days: null, until: null })).toEqual({ title: "차단된 유저입니다.", reason: "차단사유 : 사기", period: "차단기간 : 영구" });
    const s = sanctionLines({ kind: "suspend", reason: "도배", days: 3, until: "2026-12-15T00:00:00.000Z" });
    expect(s.title).toBe("활동정지 유저입니다.");
    expect(s.reason).toBe("정지사유 : 도배");
    expect(s.period).toMatch(/^정지기간 : 3일 \(2026\.12\.1\d \d\d:\d\d까지\)$/);
  });
});

describe("announce / listen", () => {
  it("hands the sanction to every listener", () => {
    const seen = vi.fn();
    const off = onSanction(seen);
    announceSanction({ kind: "ban", reason: "r", days: 1, until: null });
    off();
    announceSanction({ kind: "ban", reason: "r", days: 1, until: null });
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

describe("sanctionFromLoginParams", () => {
  it("reads /login?error=banned&reason=&days=&until=", () => {
    expect(sanctionFromLoginParams(new URLSearchParams("error=banned&reason=%EC%82%AC%EA%B8%B0&days=7&until=2026-12-19T00:00:00.000Z"))).toEqual({
      kind: "ban", reason: "사기", days: 7, until: "2026-12-19T00:00:00.000Z",
    });
    expect(sanctionFromLoginParams(new URLSearchParams("error=banned&reason=x"))).toMatchObject({ days: null, until: null });
    expect(sanctionFromLoginParams(new URLSearchParams("error=failed"))).toBeNull();
  });
});

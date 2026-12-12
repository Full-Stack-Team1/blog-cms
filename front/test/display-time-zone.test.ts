// 관리 > 블로그 설정 "표시 시간" (유저 시나리오 B 블로그 설정 문제 1): 저장한 시간대로 시각을 그린다.
import { afterEach, describe, expect, it } from "vitest";
import { dashDateTime, dotDateTime, setDisplayTimeZone } from "@/utils/blog-view";

const AT = "2026-12-12T07:05:00.000Z";

describe("표시 시간", () => {
  afterEach(() => setDisplayTimeZone(undefined));
  it("Asia/Seoul이면 한국 시각", () => {
    setDisplayTimeZone("Asia/Seoul");
    expect(dotDateTime(AT)).toBe("2026. 12. 12. 16:05");
  });
  it("UTC면 UTC 시각, 날짜도 그 시간대로", () => {
    setDisplayTimeZone("UTC");
    expect(dotDateTime(AT)).toBe("2026. 12. 12. 07:05");
    expect(dashDateTime("2026-12-11T20:30:00.000Z")).toBe("2026-12-11 20:30");
    setDisplayTimeZone("Asia/Seoul");
    expect(dashDateTime("2026-12-11T20:30:00.000Z")).toBe("2026-12-12 05:30");
  });
  it("모르는 시간대는 이 컴퓨터 시간대로", () => {
    setDisplayTimeZone("Mars/Base");
    expect(() => dotDateTime(AT)).not.toThrow();
  });
});

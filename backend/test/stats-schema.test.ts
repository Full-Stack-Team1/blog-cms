// 통계 입력·날짜·유입 (stats-schema.ts).
import { describe, expect, it } from "vitest";
import {
  deviceOf, toInflow, SEARCH_LIST, SNS_LIST,
  addDays, channelOf, cleanReferrer, dayStartUtc, daysUntil, keywordOf, kstDay, parseReferrerQuery, parseStatsQuery, periodLabels,
  STATS_COUNT_MAX, toChannels, toKeywords, weekStart,
} from "../src/routes/stats-schema";

const status = (f: () => unknown) => { try { f(); } catch (e) { return (e as { status: number }).status; } return 0; };

describe("한국 날짜", () => {
  it("UTC 15시는 한국 다음 날", () => {
    expect(kstDay(new Date("2026-12-09T14:59:59Z"))).toBe("2026-12-09");
    expect(kstDay(new Date("2026-12-09T15:00:00Z"))).toBe("2026-12-10");
  });
  it("하루 시작은 전날 UTC 15시", () => expect(dayStartUtc("2026-12-10")).toBe("2026-12-09T15:00:00.000Z"));
  it("날짜 더하기·n일 목록", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysUntil("2026-12-09", 3)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
  });
  it("주는 월요일부터", () => {
    expect(weekStart("2026-12-09")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });
});

describe("유입", () => {
  it("다른 사이트 http(s) 주소만 남김", () => {
    expect(cleanReferrer("https://www.google.com/search?q=a", "blog.test")).toBe("https://www.google.com/search?q=a");
    expect(cleanReferrer("https://blog.test/blog", "blog.test")).toBeNull();
    expect(cleanReferrer("javascript:alert(1)", "blog.test")).toBeNull();
    expect(cleanReferrer("아무거나", "blog.test")).toBeNull();
    expect(cleanReferrer(`https://a.com/${"x".repeat(600)}`, "blog.test")).toBeNull();
    expect(cleanReferrer("https://u:p@a.com/", "blog.test")).toBe("https://a.com/");
  });
  it("검색·SNS·기타", () => {
    expect(channelOf("https://search.naver.com/search.naver?query=a")).toBe("검색");
    expect(channelOf("https://www.google.co.kr/")).toBe("검색");
    expect(channelOf("https://m.facebook.com/x")).toBe("SNS");
    expect(channelOf("https://x.com/a")).toBe("SNS");
    expect(channelOf("https://notx.com/a")).toBe("기타");
    expect(channelOf(null)).toBe("기타");
  });
  it("검색어는 검색 사이트 주소에서만", () => {
    expect(keywordOf("https://search.naver.com/search.naver?query=%EB%B0%94%EB%8B%A4")).toBe("바다");
    expect(keywordOf("https://www.google.com/search?q=+%EA%BD%83+")).toBe("꽃");
    expect(keywordOf("https://example.com/?q=a")).toBeNull();
  });
  it("채널 %는 합이 100", () => {
    const c = toChannels([{ referrer: "https://www.google.com/", n: 1 }, { referrer: "https://x.com/", n: 1 }, { referrer: null, n: 1 }]);
    expect(c.reduce((a, b) => a + b.percent, 0)).toBe(100);
    expect(c.map((x) => x.name)).toEqual(["검색", "SNS", "기타"]);
    expect(toChannels([]).every((x) => x.percent === 0)).toBe(true);
  });
  it("키워드는 많은 것부터 합쳐서", () => {
    expect(toKeywords([
      { referrer: "https://www.google.com/search?q=a", n: 1 },
      { referrer: "https://www.bing.com/search?q=b", n: 3 },
      { referrer: "https://search.daum.net/search?q=a", n: 1 },
    ])).toEqual([{ word: "b", count: 3 }, { word: "a", count: 2 }]);
  });
});

describe("통계 입력", () => {
  const today = "2026-12-09";
  it("기본값", () => expect(parseStatsQuery({}, today)).toEqual({ metric: "views", period: "day", to: today, count: 21 }));
  it("이상한 값은 400", () => {
    expect(status(() => parseStatsQuery({ metric: "likes" }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ period: "year" }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ to: "2026-02-30" }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ to: "2026-12-10" }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ count: "0" }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ count: String(STATS_COUNT_MAX + 1) }, today))).toBe(400);
    expect(status(() => parseStatsQuery({ metric: ["views", "visitors"] }, today))).toBe(400);
  });
  it("date도 to로 받음", () => expect(parseStatsQuery({ date: "2026-12-01" }, today).to).toBe("2026-12-01"));
  it("기간 이름표", () => {
    expect(periodLabels("day", today, 2)).toEqual({ labels: ["2026-12-08", "2026-12-09"], from: "2026-12-08" });
    expect(periodLabels("week", today, 2)).toEqual({ labels: ["2026-11-30", "2026-12-07"], from: "2026-11-30" });
    expect(periodLabels("month", "2026-01-15", 3)).toEqual({ labels: ["2025-11", "2025-12", "2026-01"], from: "2025-11-01" });
  });
  it("유입 경로 입력", () => {
    expect(parseReferrerQuery({})).toEqual({ days: 3, sort: "latest" });
    expect(status(() => parseReferrerQuery({ days: "31" }))).toBe(400);
    expect(status(() => parseReferrerQuery({ sort: "x" }))).toBe(400);
  });
});

describe("유입 상세 표 · 디바이스 (2026-12-11)", () => {
  it("검색·SNS 이름별로 세고, 주소 없으면 직접 유입, 다른 사이트는 기타 유입", () => {
    const t = toInflow([
      { referrer: "https://search.naver.com/search?query=a", n: 3 },
      { referrer: "https://www.google.co.kr/", n: 2 },
      { referrer: "https://duckduckgo.com/", n: 1 },
      { referrer: "https://story.kakao.com/x", n: 1 },
      { referrer: "https://t.co/abc", n: 4 },
      { referrer: "https://www.youtube.com/watch", n: 1 },
      { referrer: "https://example.com/", n: 5 },
      { referrer: null, n: 7 },
    ], []);
    expect(t.search.map((r) => r.name)).toEqual(SEARCH_LIST);
    expect(t.sns.map((r) => r.name)).toEqual(SNS_LIST);
    const count = (rows: { name: string; count: number }[], name: string) => rows.find((r) => r.name === name)?.count;
    expect([count(t.search, "네이버 검색"), count(t.search, "구글 검색"), count(t.search, "기타 검색")]).toEqual([3, 2, 1]);
    expect([count(t.sns, "카카오스토리"), count(t.sns, "카카오톡"), count(t.sns, "트위터"), count(t.sns, "유튜브")]).toEqual([1, 0, 4, 1]);
    expect(t.other).toEqual([{ name: "직접 유입", count: 7 }, { name: "기타 유입", count: 5 }]);
    expect(t.device).toEqual([{ name: "PC", percent: 0 }, { name: "모바일", percent: 0 }]);
  });
  it("디바이스는 기록된 읽기만으로 퍼센트(합 100)", () => {
    const t = toInflow([], [{ device: "pc", n: 2 }, { device: "mobile", n: 1 }, { device: null, n: 9 }]);
    expect(t.device).toEqual([{ name: "PC", percent: 66.7 }, { name: "모바일", percent: 33.3 }]);
  });
  it("User-Agent로 PC·모바일", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-S918N) Chrome/120 Mobile Safari/537.36")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36")).toBe("pc");
    expect(deviceOf(undefined)).toBeNull();
  });
});

// 스팸 필터 입력 검사·걸리는 조건·차단된 댓글 모양 (#329 ②).
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/http/errors";
import { parseInput } from "../src/http/validate";
import {
  EMPTY_FILTERS, SPAM_LIST_MAX, SpamFiltersBody, caughtBy, matchSpam, parseBlockedPage, parseSavedFilters, toBlockedComment, withoutScheme,
} from "../src/routes/spam-filters-schema";

const ok = (value: unknown) => SpamFiltersBody.safeParse(value).success;
const body = (patch: Record<string, unknown>) => ({ ip: [], site: [], body: [], name: [], ...patch });
const writer = (text: string, more: Partial<{ ip: string | null; nickname: string | null; loginId: string | null }> = {}) => ({
  text, ip: null, nickname: "보통사람", loginId: "normal01", ...more,
});

describe("PUT /api/blog/spam-filters 입력", () => {
  it("네 칸 모두 있어야 하고, 앞뒤 공백은 지운다", () => {
    expect(parseInput(SpamFiltersBody, body({ body: ["  광고 "] })).body).toEqual(["광고"]);
    expect(ok({ ip: [], site: [], body: [] })).toBe(false);
    expect(ok(body({ extra: [] }))).toBe(false);
  });

  it("빈 값·같은 값(대소문자 무시)·개수 넘침은 400", () => {
    expect(ok(body({ body: ["  "] }))).toBe(false);
    expect(ok(body({ site: ["Example.com", "example.COM"] }))).toBe(false);
    expect(ok(body({ body: Array.from({ length: SPAM_LIST_MAX }, (_, i) => `w${i}`) }))).toBe(true);
    expect(ok(body({ body: Array.from({ length: SPAM_LIST_MAX + 1 }, (_, i) => `w${i}`) }))).toBe(false);
  });

  it("길이: ip 45 · site 200 · body 50 · name 30자(아이디 최대)", () => {
    expect(ok(body({ ip: ["0000:0000:0000:0000:0000:ffff:255.255.255.255"] }))).toBe(true);   // 45자 IPv6
    expect(ok(body({ ip: ["1".repeat(46)] }))).toBe(false);
    expect(ok(body({ site: ["a".repeat(200)] }))).toBe(true);
    expect(ok(body({ site: ["a".repeat(201)] }))).toBe(false);
    expect(ok(body({ body: ["가".repeat(50)] }))).toBe(true);
    expect(ok(body({ body: ["가".repeat(51)] }))).toBe(false);
    expect(ok(body({ name: ["가".repeat(30)] }))).toBe(true);
    expect(ok(body({ name: ["가".repeat(31)] }))).toBe(false);
  });

  it("ip는 IPv4·IPv6 주소만(#375 리뷰: 글자 모양이 아니라 주소로)", () => {
    expect(ok(body({ ip: ["203.0.113.7", "2001:db8::1", "::FFFF:1.2.3.4", " 10.0.0.1 "] }))).toBe(true);
    for (const bad of ["1.2.3.4/24", "local host", "abc.example", "abc.def", "...", ":::", "1.2.3", "256.1.1.1", "fe80::1%eth0"]) {
      expect(ok(body({ ip: [bad] })), bad).toBe(false);
    }
    const r = SpamFiltersBody.safeParse(body({ ip: ["abc.def"] }));
    expect(r.success ? "" : r.error.issues[0]?.message).toBe("IP 주소 형식이 아니에요.");
  });

  it("오류 문구는 한국어", () => {
    try {
      parseInput(SpamFiltersBody, body({ name: ["", "a"] }));
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(JSON.stringify((error as ApiError).extra)).toContain("이름 필터에 빈 값은 넣을 수 없어요.");
      return;
    }
    throw new Error("400이어야 함");
  });
});

describe("걸리는 조건 matchSpam (대소문자 무시)", () => {
  const filters = { ip: ["203.0.113.7"], site: ["example.com"], body: ["광고", "Casino"], name: ["Spammer", "badid"] };

  it("안 걸리면 빈 목록", () => {
    expect(matchSpam(filters, writer("좋은 글이네요"))).toEqual([]);
    expect(matchSpam(EMPTY_FILTERS, writer("광고 https://example.com", { ip: "203.0.113.7", nickname: "spammer" }))).toEqual([]);
  });

  it("ip는 같을 때만, IP를 모르면 안 걸림", () => {
    expect(matchSpam(filters, writer("hi", { ip: "203.0.113.7" }))).toEqual(["ip"]);
    expect(matchSpam(filters, writer("hi", { ip: "203.0.113.70" }))).toEqual([]);
    expect(matchSpam(filters, writer("hi", { ip: null }))).toEqual([]);
    expect(matchSpam({ ...filters, ip: ["2001:DB8::1"] }, writer("hi", { ip: "2001:db8::1" }))).toEqual(["ip"]);
  });

  it("site는 http(s)://·www.를 양쪽에서 떼고 들어 있으면", () => {
    for (const text of ["https://www.example.com/a", "http://EXAMPLE.com", "www.example.com 보세요", "example.com"]) {
      expect(matchSpam(filters, writer(text))).toEqual(["site"]);
    }
    expect(matchSpam({ ...filters, site: ["https://www.example.com"] }, writer("example.com/b"))).toEqual(["site"]);
    expect(matchSpam(filters, writer("examp1e.com"))).toEqual([]);
    expect(matchSpam({ ...filters, site: ["https://"] }, writer("https://a.b"))).toEqual([]);
  });

  it("body는 들어 있으면, name은 별명 또는 아이디와 같으면", () => {
    expect(matchSpam(filters, writer("무료 광고합니다"))).toEqual(["body"]);
    expect(matchSpam(filters, writer("best CASINO"))).toEqual(["body"]);
    expect(matchSpam(filters, writer("hi", { nickname: "SPAMMER" }))).toEqual(["name"]);
    expect(matchSpam(filters, writer("hi", { loginId: "badid" }))).toEqual(["name"]);
    expect(matchSpam(filters, writer("hi", { nickname: "spammer2" }))).toEqual([]);
    expect(matchSpam(filters, writer("hi", { nickname: null, loginId: null }))).toEqual([]);
  });

  it("여러 칸이 걸리면 ip·site·body·name 순서로 모두", () => {
    expect(matchSpam(filters, writer("광고 example.com", { ip: "203.0.113.7", nickname: "spammer" }))).toEqual(["ip", "site", "body", "name"]);
  });

  it("withoutScheme", () => {
    expect(withoutScheme("HTTPS://WWW.Example.com/X")).toBe("example.com/x");
  });
});

describe("저장한 필터 읽기·차단 목록", () => {
  it("없거나 망가진 값은 빈 목록", () => {
    expect(parseSavedFilters(null)).toEqual(EMPTY_FILTERS);
    expect(parseSavedFilters("{")).toEqual(EMPTY_FILTERS);
    expect(parseSavedFilters(JSON.stringify({ body: ["a", 1], ip: "x" }))).toEqual({ ip: [], site: [], body: ["a"], name: [] });
  });

  it("page는 1 이상의 숫자", () => {
    expect(parseBlockedPage({})).toBe(1);
    expect(parseBlockedPage({ page: "3" })).toBe(3);
    for (const page of ["0", "-1", "a", ["1", "2"]]) expect(() => parseBlockedPage({ page })).toThrow(ApiError);
  });

  it("줄 = ManageComment + spam(알 수 없는 값은 버림)", () => {
    const row = {
      id: "c1", post_id: "p1", post_title: "글", parent_id: null, user_id: "u1", nickname: "s", text: "광고",
      created_at: "2026-12-10T00:00:00.000Z", deleted_at: "2026-12-10T00:00:00.000Z", reply_count: 0, quote: null, spam: '["body","x","name"]',
    };
    expect(toBlockedComment(row)).toEqual({
      id: "c1", postId: "p1", postTitle: "글", parentId: null, userId: "u1", nickname: "s", text: "광고",
      at: "2026-12-10T00:00:00.000Z", deletedAt: "2026-12-10T00:00:00.000Z", replyCount: 0, quote: null, spam: ["body", "name"],
    });
    expect(toBlockedComment({ ...row, spam: "{" }).spam).toEqual([]);
  });
});

describe("caughtBy (쓰기·고치기 공통, #375 리뷰)", () => {
  const saved = JSON.stringify({ ip: ["203.0.113.7"], site: [], body: ["광고"], name: ["badid"] });
  const input = { text: "고쳐서 넣은 광고", ip: null, writer: { nickname: "보통", login_id: "normal01" } };
  it("켜져 있고 글 주인이 아니면 걸린 칸", () => {
    expect(caughtBy(true, "owner", "writer", saved, input)).toEqual(["body"]);
    expect(caughtBy(true, "owner", "writer", saved, { ...input, text: "깨끗", ip: "203.0.113.7" })).toEqual(["ip"]);
    expect(caughtBy(true, "owner", "writer", saved, { ...input, text: "깨끗", writer: { nickname: null, login_id: "BadId" } })).toEqual(["name"]);
  });
  it("꺼져 있거나 글 주인 본인이거나 필터가 없으면 안 걸림", () => {
    expect(caughtBy(false, "owner", "writer", saved, input)).toEqual([]);
    expect(caughtBy(true, "owner", "owner", saved, input)).toEqual([]);
    expect(caughtBy(true, "owner", "writer", undefined, input)).toEqual([]);
    expect(caughtBy(true, "owner", "writer", "{", input)).toEqual([]);
  });
});

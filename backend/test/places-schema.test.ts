// 장소 검색 (api/places.ts): inputs and turning the Naver·Google answers into results.
import { describe, expect, it } from "vitest";
import { cleanText, fromGoogle, fromNaver, parseProvider, parseQuery, safeLink } from "../src/routes/places-schema";

describe("inputs", () => {
  it("provider is naver by default, google allowed, others refused", () => {
    expect(parseProvider(undefined)).toBe("naver");
    expect(parseProvider("google")).toBe("google");
    expect(() => parseProvider("kakao")).toThrow();
  });
  it("query is 2–100 characters after trimming", () => {
    expect(parseQuery("  서울   역 ")).toBe("서울 역");
    expect(() => parseQuery("a")).toThrow();
    expect(() => parseQuery("x".repeat(101))).toThrow();
    expect(() => parseQuery(["a", "b"])).toThrow();
  });
});

describe("naver", () => {
  it("turns items into places, dropping bad points and tags", async () => {
    const places = await fromNaver({ items: [
      { title: "<b>서울</b>역 &amp; 광장", roadAddress: "서울 중구 한강대로 405", category: "기차역", mapx: "1269706000", mapy: "375546000", link: "https://map.naver.com/x" },
      { title: "좌표없음", mapx: "", mapy: "" },
      { title: "나쁜링크", mapx: "1269706000", mapy: "375546000", link: "javascript:alert(1)" },
    ] });
    expect(places).toHaveLength(2);
    expect(places[0]).toMatchObject({ name: "서울역 & 광장", address: "서울 중구 한강대로 405", lat: 37.5546, lng: 126.9706, provider: "naver", url: "https://map.naver.com/x" });
    expect(places[0].id).toMatch(/^naver:[0-9a-f]{20}$/);
    expect(places[1].url).toBe("");
  });
  it("gives nothing for an odd answer", async () => {
    expect(await fromNaver(null)).toEqual([]);
    expect(await fromNaver({ items: "x" })).toEqual([]);
  });
});

describe("google", () => {
  it("turns places into results", () => {
    const places = fromGoogle({ places: [
      { id: "abc", displayName: { text: "카페 하루" }, formattedAddress: "서울", location: { latitude: 37.5, longitude: 127 }, primaryType: "coffee_shop", googleMapsUri: "https://maps.google.com/?cid=1" },
      { id: "nolocation", displayName: { text: "x" } },
    ] });
    expect(places).toEqual([{ id: "google:abc", name: "카페 하루", address: "서울", category: "카페", lat: 37.5, lng: 127, provider: "google", url: "https://maps.google.com/?cid=1" }]);
  });
});

describe("helpers", () => {
  it("cleanText strips tags and entities", () => {
    expect(cleanText("<b>a</b> &lt;b&gt;")).toBe("a <b>");
  });
  it("safeLink keeps only https on allowed hosts", () => {
    expect(safeLink("http://map.naver.com", /naver\.com$/)).toBe("");
    expect(safeLink("https://evil.com/naver.com", /naver\.com$/)).toBe("");
  });
});

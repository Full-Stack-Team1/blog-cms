// 링크 주소: 앞부분 없이 적어도 https://가 붙고, 주소가 아닌 글자는 막는다(팀장 2026-12-16).
import { describe, expect, it } from "vitest";
import { webAddress } from "../src/utils/web-address";

describe("webAddress", () => {
  it.each([
    ["www.naver.com", "https://www.naver.com"], [" naver.com/a?b=1 ", "https://naver.com/a?b=1"],
    ["http://naver.com", "http://naver.com"], ["HTTPS://naver.com", "HTTPS://naver.com"],
  ])("%s", (typed, address) => expect(webAddress(typed)).toBe(address));
  it.each(["", "https://", "네이버", "naver com", "javascript:alert(1)", "ftp://naver.com", "mailto:a@naver.com"])("막음: %s", (typed) => expect(webAddress(typed)).toBeNull());
});

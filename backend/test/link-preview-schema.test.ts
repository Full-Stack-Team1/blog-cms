// 링크 카드 미리보기 검사·뽑기 (button_action.md 2-7, #342).
import { describe, expect, it } from "vitest";
import { parseInput } from "../src/http/validate";
import { ApiError } from "../src/http/errors";
import {
  LinkPreviewBody,
  cleanText,
  extractPreview,
  isPublicIPv4,
  isPublicIPv6,
  isPublicIp,
  openableUrl,
} from "../src/routes/link-preview-schema";
import { docIssues, plainText } from "../src/routes/post-document";

const messagesOf = (body: unknown): string[] => {
  try {
    parseInput(LinkPreviewBody, body);
    return [];
  } catch (error) {
    if (error instanceof ApiError) return ((error.extra?.fields ?? []) as { message: string }[]).map((f) => f.message);
    throw error;
  }
};

describe("주소 검사(접속 전)", () => {
  it("http·https, 포트 80·443(또는 없음)만", () => {
    expect(openableUrl("https://example.com/a?b=1")?.href).toBe("https://example.com/a?b=1");
    expect(openableUrl("http://example.com:80/")).not.toBeNull();
    expect(openableUrl("https://example.com:443/")).not.toBeNull();
    for (const bad of ["ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "https://example.com:8080/", "http://example.com:22/", "not a url", ""]) {
      expect(openableUrl(bad)).toBeNull();
    }
  });
  it("아이디·비밀번호가 든 주소, localhost·내부 이름은 거절", () => {
    for (const bad of ["https://user:pass@example.com/", "https://user@example.com/", "http://localhost/", "http://LOCALHOST./", "http://printer.local/", "http://db.internal/", "http://a.localdomain/"]) {
      expect(openableUrl(bad)).toBeNull();
    }
  });
  it("본문: 빈 값·글자 아님·2049자·모르는 칸은 400", () => {
    expect(messagesOf({ url: "https://example.com" })).toEqual([]);
    expect(messagesOf({ url: "   " })).toEqual(["주소를 입력해 주세요."]);
    expect(messagesOf({ url: 1 })).toEqual(["주소를 글자로 보내 주세요."]);
    expect(messagesOf({ url: `https://a.com/${"a".repeat(2040)}` })).toEqual(["주소는 2048자까지 쓸 수 있어요."]);
    expect(messagesOf({ url: "https://a.com", x: 1 }).length).toBe(1);
  });
});

describe("사설·내부 IP 판정", () => {
  it("IPv4 공개 주소만 통과", () => {
    for (const ok of ["1.1.1.1", "8.8.8.8", "93.184.216.34", "172.32.0.1", "100.128.0.1", "192.169.0.1"]) expect(isPublicIPv4(ok)).toBe(true);
    for (const bad of ["0.0.0.0", "10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "100.64.0.1", "192.0.0.8", "198.18.0.1", "224.0.0.1", "255.255.255.255", "256.1.1.1", "1.2.3"]) {
      expect(isPublicIPv4(bad)).toBe(false);
    }
  });
  it("IPv6 내부 주소와 IPv4 사상 주소", () => {
    expect(isPublicIPv6("2606:4700:4700::1111")).toBe(true);
    for (const bad of ["::", "::1", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:7f00:1", "2001:db8::1", "zz::1"]) {
      expect(isPublicIPv6(bad)).toBe(false);
    }
    expect(isPublicIPv6("::ffff:8.8.8.8")).toBe(true);
  });
  it("IPv4를 담는 다른 형식·전역 주소 밖은 막음(#343 리뷰)", () => {
    const inside = ["64:ff9b::7f00:1", "64:ff9b::a00:1", "64:ff9b::8.8.8.8", "::7f00:1", "::127.0.0.1", "2002:7f00:1::1", "2002:808:808::1", "::ffff:0:7f00:1"];
    const outside = ["fec0::1", "100::1", "2001::1", "2001:0:4136:e378::1", "4000::1", "1fff::1"];
    for (const bad of [...inside, ...outside]) expect(isPublicIPv6(bad)).toBe(false);
    for (const good of ["2001:4860:4860::8888", "2a00:1450::1", "2600::1"]) expect(isPublicIPv6(good)).toBe(true);
    expect(isPublicIPv4("192.88.99.1")).toBe(false);
    expect(isPublicIp("::1")).toBe(false);
    expect(isPublicIp("8.8.8.8")).toBe(true);
  });
});

describe("HTML에서 뽑기", () => {
  const page = new URL("https://news.example.com/a/b");
  it("og 태그 먼저, 속성 순서 상관없이, 상대 이미지 주소는 풀기", () => {
    const html = `<head><title>제목 태그</title>
      <meta content="오지 &amp; 설명" property="og:description">
      <meta property="og:title" content="OG 제목">
      <meta property='og:image' content='/img/c.png'>
      <meta property="og:site_name" content="뉴스">`;
    expect(extractPreview(html, page)).toEqual({ title: "OG 제목", description: "오지 & 설명", image: "https://news.example.com/img/c.png", siteName: "뉴스" });
  });
  it("og가 없으면 <title>·description, 사이트 이름은 호스트", () => {
    const html = `<title>  일반
      제목 </title><meta name="description" content="설명입니다">`;
    expect(extractPreview(html, page)).toEqual({ title: "일반 제목", description: "설명입니다", image: null, siteName: "news.example.com" });
  });
  it("글자만: 태그 지우고 엔티티 풀고 길이 자르기, javascript: 이미지는 null", () => {
    const html = `<title>&lt;b&gt;굵게&lt;/b&gt; &#x1F600; ${"가".repeat(200)}</title><meta property="og:image" content="javascript:alert(1)">`;
    const out = extractPreview(html, page);
    expect(out.title?.length).toBe(100);
    expect(out.title?.startsWith("<b>굵게</b> 😀")).toBe(true);
    expect(out.image).toBeNull();
    expect(cleanText("<script>x</script>a\u0000b", 10)).toBe("x a b");
    expect(cleanText("   ", 10)).toBeNull();
  });
  it("길이는 UTF-16 단위(본문 oglink 검사와 같음), 이모지는 반으로 안 자름(#300 검토)", () => {
    const smile = String.fromCodePoint(0x1f600);
    expect(cleanText("가".repeat(99) + smile, 100)).toBe("가".repeat(99));
    expect(cleanText("가".repeat(98) + smile, 100)).toBe("가".repeat(98) + smile);
    expect(cleanText(smile.repeat(60), 100)?.length).toBe(100);
  });
  it("아무것도 없으면 제목은 주소", () => {
    expect(extractPreview("<p>hi</p>", page).title).toBe("https://news.example.com/a/b");
  });
});

describe("본문 oglink 노드(#342)", () => {
  const card = (attrs: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ type: "doc", content: [{ type: "oglink", attrs, ...extra }] });
  it("모양이 맞으면 통과, 검색 글자에 제목·설명", () => {
    const doc = card({ url: "https://example.com", title: "카드 제목", description: "카드 설명", image: null, siteName: "예시" });
    expect(docIssues(doc)).toEqual([]);
    expect(plainText(doc as never)).toBe("카드 제목\n카드 설명");
  });
  it("주소 없음·http 아님·이미지 javascript·제목 101자·안에 내용 → 400", () => {
    expect(docIssues(card({ title: "t" }))[0]?.message).toBe("링크 카드 주소는 http:// 또는 https://로 시작해야 합니다.");
    expect(docIssues(card({ url: "javascript:alert(1)" })).length).toBeGreaterThan(0);
    expect(docIssues(card({ url: "https://a.com", image: "javascript:x" })).length).toBe(1);
    expect(docIssues(card({ url: "https://a.com", title: "가".repeat(101) })).length).toBe(1);
    expect(docIssues(card({ url: "https://a.com" }, { content: [] })).length).toBe(1);
    expect(docIssues(card({ url: "https://a.com", onclick: "x" })).length).toBe(1);
  });
});

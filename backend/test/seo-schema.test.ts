import { describe as group, expect, it } from "vitest";
import {
  DESCRIPTION_MAX, SSR_HEAD, describe, docToHtml, homeListHtml, homeMetaTags, postArticleHtml, postKey, postMetaTags, postUrlOf, topPhotoId, topPhotoPreload,
} from "../src/routes/seo-schema";

const row = {
  id: "3f9a2c1b-0000-4000-8000-000000000000",
  slug: "첫-여행-후기-3f9a2c1b",
  title: '첫 "여행" <후기>',
  excerpt: "바다를\n  보러 갔어요.",
  cover: "m1",
  nickname: "성원",
  published_at: "2026-12-10T01:00:00.000Z",
};

group("글 주소 읽기(postKey)", () => {
  it("id·슬러그(한글은 주소에서 풀어서)를 읽는다", () => {
    expect(postKey(`/blog/p/${row.id}`)).toBe(row.id);
    expect(postKey(`/blog/p/${encodeURIComponent(row.slug)}`)).toBe(row.slug);
    expect(postKey(`/blog/p/${encodeURIComponent(row.slug)}/anything`)).toBe(row.slug);
  });
  it("글 주소가 아니거나 이상하면 null", () => {
    expect(postKey("/blog/u/1")).toBeNull();
    expect(postKey("/blog/p/")).toBeNull();
    expect(postKey("/blog/p/%E0%A4%A")).toBeNull();
    expect(postKey(`/blog/p/${"a".repeat(81)}`)).toBeNull();
    expect(postKey("/blog/p/a%20b")).toBeNull();
  });
});

group("설명 한 줄(describe)", () => {
  it("줄바꿈·겹친 공백을 한 칸으로", () => expect(describe(row.excerpt)).toBe("바다를 보러 갔어요."));
  it(`${DESCRIPTION_MAX}자를 넘으면 자르고 …`, () => {
    const d = describe("가".repeat(400));
    expect(d).toHaveLength(DESCRIPTION_MAX);
    expect(d.endsWith("…")).toBe(true);
  });
});

group("메타 태그(postMetaTags)", () => {
  const html = postMetaTags("https://blog.example", row);
  it("주소는 슬러그로, 한글은 주소용으로 바꾼다", () => {
    const url = postUrlOf("https://blog.example", row.slug);
    expect(url).toBe(`https://blog.example/blog/p/${encodeURIComponent(row.slug)}`);
    expect(html).toContain(`<link rel="canonical" href="${url}" />`);
    expect(html).toContain(`<meta property="og:url" content="${url}" />`);
  });
  it("제목의 따옴표·꺾쇠는 HTML로 새지 않는다", () => {
    expect(html).toContain('<meta property="og:title" content="첫 &quot;여행&quot; &lt;후기&gt;" />');
    expect(html).not.toContain("<후기>");
  });
  it("대표 사진이 있으면 og:image와 큰 카드", () => {
    expect(html).toContain('<meta property="og:image" content="https://blog.example/api/media/m1" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });
  it("사진·슬러그·본문이 없으면 id 주소, 작은 카드, 글쓴이로 설명", () => {
    const bare = postMetaTags("https://blog.example", { ...row, slug: null, cover: null, excerpt: "" });
    expect(bare).toContain(`/blog/p/${row.id}`);
    expect(bare).not.toContain("og:image");
    expect(bare).toContain('<meta name="twitter:card" content="summary" />');
    expect(bare).toContain('<meta property="og:description" content="성원님의 글" />');
  });
});

group("검색 허용을 끈 글", () => {
  it("미리보기 태그는 그대로, noindex를 더한다", () => {
    const html = postMetaTags("https://blog.example", { ...row, allow_search: 0 });
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('property="og:title"');
  });
  it("검색 허용이면 noindex 없음", () => {
    expect(postMetaTags("https://blog.example", { ...row, allow_search: 1 })).not.toContain("noindex");
  });
});

group("기본 공유 이미지(운영자 사이트 정보)", () => {
  it("대표 사진이 없는 글은 사이트 공유 이미지를 og:image로", () => {
    const html = postMetaTags("https://blog.example", { ...row, cover: null }, "share-1");
    expect(html).toContain('<meta property="og:image" content="https://blog.example/api/media/share-1" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });
  it("대표 사진이 있으면 그 사진이 먼저", () => {
    expect(postMetaTags("https://blog.example", row, "share-1")).toContain("/api/media/m1");
  });
});

group("첫 화면 태그(homeMetaTags)", () => {
  it("사이트 설명·공유 이미지·첫 화면 주소", () => {
    const html = homeMetaTags("https://blog.example", '글 쓰는 "블로그"', "share-1");
    expect(html).toContain('<link rel="canonical" href="https://blog.example/blog" />');
    expect(html).toContain('<meta property="og:type" content="website" />');
    expect(html).toContain('<meta property="og:description" content="글 쓰는 &quot;블로그&quot;" />');
    expect(html).toContain('<meta property="og:image" content="https://blog.example/api/media/share-1" />');
  });
  it("공유 이미지가 없으면 og:image 없이 작은 카드", () => {
    const html = homeMetaTags("https://blog.example", "설명", null);
    expect(html).not.toContain("og:image");
    expect(html).toContain('<meta name="twitter:card" content="summary" />');
  });
});


group("SSR 본문 HTML(docToHtml)", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "소제목" }] },
      { type: "paragraph", content: [
        { type: "text", text: "굵게", marks: [{ type: "bold" }] },
        { type: "text", text: "a<b", marks: [{ type: "code" }] },
        { type: "text", text: " <script>alert(1)</script> " },
        { type: "text", text: "링크", marks: [{ type: "link", attrs: { href: "https://example.com/a?b=1&c=2" } }] },
        { type: "text", text: "나쁜", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
        { type: "hardBreak" },
      ] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "하나" }] }] }] },
      { type: "image", attrs: { src: "photo:abc_1", alt: '"사진"', width: 800, height: 600 } },
      { type: "image", attrs: { src: "http://evil/x.png" } },
      { type: "codeBlock", content: [{ type: "text", text: "a < b" }] },
      { type: "oglink", attrs: { url: "https://news.example/1", title: "기사" } },
      { type: "mystery", content: [{ type: "text", text: "안의 글자" }] },
    ],
  };
  const html = docToHtml(doc);
  it("서식은 안전한 태그로, 본문 제목은 h2부터(h1은 글 제목)", () => {
    expect(html).toContain("<h2>소제목</h2>");
    expect(html).toContain("<strong>굵게</strong>");
    expect(html).toContain("<code>a&lt;b</code>");
    expect(html).toContain("<ul><li><p>하나</p></li></ul>");
    expect(html).toContain("<br />");
    expect(html).toContain("<pre><code>a &lt; b</code></pre>");
  });
  it("글자·속성은 모두 이스케이프, http(s) 아닌 링크는 글자만", () => {
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('<a href="https://example.com/a?b=1&amp;c=2" rel="nofollow noopener">링크</a>');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("나쁜");
  });
  it("사진은 내 media id만, 저장된 크기와 지연 로딩", () => {
    expect(html).toContain('<img src="/api/media/abc_1" alt="&quot;사진&quot;" width="800" height="600" loading="lazy" />');
    expect(html).not.toContain("evil");
  });
  it("링크 카드·모르는 노드는 글자를 남김", () => {
    expect(html).toContain('<a href="https://news.example/1" rel="nofollow noopener">기사</a>');
    expect(html).toContain("안의 글자");
  });
  it("망가진 값은 빈 글자", () => {
    expect(docToHtml(null)).toBe("");
    expect(docToHtml("x")).toBe("");
  });
});

group("SSR 글·첫 화면 HTML", () => {
  it("글: 제목 h1, 작성자 블로그 링크, 날짜, 태그", () => {
    const html = postArticleHtml({ ...row, author_id: "u1", doc: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "본문" }] }] }), tags: "여행\n바다" });
    expect(html).toContain("<h1>첫 &quot;여행&quot; &lt;후기&gt;</h1>");
    expect(html).toContain('<a href="/blog/u/u1">성원</a>');
    expect(html).toContain('<time datetime="2026-12-10T01:00:00.000Z">2026-12-10</time>');
    expect(html).toContain("<p>본문</p>");
    expect(html).toContain("#여행 #바다");
  });
  it("글: 본문 JSON이 망가져도 제목은 나옴", () => {
    expect(postArticleHtml({ ...row, author_id: "u1", doc: "{", tags: null })).toContain("<h1>");
  });
  it("첫 화면: 글마다 슬러그 주소 링크", () => {
    const html = homeListHtml([{ id: row.id, slug: row.slug, title: "<제목>", excerpt: "요약", nickname: "성원", published_at: row.published_at }], "설명");
    expect(html).toContain(`<a href="/blog/p/${encodeURIComponent(row.slug)}">&lt;제목&gt;</a>`);
    expect(html).toContain("<p>설명</p>");
  });
  it("JavaScript가 돌면 #ssr을 숨기는 head 조각", () => {
    expect(SSR_HEAD).toContain('classList.add("ssr-js")');
    expect(SSR_HEAD).toContain(".ssr-js #ssr{display:none}");
  });
});

group("글머리 사진 미리 받기(topPhotoPreload, #624)", () => {
  const doc = (...content: object[]) => JSON.stringify({ type: "doc", content });
  const text = (n: number) => ({ type: "paragraph", content: [{ type: "text", text: "가".repeat(n) }] });
  const photo = (src: unknown) => ({ type: "image", attrs: { src } });
  it("본문의 첫 사진을 미리 받게 한다: 휴대폰은 작은 사진만, 넓은 화면은 원본만(#629)", () => {
    const html = topPhotoPreload(doc(text(10), photo("photo:p1"), photo("photo:p2")));
    expect(html).toContain('<link rel="preload" as="image" href="/api/media/p1?size=small" media="(max-width: 30rem)" fetchpriority="high" />');
    expect(html).toContain('<link rel="preload" as="image" href="/api/media/p1" media="not all and (max-width: 30rem)" fetchpriority="high" />');
    expect(html).not.toContain("p2");
  });
  it("앞 글이 400자면 미리 받고 401자면 받지 않는다", () => {
    expect(topPhotoId(doc(text(400), photo("photo:p1")))).toBe("p1");
    expect(topPhotoId(doc(text(401), photo("photo:p1")))).toBeNull();
  });
  it("묶음 안에 든 사진도 찾는다", () => {
    expect(topPhotoId(doc({ type: "blockquote", content: [text(3), photo("photo:p1")] }))).toBe("p1");
  });
  it("사진이 없거나 주소가 이상하거나 본문이 깨졌으면 아무것도 넣지 않는다", () => {
    for (const bad of [doc(text(5)), doc(), doc(photo('photo:"><script>')), doc(photo("https://x.test/a.png")), doc(photo(null)), "{", "null"]) expect(topPhotoPreload(bad)).toBe("");
  });
});

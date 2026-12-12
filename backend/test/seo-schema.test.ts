import { describe as group, expect, it } from "vitest";
import { DESCRIPTION_MAX, describe, homeMetaTags, postKey, postMetaTags, postUrlOf } from "../src/routes/seo-schema";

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

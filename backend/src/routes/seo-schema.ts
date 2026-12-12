// 검색·공유 (seo.ts)의 D1 없이 쓰는 부분: 글 주소 읽기, 설명 한 줄, 메타 태그 만들기. test/seo-schema.test.ts가 본다.

/** Anyone may see it, so its title can be in HTML, a sitemap or a slug. The first three conditions are 0031's partial index, word for word. */
export const OPEN_POST =
  "status = 'PUBLISHED' AND visibility = 'public' AND deleted_at IS NULL AND password_hash IS NULL AND admin_locked = 0";
export const SITEMAP_MAX = 5000;
export const POST_PATH = "/blog/p/";
export const KEY = /^[^/\s]{1,80}$/;
export const DESCRIPTION_MAX = 150;
export const SITE_NAME = "blog";

export const postUrlOf = (origin: string, key: string) => `${origin}${POST_PATH}${encodeURIComponent(key)}`;

/** The key of /blog/p/<key>[/...], decoded; null when it is not one. */
export function postKey(pathname: string): string | null {
  if (!pathname.startsWith(POST_PATH)) return null;
  const raw = pathname.slice(POST_PATH.length).split("/")[0] ?? "";
  try {
    const key = decodeURIComponent(raw);
    return KEY.test(key) ? key : null;
  } catch {
    return null;
  }
}

export type PageRow = { id: string; slug: string | null; title: string; excerpt: string; cover: string | null; nickname: string | null; published_at: string; allow_search?: number };

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** One line of text for a description: no line breaks or runs of spaces, at most DESCRIPTION_MAX characters. */
export function describe(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > DESCRIPTION_MAX ? `${line.slice(0, DESCRIPTION_MAX - 1)}…` : line;
}

const mediaUrl = (origin: string, id: string) => `${origin}/api/media/${encodeURIComponent(id)}`;
const metaTag = ([attr, name, content]: [string, string, string]) => `<meta ${attr}="${name}" content="${escapeHtml(content)}" />`;

/**
 * The tags put into <head> of the home page (/, /blog): 운영자 사이트 정보's description and share image (0036), so a
 * search result or a shared link of the site shows them. index.html's own description is replaced by the caller.
 */
export function homeMetaTags(origin: string, description: string, shareImageId: string | null): string {
  const tags: [string, string, string][] = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", SITE_NAME],
    ["property", "og:title", SITE_NAME],
    ["property", "og:description", description],
    ["property", "og:url", `${origin}/blog`],
    ["name", "twitter:card", shareImageId ? "summary_large_image" : "summary"],
  ];
  if (shareImageId) tags.push(["property", "og:image", mediaUrl(origin, shareImageId)]);
  // The home lives at /blog (/ shows the same page). A canonical pointing at the bare root tells search engines
  // "this page is the root" (Lighthouse SEO canonical, #456).
  return [`<link rel="canonical" href="${escapeHtml(`${origin}/blog`)}" />`, ...tags.map(metaTag)].join("\n    ");
}

/** The tags put into <head> for one open post. With no cover photo, the site's share image (0036) is its og:image. */
export function postMetaTags(origin: string, row: PageRow, shareImageId: string | null = null): string {
  const url = postUrlOf(origin, row.slug ?? row.id);
  const title = row.title || "제목 없음";
  const description = describe(row.excerpt) || `${row.nickname ?? ""}님의 글`.trim();
  const tags: [string, string, string][] = [
    ["property", "og:type", "article"],
    ["property", "og:site_name", SITE_NAME],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "article:published_time", row.published_at],
    ["name", "twitter:card", row.cover || shareImageId ? "summary_large_image" : "summary"],
  ];
  const image = row.cover ?? shareImageId;
  if (image) tags.push(["property", "og:image", mediaUrl(origin, image)]);
  // 검색 허용을 끈 글(allow_search = 0): 공유 미리보기는 그대로, 검색엔진에는 올리지 말라고.
  const robots = row.allow_search === 0 ? ['<meta name="robots" content="noindex" />'] : [];
  return [
    ...robots,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    ...tags.map(metaTag),
  ].join("\n    ");
}

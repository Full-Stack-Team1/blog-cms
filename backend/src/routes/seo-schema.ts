// 검색·공유 (seo.ts)의 D1 없이 쓰는 부분: 글 주소 읽기, 설명 한 줄, 메타 태그 만들기. test/seo-schema.test.ts가 본다.

/** Anyone may see it, so its title can be in HTML, a sitemap or a slug. The first three conditions are 0031's partial index, word for word. */
export const OPEN_POST =
  "status = 'PUBLISHED' AND visibility = 'public' AND deleted_at IS NULL AND password_hash IS NULL AND admin_locked = 0";
export const SITEMAP_MAX = 5000;
export const POST_PATH = "/blog/p/";
export const KEY = /^[^/\s]{1,80}$/;
export const DESCRIPTION_MAX = 150;
export const SITE_NAME = "레지스트로";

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

/** Characters of body text before a photo that still leave it on the first screen (#624). */
export const TOP_PHOTO_TEXT_MAX = 400;

/**
 * The photo a reader sees on the first screen: the body's first photo, when little text comes before it. Same rule as
 * topPhotoId in front/src/utils/rich-doc.ts, which loads that photo at once.
 */
export function topPhotoId(doc: string): string | null {
  let left = TOP_PHOTO_TEXT_MAX;
  let found: string | null = null;
  // true = stop looking: the photo is found, or the text before it is already too long.
  const visit = (node: DocNode, depth: number): boolean => {
    if (!node || typeof node !== "object" || depth > SSR_MAX_DEPTH) return false;
    if (node.type === "image") {
      const src = str(node.attrs?.src);
      const id = src.startsWith("photo:") ? src.slice(6) : "";
      if (MEDIA_ID.test(id)) found = id;
      return true;
    }
    left -= str(node.text).length;
    return left < 0 || (Array.isArray(node.content) && (node.content as DocNode[]).some((c) => visit(c, depth + 1)));
  };
  try {
    visit(JSON.parse(doc) as DocNode, 0);
  } catch {
    return null;
  }
  return found;
}

/** Phones show the small copy of a photo (#629). The same width as PHONE_SCREEN in front/src/utils/rich-doc.ts. */
const PHONE_SCREEN = "(max-width: 30rem)";

/**
 * Fetch that photo with the page instead of after the screen has asked for the post (LCP, #624). One link per screen
 * width, so a phone fetches only the small copy and a wider screen only the original.
 */
export function topPhotoPreload(doc: string): string {
  const id = topPhotoId(doc);
  if (!id) return "";
  const link = (href: string, media: string) => `<link rel="preload" as="image" href="${href}" media="${media}" fetchpriority="high" />\n    `;
  return link(`/api/media/${id}?size=small`, PHONE_SCREEN) + link(`/api/media/${id}`, `not all and ${PHONE_SCREEN}`);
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

// ---- SSR (명세 (3)-선택2 "SSR/SSG를 통한 검색 노출 최적화", 최성원) ----
// 화면은 React(Vite)라 HTML 안이 비어 있다. JavaScript를 돌리지 않는 검색 로봇·미리보기가 내용을 읽도록 Worker가 글 본문과
// 첫 화면 글 목록을 HTML로 그려 #ssr에 넣는다. JavaScript가 도는 브라우저는 <head>의 한 줄 스크립트가 html에 ssr-js를 붙여
// #ssr을 숨기고 React 화면만 보인다(깜빡임·칸 밀림 없음). 기술 스택은 그대로다(Next.js 등을 쓰지 않음, 공동작업규칙 1절).

/** Put into <head>: hide the server-drawn copy as soon as JavaScript runs. Without JavaScript the copy is the page. */
export const SSR_HEAD =
  '<script>document.documentElement.classList.add("ssr-js")</script>\n    <style>.ssr-js #ssr{display:none}#ssr{max-width:720px;margin:0 auto;padding:24px 16px;font:16px/1.7 system-ui,sans-serif}#ssr img{max-width:100%;height:auto}</style>';

type DocNode = { type?: unknown; text?: unknown; attrs?: Record<string, unknown> | null; content?: unknown; marks?: unknown };
type Mark = { type?: unknown; attrs?: Record<string, unknown> | null };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const webUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\/[^\s]+$/i.test(v) ? v : null);
const MEDIA_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Nodes deeper than this are not drawn (a saved document is already checked, this only bounds the work). */
const SSR_MAX_DEPTH = 40;

function marked(text: string, marks: unknown): string {
  let html = escapeHtml(text);
  if (!Array.isArray(marks)) return html;
  for (const m of marks as Mark[]) {
    switch (m?.type) {
      case "bold": html = `<strong>${html}</strong>`; break;
      case "italic": html = `<em>${html}</em>`; break;
      case "underline": html = `<u>${html}</u>`; break;
      case "strike": html = `<s>${html}</s>`; break;
      case "code": html = `<code>${html}</code>`; break;
      case "superscript": html = `<sup>${html}</sup>`; break;
      case "subscript": html = `<sub>${html}</sub>`; break;
      case "link": {
        const href = webUrl(m.attrs?.href);
        if (href) html = `<a href="${escapeHtml(href)}" rel="nofollow noopener">${html}</a>`;
        break;
      }
      default: break; // textStyle·highlight: looks only
    }
  }
  return html;
}

/**
 * A saved TipTap document (post-document.ts) as plain, safe HTML: every text and attribute is escaped, only the tags below
 * are made, links only http(s), photos only /api/media/<id> with their saved size. Unknown nodes keep their children's text.
 */
export function docToHtml(doc: unknown): string {
  const draw = (node: unknown, depth: number): string => {
    if (!node || typeof node !== "object" || depth > SSR_MAX_DEPTH) return "";
    const n = node as DocNode;
    const kids = () => (Array.isArray(n.content) ? (n.content as unknown[]).map((c) => draw(c, depth + 1)).join("") : "");
    const a = n.attrs ?? {};
    switch (n.type) {
      case "doc": return kids();
      case "text": return marked(str(n.text), n.marks);
      case "hardBreak": return "<br />";
      case "paragraph": return `<p>${kids()}</p>`;
      case "heading": {
        const level = typeof a.level === "number" && a.level >= 1 && a.level <= 6 ? Math.max(2, a.level) : 2; // the title is the h1
        return `<h${level}>${kids()}</h${level}>`;
      }
      case "bulletList": return `<ul>${kids()}</ul>`;
      case "orderedList": return `<ol>${kids()}</ol>`;
      case "listItem": return `<li>${kids()}</li>`;
      case "blockquote": return `<blockquote>${kids()}</blockquote>`;
      case "codeBlock": return `<pre><code>${kids()}</code></pre>`;
      case "horizontalRule": return "<hr />";
      case "table": return `<table>${kids()}</table>`;
      case "tableRow": return `<tr>${kids()}</tr>`;
      case "tableHeader": return `<th>${kids()}</th>`;
      case "tableCell": return `<td>${kids()}</td>`;
      case "image": {
        const src = str(a.src);
        const id = src.startsWith("photo:") ? src.slice(6) : "";
        if (!MEDIA_ID.test(id)) return "";
        const size = typeof a.width === "number" && typeof a.height === "number" ? ` width="${a.width}" height="${a.height}"` : "";
        return `<img src="/api/media/${id}" alt="${escapeHtml(str(a.alt))}"${size} loading="lazy" />`;
      }
      case "file": return str(a.name) ? `<p>첨부파일: ${escapeHtml(str(a.name))}</p>` : "";
      case "place": return str(a.name) ? `<p>장소: ${escapeHtml(str(a.name))}${str(a.address) ? ` (${escapeHtml(str(a.address))})` : ""}</p>` : "";
      case "oglink": {
        const url = webUrl(a.url);
        if (!url) return "";
        const label = escapeHtml(str(a.title) || url);
        const more = str(a.description) ? ` — ${escapeHtml(str(a.description))}` : "";
        return `<p><a href="${escapeHtml(url)}" rel="nofollow noopener">${label}</a>${more}</p>`;
      }
      default: return kids();
    }
  };
  return draw(doc, 0);
}

export type SsrPost = PageRow & { author_id: string; doc: string; tags: string | null };

/** One open post for #ssr: title, author (link to the blog), date, body, tags. */
export function postArticleHtml(row: SsrPost): string {
  let doc: unknown = null;
  try { doc = JSON.parse(row.doc); } catch { doc = null; }
  const tags = (row.tags ?? "").split("\n").filter(Boolean);
  const author = escapeHtml(row.nickname ?? "");
  return [
    "<article>",
    `<h1>${escapeHtml(row.title || "제목 없음")}</h1>`,
    `<p><a href="/blog/u/${encodeURIComponent(row.author_id)}">${author || "블로그"}</a> · <time datetime="${escapeHtml(row.published_at)}">${escapeHtml(row.published_at.slice(0, 10))}</time></p>`,
    docToHtml(doc),
    tags.length ? `<p>${tags.map((t) => `#${escapeHtml(t)}`).join(" ")}</p>` : "",
    "</article>",
    `<p><a href="/blog">${SITE_NAME} 첫 화면</a></p>`,
  ].join("");
}

export type SsrListRow = { id: string; slug: string | null; title: string; excerpt: string; nickname: string | null; published_at: string };

/** The newest open posts for #ssr on the home page (/, /blog): one link per post by its slug address, with a short excerpt. */
export function homeListHtml(rows: SsrListRow[], description: string): string {
  const items = rows.map((r) => {
    const href = `${POST_PATH}${encodeURIComponent(r.slug ?? r.id)}`;
    return `<li><a href="${escapeHtml(href)}">${escapeHtml(r.title || "제목 없음")}</a> <small>${escapeHtml(r.nickname ?? "")} · ${escapeHtml(r.published_at.slice(0, 10))}</small><p>${escapeHtml(describe(r.excerpt))}</p></li>`;
  });
  return [
    `<h1>${SITE_NAME}</h1>`,
    description ? `<p>${escapeHtml(description)}</p>` : "",
    "<h2>새 글</h2>",
    `<ul>${items.join("")}</ul>`,
  ].join("");
}

/** How many posts the home's #ssr lists. */
export const SSR_HOME_MAX = 30;

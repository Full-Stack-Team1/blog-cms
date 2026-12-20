// 검색·공유 (명세 (3)-필수2 "SEO: 슬러그, 메타 태그, sitemap", 최성원).
// 슬러그는 0032 트리거가 처음 발행할 때 정한다(제목 + id 앞 8자). 여기는 읽기만 한다.
// - GET /api/post-slug/:key (Express): 글 주소의 id 또는 슬러그 → { id, slug }. 화면이 /blog/p/<슬러그>를 열고, id 주소를 슬러그 주소로 바꿀 때 쓴다.
// - postPageHtml / homePageHtml / sitemap / robots (Express 앞, index.ts): 글 페이지 HTML에 그 글의 제목·설명·대표 사진 메타 태그와
//   본문 HTML(SSR, 명세 (3)-선택2)을 넣고, 첫 화면에는 새 글 목록 HTML을 넣고,
//   /sitemap.xml·/robots.txt를 만든다. 검색엔진·메신저 미리보기는 JavaScript를 돌리지 않아서 서버가 HTML에 넣어야 한다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { PostSlug } from "@api/seo";
import { optionalUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import {
  KEY, OPEN_POST, SITE_NAME, SITEMAP_MAX, SSR_HEAD, SSR_HOME_MAX, describe, escapeHtml, homeListHtml, homeMetaTags, postArticleHtml, postMetaTags, topPhotoPreload, postUrlOf,
  type SsrListRow, type SsrPost,
} from "./seo-schema";
import { memo } from "../http/memo";
import { HOME_CACHE_SECONDS } from "./home";
import { loadSiteSettings } from "./site-settings";
import { SITE_DEFAULTS } from "./site-settings-schema";

/** 사이트 정보 for a page's tags; a failed read keeps the defaults so the page itself still opens. */
const siteSettings = () => loadSiteSettings().catch(() => SITE_DEFAULTS);

export const postSlugRouter = Router();

const slugNotFound = () => new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다.");

/**
 * id or slug → { id, slug }. A slug finds any published post (whoever has it already knows the title); reading the post
 * itself still goes through GET /api/posts/:id. From an id, the slug (it carries the title) is given only for a public
 * post or to its author, else null, so a neighbour-only or private title does not leak.
 */
postSlugRouter.get("/:key", async (req, res) => {
  const key = String(req.params.key);
  if (!KEY.test(key)) throw slugNotFound();
  const me = optionalUser(res);
  const row = await env.DB.prepare(
    `SELECT id, slug, author_id, visibility FROM posts
      WHERE (id = ? OR slug = ?) AND status = 'PUBLISHED' AND deleted_at IS NULL LIMIT 1`,
  )
    .bind(key, key)
    .first<{ id: string; slug: string | null; author_id: string; visibility: string }>();
  if (!row) throw slugNotFound();
  const shown = row.slug === key || row.visibility === "public" || row.author_id === me;
  const data: PostSlug = { id: row.id, slug: shown ? row.slug : null };
  ok(res, data);
});

/**
 * GET /blog/p/<id or slug>: the screen's index.html (assets' single-page fallback) with that post's title, description
 * and Open Graph tags. A post that is not open to everyone, or no post, gets index.html as it is: the screen shows it or 404.
 */
export async function postPageHtml(request: Request, key: string): Promise<Response> {
  const page = await env.ASSETS.fetch(request);
  const type = page.headers.get("content-type") ?? "";
  if (!page.ok || !type.includes("text/html")) return page;
  const settings = siteSettings();
  const row = await env.DB.prepare(
    `SELECT p.id, p.slug, p.title, substr(p.plain_text, 1, 300) AS excerpt, p.cover_photo_id AS cover, u.nickname, p.published_at, p.allow_search,
            p.author_id, p.content AS doc, (SELECT group_concat(t.tag, char(10)) FROM post_tags t WHERE t.post_id = p.id) AS tags
       FROM posts p LEFT JOIN users u ON u.id = p.author_id
      WHERE (p.id = ? OR p.slug = ?) AND p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL
        AND p.password_hash IS NULL AND p.admin_locked = 0 LIMIT 1`,
  )
    .bind(key, key)
    .first<SsrPost>();
  if (!row) return page;
  const { shareImageId } = await settings;
  const title = `${row.title || "제목 없음"} - ${row.nickname ?? SITE_NAME}`;
  const description = describe(row.excerpt);
  return new HTMLRewriter()
    .on("title", { element: (el) => void el.setInnerContent(title) })
    .on('meta[name="description"]', { element: (el) => void (description && el.setAttribute("content", description)) })
    .on("head", { element: (el) => void el.append(`  ${postMetaTags(new URL(request.url).origin, row, shareImageId)}\n    ${topPhotoPreload(row.doc)}${SSR_HEAD}\n  `, { html: true }) })
    // SSR (명세 (3)-선택2): the post as HTML for readers without JavaScript; hidden once the React screen runs.
    .on("#root", { element: (el) => void el.after(`\n    <div id="ssr">${postArticleHtml(row)}</div>`, { html: true }) })
    .transform(page);
}

/**
 * GET / and /blog: index.html with 운영자 사이트 정보's description and share image (0036) as the page's description and
 * Open Graph tags. Signed out, /blog then goes to the sign-in screen, but a crawler or a link preview has already read these.
 */
export async function homePageHtml(request: Request): Promise<Response> {
  const page = await env.ASSETS.fetch(request);
  const type = page.headers.get("content-type") ?? "";
  if (!page.ok || !type.includes("text/html")) return page;
  const [{ siteDescription, shareImageId }, posts] = await Promise.all([siteSettings(), homeSsrPosts().catch(() => [] as SsrListRow[])]);
  const description = describe(siteDescription);
  return new HTMLRewriter()
    .on('meta[name="description"]', { element: (el) => void el.setAttribute("content", description) })
    .on("head", { element: (el) => void el.append(`  ${homeMetaTags(new URL(request.url).origin, description, shareImageId)}\n    ${SSR_HEAD}\n  `, { html: true }) })
    // SSR (명세 (3)-선택2): the newest open posts as links, so a crawler without JavaScript finds every post from the home page.
    .on("#root", { element: (el) => void el.after(`\n    <div id="ssr">${homeListHtml(posts, description)}</div>`, { html: true }) })
    .transform(page);
}

/**
 * The home's #ssr list: the newest SSR_HOME_MAX open posts that allow search. The same for everyone, so kept
 * HOME_CACHE_SECONDS in memory like the home lists (명세 (3)-필수1 캐싱). The first three conditions use 0031's partial index.
 */
function homeSsrPosts(): Promise<SsrListRow[]> {
  return memo("seo:home-ssr", HOME_CACHE_SECONDS * 1000, async () => {
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.slug, p.title, substr(p.plain_text, 1, 200) AS excerpt, u.nickname, p.published_at
         FROM posts p LEFT JOIN users u ON u.id = p.author_id
        WHERE p.status = 'PUBLISHED' AND p.visibility = 'public' AND p.deleted_at IS NULL
          AND p.password_hash IS NULL AND p.admin_locked = 0 AND p.allow_search = 1 AND p.kind = 'post'
        ORDER BY p.published_at DESC, p.id DESC LIMIT ?`,
    )
      .bind(SSR_HOME_MAX)
      .all<SsrListRow>();
    return results;
  });
}

/** GET /sitemap.xml: the home page and the newest SITEMAP_MAX open posts whose author allows search (search.ts's allow_search), by slug. */
export async function sitemap(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  const { results } = await env.DB.prepare(
    `SELECT id, slug, updated_at FROM posts WHERE ${OPEN_POST} AND allow_search = 1 ORDER BY published_at DESC LIMIT ?`,
  )
    .bind(SITEMAP_MAX)
    .all<{ id: string; slug: string | null; updated_at: string }>();
  const urls = [
    `  <url><loc>${escapeHtml(`${origin}/blog`)}</loc></url>`, // the home at its canonical address (#456)
    ...results.map((r) => `  <url><loc>${escapeHtml(postUrlOf(origin, r.slug ?? r.id))}</loc><lastmod>${escapeHtml(r.updated_at)}</lastmod></url>`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

/** GET /robots.txt: everything but the API and my own pages, and where the sitemap is. */
export function robots(request: Request): Response {
  const origin = new URL(request.url).origin;
  const text = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /blog/me\n\nSitemap: ${origin}/sitemap.xml\n`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}

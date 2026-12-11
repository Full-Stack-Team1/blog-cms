// 링크 카드 미리보기 API (button_action.md 2-7, #342), mounted at /api/link-preview.
// POST { url } → { title, description, image, siteName }, or { status: "unavailable" } when it cannot be read: the
// editor then puts in a plain link. The checks (link-preview-schema.ts) run before the first request and every redirect.
import { Router } from "express";
import { env } from "cloudflare:workers";
import type { LinkPreview, LinkPreviewUnavailable } from "@api/posts";
import { requireUser } from "../http/auth";
import { ApiError } from "../http/errors";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import {
  LinkPreviewBody,
  READ_BYTES_MAX,
  REDIRECTS_MAX,
  TIMEOUT_MS,
  UNAVAILABLE,
  extractPreview,
  hostOf,
  isIpLiteral,
  isPublicIp,
  openableUrl,
} from "./link-preview-schema";

export const linkPreviewRouter = Router();

/**
 * Every address the host resolves to (A and AAAA) through DNS over HTTPS — Workers has no DNS lookup of its own.
 * An IP host is itself. Empty when it does not resolve.
 */
async function addressesOf(host: string, signal: AbortSignal): Promise<string[]> {
  if (isIpLiteral(host)) return [host];
  const answers = await Promise.all(
    ["A", "AAAA"].map(async (type) => {
      const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: "application/dns-json" },
        signal,
      });
      if (!res.ok) return [];
      const body = (await res.json()) as { Answer?: { type: number; data: string }[] };
      return (body.Answer ?? []).filter((a) => a.type === 1 || a.type === 28).map((a) => a.data);
    }),
  );
  return answers.flat();
}

/** The address may be opened now: openable, and every IP it resolves to is public. */
async function safe(raw: string, signal: AbortSignal): Promise<URL | null> {
  const url = openableUrl(raw);
  if (!url) return null;
  const ips = await addressesOf(hostOf(url), signal);
  return ips.length > 0 && ips.every(isPublicIp) ? url : null;
}

/** The first READ_BYTES_MAX bytes of the body as text (UTF-8, bad bytes replaced). */
async function readStart(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < READ_BYTES_MAX) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => undefined);
  const all = new Uint8Array(Math.min(size, READ_BYTES_MAX));
  let at = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, all.length - at);
    all.set(part, at);
    at += part.length;
    if (at >= all.length) break;
  }
  return new TextDecoder("utf-8").decode(all);
}

/** Opens the page with the checks on every hop; null on any failure. */
async function preview(raw: string): Promise<LinkPreview | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let next = raw;
    for (let hop = 0; hop <= REDIRECTS_MAX; hop++) {
      const url = await safe(next, controller.signal);
      if (!url) return null;
      // "manual": Workers does not support redirect: "error" (#307); each Location is checked again by the loop.
      const res = await fetch(url.href, {
        redirect: "manual",
        signal: controller.signal,
        headers: { accept: "text/html,application/xhtml+xml", "user-agent": "blog-cms-link-preview" },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        await res.body?.cancel().catch(() => undefined);
        if (!location) return null;
        next = new URL(location, url).href;
        continue;
      }
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !/text\/html|application\/xhtml\+xml/i.test(type)) {
        await res.body?.cancel().catch(() => undefined);
        return null;
      }
      return extractPreview(await readStart(res), url);
    }
    return null; // more than REDIRECTS_MAX redirects
  } catch {
    return null; // timeout, network, bad Location
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 링크 카드 미리보기. Sign-in needed; LINK_PREVIEW_RATE_LIMITER (/wrangler.jsonc) allows 20 a minute per user. A bad
 * body (not text, empty, too long) is 400; anything about the page itself answers 200 { status: "unavailable" }.
 */
linkPreviewRouter.post("/", async (req, res) => {
  const me = requireUser(res);
  const { url } = parseInput(LinkPreviewBody, req.body ?? {});
  const { success } = await env.LINK_PREVIEW_RATE_LIMITER.limit({ key: `link-preview:${me}` });
  if (!success) throw new ApiError(429, "TOO_MANY_REQUESTS", "링크 미리보기를 너무 많이 요청했어요. 1분 후 다시 시도해 주세요.");
  const data: LinkPreview | LinkPreviewUnavailable = (await preview(url)) ?? UNAVAILABLE;
  ok(res, data);
});

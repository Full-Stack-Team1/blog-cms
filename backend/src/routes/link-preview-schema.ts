// 링크 카드 미리보기의 검사와 뽑기 (button_action.md 2-7, #342). No Workers imports, so it is unit-tested.
// The server opens someone else's page on the user's behalf, so before every request (and every redirect) the address
// must be http(s) on port 80/443 without a user name, and every IP its host resolves to must be public (SSRF).
import { z } from "zod";
import type { LinkPreview } from "@api/posts";

export const URL_MAX = 2048;
export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 300;
export const SITE_NAME_MAX = 100;
/** Redirects followed at most; each hop is checked again. */
export const REDIRECTS_MAX = 3;
/** The whole preview (DNS, redirects, reading) gives up after this. */
export const TIMEOUT_MS = 5000;
/** Only the start of the page is read: the title and meta tags are in <head>. */
export const READ_BYTES_MAX = 64 * 1024;

export const LinkPreviewBody = z.strictObject({
  url: z
    .string({ error: "주소를 글자로 보내 주세요." })
    .trim()
    .min(1, "주소를 입력해 주세요.")
    .max(URL_MAX, `주소는 ${URL_MAX}자까지 쓸 수 있어요.`),
});

/** The answer when anything goes wrong: the editor then puts in a plain link. */
export const UNAVAILABLE = { status: "unavailable" } as const;

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|localdomain|home|lan)$/i;

/**
 * The address as a URL when it may be opened, else null: http(s) only, no user name or password, port 80/443 (or none),
 * a host name that is not localhost or a local-network name. The IPs are checked separately (isPublicIp).
 */
export function openableUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.port !== "" && url.port !== "80" && url.port !== "443") return null;
  const host = hostOf(url);
  if (host === "" || BLOCKED_NAMES.test(host.replace(/\.$/, ""))) return null;
  return url;
}

/** The host without IPv6 brackets. */
export const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** True when the host is an IP address itself (no DNS needed). */
export const isIpLiteral = (host: string) => IPV4.test(host) || host.includes(":");

/** A public IPv4 address: not private, loopback, link-local, carrier-grade NAT, benchmark, multicast or reserved. */
export function isPublicIPv4(ip: string): boolean {
  const m = IPV4.exec(ip);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number) as [number, number, number, number];
  if ([a, b, c, d].some((n) => n > 255)) return false;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && c === 0) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a >= 224) return false;
  return true;
}

/** Expands an IPv6 address to its 8 groups (numbers), or null when it is not one. */
function ipv6Groups(ip: string): number[] | null {
  let text = ip.toLowerCase().split("%")[0] ?? "";
  // An IPv4 tail (::ffff:1.2.3.4) becomes two groups.
  const v4 = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(text);
  if (v4) {
    const parts = (v4[1] as string).split(".").map(Number);
    if (parts.some((n) => n > 255)) return null;
    const [p0, p1, p2, p3] = parts as [number, number, number, number];
    text = text.slice(0, -(v4[1] as string).length) + `${((p0 << 8) | p1).toString(16)}:${((p2 << 8) | p3).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const all = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map((g) => parseInt(g, 16));
}

/**
 * A public IPv6 address. Only global unicast 2000::/3 passes (an allow list, #343 리뷰), minus 2001::/32 (Teredo, an
 * IPv4 inside), 2001:db8::/32 (documentation) and 2002::/16 (6to4, an IPv4 inside). So everything else is refused with
 * it: ::, ::1, IPv4-compatible ::/96, IPv4-translated ::ffff:0:0/96, NAT64 64:ff9b::/96, discard 100::/64, fc00::/7,
 * fe80::/10, old site-local fec0::/10, ff00::/8. IPv4-mapped ::ffff:a.b.c.d is judged as its IPv4.
 */
export function isPublicIPv6(ip: string): boolean {
  const g = ipv6Groups(ip);
  if (!g) return false;
  const [g0, g1, , , , g5, g6, g7] = g as [number, number, number, number, number, number, number, number];
  if (g.slice(0, 5).every((n) => n === 0) && g5 === 0xffff) return isPublicIPv4(`${g6 >> 8}.${g6 & 255}.${g7 >> 8}.${g7 & 255}`);
  if ((g0 & 0xe000) !== 0x2000) return false;
  if (g0 === 0x2001 && (g1 === 0 || g1 === 0x0db8)) return false;
  if (g0 === 0x2002) return false;
  return true;
}

export const isPublicIp = (ip: string) => (ip.includes(":") ? isPublicIPv6(ip) : isPublicIPv4(ip));

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/**
 * Text only: tags dropped, entities decoded, spaces squeezed, cut to `max` UTF-16 units — the same count as the oglink
 * check (post-document.ts text()) and the screen's slice, so a card saves as it came. An emoji is never cut in half.
 */
export function cleanText(value: string | undefined, max: number): string | null {
  if (value === undefined) return null;
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === "#") {
        const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text === "") return null;
  let out = "";
  for (const ch of text) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out;
}

/** The content="" of <meta property|name="key">, whatever order the attributes come in. */
function metaContent(html: string, key: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() !== key) continue;
    const content = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    if (content !== undefined) return content;
  }
  return undefined;
}

/** An http(s) image address, a relative one resolved against the page; anything else is null. */
function imageUrl(value: string | undefined, page: URL): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim(), page);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.href.length > URL_MAX) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** og: tags first, then <title> and meta description; the site name falls back to the host. */
export function extractPreview(html: string, page: URL): LinkPreview {
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  return {
    title: cleanText(metaContent(html, "og:title"), TITLE_MAX) ?? cleanText(titleTag, TITLE_MAX) ?? cleanText(page.href, TITLE_MAX),
    description: cleanText(metaContent(html, "og:description"), DESCRIPTION_MAX) ?? cleanText(metaContent(html, "description"), DESCRIPTION_MAX),
    image: imageUrl(metaContent(html, "og:image"), page),
    siteName: cleanText(metaContent(html, "og:site_name"), SITE_NAME_MAX) ?? hostOf(page),
  };
}

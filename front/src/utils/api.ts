// One way to call the server (button_action.md 6절): same-site cookie, JSON in and out, Idempotency-Key on every write.
// 403 BANNED·SUSPENDED (#477)는 여기서 안내 창을 띄운다(utils/sanction.ts), 화면은 평소 실패처럼 다루면 된다.
import { announceSanction, sanctionFromBody } from "@/utils/sanction";
/** `fields` is the server's per-field sentence list on 400 VALIDATION_FAILED (empty otherwise); `nextCursor` comes with cursor lists. */
export type ApiResult<T = unknown> = { status: number; ok: boolean; data: T; error: string | null; revision: number | null; fields: { path: string; message: string }[]; nextCursor: string | null };

const asked = new Map<string, Promise<ApiResult>>();
/**
 * Sends these GETs now; the next api("GET", path) takes the answer instead of asking again (#611). For lists the screen is
 * sure to ask for in a moment, so they do not wait for the request before them. An answer is used once; a failed one is not used.
 */
export function askAhead(paths: string[]): void {
  for (const path of paths) if (!asked.has(path)) asked.set(path, send("GET", path));
}

export async function api<T = unknown>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult<T>> {
  const early = method === "GET" ? asked.get(path) : undefined;
  if (early) {
    asked.delete(path);
    const r = await early;
    if (r.ok) return r as ApiResult<T>;
  }
  return send<T>(method, path, body, headers);
}

async function send<T = unknown>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult<T>> {
  const write = method !== "GET";
  try {
    const res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(write ? { "Idempotency-Key": crypto.randomUUID() } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const raw: unknown = await res.json().catch(() => null);
    if (res.status === 403) {
      const sanction = sanctionFromBody(raw);
      if (sanction) announceSanction(sanction);
    }
    const json = raw as { data?: T; error?: string; revision?: number; fields?: { path: string; message: string }[]; nextCursor?: string | null } | null;
    return { status: res.status, ok: res.ok, data: json?.data as T, error: json?.error ?? null, revision: json?.revision ?? null, fields: json?.fields ?? [], nextCursor: json?.nextCursor ?? null };
  } catch {
    return { status: 0, ok: false, data: undefined as T, error: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.", revision: null, fields: [], nextCursor: null };
  }
}

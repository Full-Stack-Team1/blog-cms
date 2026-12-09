// One way to call the server (button_action.md 6절): same-site cookie, JSON in and out, Idempotency-Key on every write.
export type ApiResult<T = unknown> = { status: number; ok: boolean; data: T; error: string | null; revision: number | null };

export async function api<T = unknown>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult<T>> {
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
    const json = (await res.json().catch(() => null)) as { data?: T; error?: string; revision?: number } | null;
    return { status: res.status, ok: res.ok, data: json?.data as T, error: json?.error ?? null, revision: json?.revision ?? null };
  } catch {
    return { status: 0, ok: false, data: undefined as T, error: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.", revision: null };
  }
}

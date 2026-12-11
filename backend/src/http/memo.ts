// 짧은 메모리 캐시 (명세 (3)-필수1 "캐싱"). 누가 보든 같은 읽기 전용 응답(블로그 첫 화면의 핫토픽·이달의 블로그)을
// Worker 인스턴스 메모리에 잠깐 두고, 그동안 같은 요청은 D1을 읽지 않는다.
// Cache API(caches.default)는 *.workers.dev 배포에서 아무 일도 하지 않아서(Cloudflare 문서) 이 방법을 쓴다.
// 인스턴스마다 따로이고 언제든 비워질 수 있다: 빠르게 하는 용도일 뿐, 값이 남아 있다고 믿으면 안 된다.

interface Entry {
  until: number;
  value: Promise<unknown>;
}

/** Keys kept at most; the oldest goes first. Only a handful of keys exist (one per home list and month). */
export const MEMO_MAX_KEYS = 50;

const store = new Map<string, Entry>();

/**
 * The value under key if it was loaded less than ttlMs ago, else load() (whose result is kept for ttlMs).
 * Requests that arrive while a load is running share it, so a burst reads D1 once. A load that fails is not kept.
 */
export function memo<T>(key: string, ttlMs: number, load: () => Promise<T>, now = Date.now()): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  const value = load();
  store.delete(key);
  store.set(key, { until: now + ttlMs, value });
  while (store.size > MEMO_MAX_KEYS) store.delete(store.keys().next().value as string);
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  return value;
}

/** Drops one key, so the next read loads again (이달의 블로그 선정을 저장한 뒤, #430). Other instances keep theirs until it expires. */
export function forgetMemo(key: string): void {
  store.delete(key);
}

/** Empties the cache (tests). */
export function clearMemo(): void {
  store.clear();
}

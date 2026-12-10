import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMO_MAX_KEYS, clearMemo, memo } from "../src/http/memo";

afterEach(() => clearMemo());

describe("짧은 메모리 캐시(memo)", () => {
  it("ttl 안에서는 다시 읽지 않고, 지나면 다시 읽는다", async () => {
    const load = vi.fn(async () => "값");
    expect(await memo("k", 1000, load, 0)).toBe("값");
    expect(await memo("k", 1000, load, 999)).toBe("값");
    expect(load).toHaveBeenCalledTimes(1);
    await memo("k", 1000, load, 1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("키가 다르면 따로 읽는다(이달의 블로그는 달마다)", async () => {
    const load = vi.fn(async () => 1);
    await memo("home:monthly-blogs:2026-11", 1000, load, 0);
    await memo("home:monthly-blogs:2026-12", 1000, load, 0);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("읽는 동안 같은 요청이 오면 한 번만 읽는다", async () => {
    let finish!: (v: string) => void;
    const load = vi.fn(() => new Promise<string>((ok) => { finish = ok; }));
    const a = memo("k", 1000, load, 0);
    const b = memo("k", 1000, load, 1);
    finish("값");
    expect(await Promise.all([a, b])).toEqual(["값", "값"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("실패한 읽기는 남기지 않아 다음 요청이 다시 읽는다", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("D1")).mockResolvedValueOnce("값");
    await expect(memo("k", 1000, load, 0)).rejects.toThrow("D1");
    await Promise.resolve();
    expect(await memo("k", 1000, load, 1)).toBe("값");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it(`키는 ${MEMO_MAX_KEYS}개까지, 넘치면 가장 오래된 것부터 지운다`, async () => {
    const load = vi.fn(async () => 1);
    for (let i = 0; i <= MEMO_MAX_KEYS; i += 1) await memo(`k${i}`, 1000, load, 0);
    await memo(`k${MEMO_MAX_KEYS}`, 1000, load, 0);
    expect(load).toHaveBeenCalledTimes(MEMO_MAX_KEYS + 1);
    await memo("k0", 1000, load, 0);
    expect(load).toHaveBeenCalledTimes(MEMO_MAX_KEYS + 2);
  });
});

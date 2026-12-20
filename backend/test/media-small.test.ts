// 휴대폰용 작은 사진 (#629): 한 번 만들어 R2에 두고, 만들지 못하면 원본을 준다.
import { describe, expect, it, vi } from "vitest";
import { SMALL_WIDTH, smallKey, smallPhoto, withSmallKeys } from "../src/routes/media-small";

const bytesOf = (n: number) => new Uint8Array(n).buffer;

/** An R2 stand-in holding bytes and their type. */
function fakeBucket(files: Record<string, { bytes: ArrayBuffer; mime: string }>, putFails = false) {
  const store = new Map(Object.entries(files));
  const bucket = {
    async get(key: string) {
      const f = store.get(key);
      return f ? { arrayBuffer: async () => f.bytes, httpMetadata: { contentType: f.mime }, httpEtag: `"${key}"` } : null;
    },
    async put(key: string, bytes: ArrayBuffer, options: { httpMetadata: { contentType: string } }) {
      if (putFails) throw new Error("R2 down");
      store.set(key, { bytes, mime: options.httpMetadata.contentType });
      return { httpEtag: `"${key}"` };
    },
  };
  return { bucket: bucket as unknown as R2Bucket, store };
}

/** An Images stand-in answering `size` bytes, or failing when size is null. */
function fakeImages(size: number | null) {
  const asked: unknown[] = [];
  const images = {
    input: () => ({
      transform: (t: unknown) => ({
        output: async (o: unknown) => {
          asked.push({ ...(t as object), ...(o as object) });
          if (size === null) throw new Error("9422");
          return { response: () => new Response(bytesOf(size)) };
        },
      }),
    }),
  };
  return { images: images as unknown as ImagesBinding, asked };
}

const KEY = "editor-media/u1/p1-a.jpg";
const jpeg = { [KEY]: { bytes: bytesOf(1000), mime: "image/jpeg" } };

describe("작은 사진 만들기", () => {
  it("처음에는 가로 800px 이하 WebP를 만들어 R2에 두고, 다음에는 만들지 않고 그것을 준다", async () => {
    const { bucket, store } = fakeBucket(jpeg);
    const { images, asked } = fakeImages(200);
    const first = await smallPhoto(bucket, images, KEY, "image/jpeg");
    expect(first).toMatchObject({ mime: "image/webp", final: true });
    expect(first!.bytes.byteLength).toBe(200);
    expect(SMALL_WIDTH).toBe(800);
    expect(asked).toEqual([{ width: 800, fit: "scale-down", format: "image/webp", quality: 80 }]);
    expect(store.get(smallKey(KEY))?.mime).toBe("image/webp");
    const second = await smallPhoto(bucket, images, KEY, "image/jpeg");
    expect([second!.bytes.byteLength, second!.mime, second!.final]).toEqual([200, "image/webp", true]);
    expect(asked).toHaveLength(1);
  });
  it.each([[999, 999, "image/webp"], [1000, 1000, "image/jpeg"], [1001, 1000, "image/jpeg"], [0, 1000, "image/jpeg"]])(
    "만든 것이 %i바이트면 %i바이트 %s로 저장한다(원본 1000바이트보다 작을 때만 바꿈)", async (made, kept, mime) => {
      const { bucket, store } = fakeBucket(jpeg);
      const { images, asked } = fakeImages(made);
      expect(await smallPhoto(bucket, images, KEY, "image/jpeg")).toMatchObject({ mime, final: true });
      expect([store.get(smallKey(KEY))?.bytes.byteLength, store.get(smallKey(KEY))?.mime]).toEqual([kept, mime]);
      await smallPhoto(bucket, images, KEY, "image/jpeg");
      expect(asked).toHaveLength(1);
    });
  it("변환이 실패하면(무료 한도 초과 등) 원본을 주고 저장하지 않아 다음에 다시 해 본다", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { bucket, store } = fakeBucket(jpeg);
    const { images, asked } = fakeImages(null);
    const small = await smallPhoto(bucket, images, KEY, "image/jpeg");
    expect([small!.bytes.byteLength, small!.mime, small!.final]).toEqual([1000, "image/jpeg", false]);
    expect(store.has(smallKey(KEY))).toBe(false);
    await smallPhoto(bucket, images, KEY, "image/jpeg");
    expect(asked).toHaveLength(2);
    log.mockRestore();
  });
  it("R2에 저장하지 못해도 사진은 보인다", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { bucket } = fakeBucket(jpeg, true);
    expect(await smallPhoto(bucket, fakeImages(200).images, KEY, "image/jpeg")).toMatchObject({ mime: "image/jpeg", final: false });
    log.mockRestore();
  });
  it("원본이 없으면 null(404)이고 변환하지 않는다", async () => {
    const { images, asked } = fakeImages(200);
    expect(await smallPhoto(fakeBucket({}).bucket, images, KEY, "image/jpeg")).toBeNull();
    expect(asked).toEqual([]);
  });
  it("지울 때는 원본과 작은 사진을 함께", () => {
    expect(withSmallKeys(["a", "b"])).toEqual(["a", "small/a.webp", "b", "small/b.webp"]);
    expect(withSmallKeys([])).toEqual([]);
  });
});

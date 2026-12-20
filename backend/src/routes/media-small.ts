// 휴대폰용 작은 사진 (GET /api/media/:id?size=small, #629). No Workers imports, so it is unit-tested.
// The Worker cannot decode a photo (free plan CPU, see media-image.ts), so Cloudflare Images makes the copy the first time
// someone asks for it, and R2 keeps it next to the original. Photos uploaded before this get one the same way.

/** Widest side to side a small photo may be: twice a phone's width. Narrower photos keep their size. */
export const SMALL_WIDTH = 800;
const SMALL_QUALITY = 80;

/** Where the small copy of an R2 object is kept. */
export const smallKey = (storageKey: string) => `small/${storageKey}.webp`;

/** The keys to delete for these originals: each one and its small copy. R2 ignores a key that is not there. */
export const withSmallKeys = (storageKeys: string[]) => storageKeys.flatMap((key) => [key, smallKey(key)]);

export interface SmallPhoto {
  bytes: ArrayBuffer;
  mime: string;
  etag: string;
  /** false: the copy could not be made and this is the original, so browsers should ask again later. */
  final: boolean;
}

/**
 * The small copy, made and kept when it is not there yet; null when the original is gone. When Images fails (the free
 * 5,000 new copies of a month are used up, or it cannot read the photo) the original is the answer. A copy that is not
 * smaller in bytes is kept as the original bytes, so it is not made again.
 */
export async function smallPhoto(bucket: R2Bucket, images: ImagesBinding, storageKey: string, mime: string): Promise<SmallPhoto | null> {
  const kept = await bucket.get(smallKey(storageKey));
  if (kept) return { bytes: await kept.arrayBuffer(), mime: kept.httpMetadata?.contentType ?? "image/webp", etag: kept.httpEtag, final: true };

  const original = await bucket.get(storageKey);
  if (!original) return null;
  const bytes = await original.arrayBuffer();
  const asIs = { bytes, mime, etag: original.httpEtag };
  try {
    const made = await images
      .input(new Blob([bytes]).stream())
      .transform({ width: SMALL_WIDTH, fit: "scale-down" })
      .output({ format: "image/webp", quality: SMALL_QUALITY });
    const small = await made.response().arrayBuffer();
    const best = small.byteLength > 0 && small.byteLength < bytes.byteLength ? { bytes: small, mime: "image/webp" } : { bytes, mime };
    const saved = await bucket.put(smallKey(storageKey), best.bytes, { httpMetadata: { contentType: best.mime } });
    return { ...best, etag: saved.httpEtag, final: true };
  } catch (error) {
    console.error("media: small photo failed", { key: storageKey, error: String(error) });
    return { ...asIs, final: false };
  }
}

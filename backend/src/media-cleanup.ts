// 버려진 사진·동영상·파일 정리 (#201, 팀장님 남은 작업 배분 7번). scheduled.ts runs it every hour on the hour.
// "Unused" = no post_media row (a draft or a post in the trash keeps its rows, so those stay), not in any 수정 이력
// (post_revisions, #374) and not used outside posts (USED_OUTSIDE_POSTS in routes/media.ts, passed in so this file
// stays free of cloudflare:workers for tests).
// The 7 days count from media.unused_since (0008), which this job keeps by itself every hour: it clears the mark of
// rows used again and marks rows it first sees unused. So the post API is not touched, and a photo taken out of a
// body today gets 7 days (plus up to an hour) before it goes, however old the photo is.

import { withSmallKeys } from "./routes/media-small";

/** Days a row stays unused before it is deleted. */
export const UNUSED_DAYS = 7;
/** Rows deleted per round: under D1's limits, and R2 delete() takes up to 1000 keys (each photo and its small copy). The rest go next hour. */
export const CLEANUP_BATCH = 500;

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/**
 * Every photo:<id> and file:<id> still in a post's 수정 이력 (post_revisions.doc, #332), so opening or restoring an old
 * revision never finds its picture gone (#374, 팀장님 2026-12-11). The history goes with 블로그 초기화 and when a post
 * passes 50 revisions; posts in the trash keep theirs (restorable), so their photos stay too. NOT IN runs it once.
 */
export const REVISION_MEDIA_IDS = `SELECT substr(t.value, instr(t.value, ':') + 1)
  FROM post_revisions r, json_tree(r.doc) t
 WHERE t.key = 'src' AND t.type = 'text' AND (t.value LIKE 'photo:%' OR t.value LIKE 'file:%')`;

/** The three statements, built on the "used outside posts" SQL expression on media m. */
export function cleanupSql(usedOutsidePosts: string) {
  const unused = `NOT EXISTS (SELECT 1 FROM post_media pm WHERE pm.media_id = m.id) AND NOT (${usedOutsidePosts})
    AND m.id NOT IN (${REVISION_MEDIA_IDS})`;
  return {
    /** Used again (put back into a post, or used outside posts): the count starts over next time. */
    clearMark: `UPDATE media AS m SET unused_since = NULL WHERE m.unused_since IS NOT NULL AND NOT (${unused})`,
    /** First seen unused: the 7 days start now. */
    mark: `UPDATE media AS m SET unused_since = ${NOW} WHERE m.unused_since IS NULL AND ${unused}`,
    /**
     * Unused for UNUSED_DAYS, oldest mark first. One statement, so a post binding the photo in between cannot slip
     * through. An original with an edited copy left (edited_from, #347) stays until its last copy is gone.
     */
    deleteExpired: `DELETE FROM media WHERE id IN (
      SELECT m.id FROM media AS m
       WHERE m.unused_since <= strftime('%Y-%m-%dT%H:%M:%fZ','now','-${UNUSED_DAYS} days') AND ${unused}
         AND m.id NOT IN (SELECT edited_from FROM media WHERE edited_from IS NOT NULL)
       ORDER BY m.unused_since LIMIT ${CLEANUP_BATCH})
     RETURNING storage_key, edited_from`,
  };
}

/** Marks, then deletes from D1 and R2. Returns how many rows were deleted. */
export async function cleanUpMedia(db: D1Database, bucket: R2Bucket, usedOutsidePosts: string): Promise<number> {
  const sql = cleanupSql(usedOutsidePosts);
  await db.batch([db.prepare(sql.clearMark), db.prepare(sql.mark)]);
  let deleted = 0;
  // Two rounds at most: deleting the last copy frees its original (one level only, #347), which goes in round two.
  for (let round = 0; round < 2; round++) {
    const { results } = await db.prepare(sql.deleteExpired).all<{ storage_key: string; edited_from: string | null }>();
    if (results.length === 0) break;
    deleted += results.length;
    // D1 first, then R2: a row never points at a missing file. A failed R2 delete only leaves files without rows.
    try {
      await bucket.delete(withSmallKeys(results.map((row) => row.storage_key)));
    } catch (error) {
      console.error("media: R2 delete failed", error);
    }
    if (!results.some((row) => row.edited_from !== null)) break;
  }
  return deleted;
}

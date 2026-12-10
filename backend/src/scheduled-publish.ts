// 예약 발행 (#318, 명세 (1)-선택2): the scheduled job publishes drafts whose publish_at has come. Called from scheduled.ts
// every 5 minutes (/wrangler.jsonc "triggers"). No Express: it takes the D1 database directly, like deleteExpiredKeys.

/** Scheduled posts published in one run; the rest wait for the next run 5 minutes later. */
export const PUBLISH_BATCH_MAX = 100;

/**
 * Publishes the due scheduled drafts: status PUBLISHED, published_at = the scheduled time (not the run time, 팀장님 배분),
 * publish_at cleared, revision + 1 (an editor still holding the old one gets 409). A category deleted since scheduling is
 * dropped instead of blocking the publish. Templates (#317) are never published. Answers how many were published.
 */
export async function publishDuePosts(db: D1Database, now: string): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE posts SET status = 'PUBLISHED', published_at = publish_at, publish_at = NULL, revision = revision + 1, updated_at = ?,
          category_id = CASE WHEN category_id IS NULL
            OR EXISTS (SELECT 1 FROM categories c WHERE c.id = posts.category_id AND c.user_id = posts.author_id) THEN category_id END
        WHERE id IN (SELECT id FROM posts WHERE status = 'DRAFT' AND deleted_at IS NULL AND kind <> 'template'
                       AND publish_at IS NOT NULL AND publish_at <= ? ORDER BY publish_at, id LIMIT ?)`,
    )
    .bind(now, now, PUBLISH_BATCH_MAX)
    .run();
  return result.meta.changes ?? 0;
}

// Scheduled jobs (Cron Triggers in /wrangler.jsonc). Runs outside Express, so it uses the Worker's env directly.
import { env } from "cloudflare:workers";
import { deleteExpiredKeys } from "./http/idempotency";
import { cleanUpMedia } from "./media-cleanup";
import { deleteOldApiErrors } from "./routes/admin-metrics";
import { USED_OUTSIDE_POSTS } from "./routes/media";
import { publishDuePosts } from "./scheduled-publish";
import { purgeOldTrash } from "./routes/post-trash";

/**
 * Every 5 minutes: scheduled posts that are due get published (#318). Idempotency-Key clean-up stays hourly — only on
 * the run at minute 0 — as it was before the cron went to every 5 minutes.
 */
export const scheduled: ExportedHandlerScheduledHandler = async (controller, _env, ctx) => {
  ctx.waitUntil(
    publishDuePosts(env.DB, new Date(controller.scheduledTime).toISOString()).then((published) => {
      console.log(`scheduled posts: published ${published}`);
    }),
  );
  if (new Date(controller.scheduledTime).getUTCMinutes() !== 0) return;
  ctx.waitUntil(
    deleteExpiredKeys(env.DB).then((deleted) => {
      console.log(`idempotency_keys: deleted ${deleted} expired rows`);
    }),
  );
  ctx.waitUntil(
    deleteOldApiErrors(env.DB).then((deleted) => {
      console.log(`api_errors: deleted ${deleted} old rows`);
    }),
  );
  // 글 휴지통(약관 제9조): 지운 지 30일이 지난 글을 완전히 지운다.
  ctx.waitUntil(
    purgeOldTrash(env.DB, new Date(controller.scheduledTime).toISOString())
      .then((purged) => console.log(`post trash: purged ${purged} posts`))
      .catch((error) => console.error("post trash: purge failed", error)),
  );
  // 버려진 사진·파일 정리(#201): 7일 넘게 어느 글에도 안 쓰인 media 줄과 R2 파일.
  ctx.waitUntil(
    cleanUpMedia(env.DB, env.MEDIA, USED_OUTSIDE_POSTS)
      .then((deleted) => {
        console.log(`media: deleted ${deleted} unused rows`);
      })
      // Named, so a failure (say, deployed before 0008's unused_since) is easy to find in the logs (#352 리뷰).
      .catch((error) => console.error("media: clean-up failed", error)),
  );
};

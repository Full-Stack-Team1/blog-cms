// Express 앱. 각 기능 브랜치(feat/backend-<영역>)는 아래 두 곳의 자기 "[자리] <영역>" 줄 바로 밑에만 import와 app.use를 쓴다.
// 자리마다 줄이 떨어져 있어서 기능 PR들을 어떤 순서로 병합해도 서로 충돌하지 않는다(다른 영역의 자리는 건드리지 않는다).
// 요청 입구 순서(front/button_action.md 0절): 같은 출처 확인(403) → 로그인(401) → 요청 수 제한(429) → 처리
import express from "express";
import { apiNotFound, errorHandler, recordServerErrors } from "./http/error-handler";
import { rejectNul } from "./http/no-nul";
import { rateLimit } from "./http/rate-limit";
import { sameOrigin } from "./http/same-origin";
import { healthRouter } from "./routes/health";
// [자리] auth
import { authRouter } from "./routes/auth";
import { meRouter, sessionRouter } from "./routes/auth-me";
import { readLogin } from "./routes/auth-session";
import { adminUsersRouter } from "./routes/admin-users";
// [자리] comment
import { commentsRouter, postCommentsRouter } from "./routes/comments";
import { myCommentsRouter } from "./routes/my-comments";
import { manageCommentsRouter } from "./routes/manage-comments";
import { managePostTrashRouter } from "./routes/post-trash";
import { spamFiltersRouter } from "./routes/spam-filters";
// [자리] profile
import { blogProfileRouter, myBlogProfileRouter } from "./routes/blog-profile";
// [자리] post
import {
  blogPostsRouter, manageNoticesRouter, managePagesRouter, managePostsRouter, manageTemplatesRouter, postsRouter,
} from "./routes/posts";
import { linkPreviewRouter } from "./routes/link-preview";
import { blogTagsRouter, tagsRouter } from "./routes/tags";
// [자리] category
import { blogCategoriesRouter, categoriesRouter } from "./routes/categories";
import { adminCategoriesRouter, categoryNoticeRouter, sharedCategoriesRouter } from "./routes/shared-categories";
// [자리] media
import { mediaRouter } from "./routes/media";
// [자리] editor
import { placesRouter } from "./routes/places";
// [자리] seo
import { postSlugRouter } from "./routes/seo";
// [자리] perf
// [자리] feed
import { feedRouter, usersRouter } from "./routes/feed";
import { homeRouter } from "./routes/home";
// [자리] search
import { searchRouter } from "./routes/search";
// [자리] reaction
import { postCountsRouter, postLikeRouter } from "./routes/post-likes";
import { avatarsRouter } from "./routes/avatars";
import { bookmarksRouter } from "./routes/bookmarks";
// [자리] neighbor
import { neighborGroupsRouter } from "./routes/neighbor-groups";
import { neighborsRouter } from "./routes/neighbors";
import { opinionsRouter, postOpinionsRouter } from "./routes/post-opinions";
// [자리] notification
import { notificationsRouter } from "./routes/notifications";
// [자리] stats
import { postReadRouter, statsRouter } from "./routes/stats";
// [자리] blog-setting
import { blogSettingsRouter } from "./routes/blog-settings";
import { guestbookRouter, manageGuestbookRouter } from "./routes/guestbook";
import { blogResetRouter } from "./routes/blog-reset";
import { myTeamsRouter, teamRouter } from "./routes/blog-members";
// [자리] dm
import { adminDmRouter, blockRouter, dmRouter } from "./routes/dm";
// [자리] report
import { adminReportsRouter, reportsRouter } from "./routes/reports";
// [자리] admin
import { adminMetricsRouter, recordApiError } from "./routes/admin-metrics";
import { adminSiteSettingsRouter, siteSettingsRouter } from "./routes/site-settings";
import { adminPostsRouter } from "./routes/admin-posts";
import { adminNotesRouter } from "./routes/admin-notes";
import { adminMonthlyRouter } from "./routes/admin-monthly";
import { adminHomeLayoutRouter } from "./routes/home-layout";
import { adminHomePicksRouter } from "./routes/home-picks";
import { adminSupportRouter, supportRouter } from "./routes/support";
import { adminBannedWordsRouter, adminCommentsRouter } from "./routes/moderation";
import { adminIssuesRouter, issuesRouter } from "./routes/issues";
import { notesRouter } from "./routes/notes";

export const app = express();

app.use("/api", sameOrigin);
// 로그인 미들웨어(feat/backend-auth-*)는 여기, sameOrigin과 rateLimit 사이에 넣는다.
app.use("/api", readLogin);
app.use("/api", rateLimit);
app.use(express.json({ limit: "1mb" }));
app.use("/api", rejectNul); // NUL 문자가 든 본문·쿼리·주소는 어느 영역이든 400

// 영역별 라우터
app.use("/api/health", healthRouter);
// [자리] auth
app.use("/api/auth", authRouter);
app.use("/api/me", meRouter);
app.use("/api/session", sessionRouter);
app.use("/api/admin/users", adminUsersRouter);
// [자리] comment
app.use("/api/posts/:postId/comments", postCommentsRouter);
app.use("/api/comments", commentsRouter);
app.use("/api/posts/:postId/opinions", postOpinionsRouter);
app.use("/api/opinions", opinionsRouter);
app.use("/api/me/comments", myCommentsRouter);
app.use("/api/manage/comments", manageCommentsRouter);
app.use("/api/blog", spamFiltersRouter);
// [자리] profile
app.use("/api/blogs/:userId", blogProfileRouter);
app.use("/api/blog", myBlogProfileRouter);
// [자리] post
app.use("/api/posts", postsRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/blogs/:userId/tags", blogTagsRouter);
app.use("/api/blogs/:userId/posts", blogPostsRouter);
app.use("/api/manage/posts", managePostsRouter);
app.use("/api/link-preview", linkPreviewRouter);
app.use("/api/manage/notices", manageNoticesRouter);
app.use("/api/manage/pages", managePagesRouter);
app.use("/api/manage/templates", manageTemplatesRouter);
app.use("/api/manage/trash", managePostTrashRouter);
// [자리] category
app.use("/api/categories", categoriesRouter);
app.use("/api/categories", sharedCategoriesRouter);
app.use("/api/posts", categoryNoticeRouter);
app.use("/api/admin/categories", adminCategoriesRouter);
app.use("/api/blogs/:userId/categories", blogCategoriesRouter);
// [자리] media
app.use("/api/media", mediaRouter);
// [자리] editor
app.use("/api/places", placesRouter);
// [자리] seo
app.use("/api/post-slug", postSlugRouter);
// [자리] perf
// [자리] feed
app.use("/api/feed", feedRouter);
app.use("/api/home", homeRouter);
// [자리] search
app.use("/api/search", searchRouter);
// [자리] reaction
app.use("/api/posts", postLikeRouter);
app.use("/api/post-counts", postCountsRouter);
app.use("/api/bookmarks", bookmarksRouter);
// [자리] neighbor
app.use("/api/neighbors", neighborsRouter);
app.use("/api/neighbor-groups", neighborGroupsRouter);
// [자리] notification
app.use("/api/notifications", notificationsRouter);
app.use("/api/notes", notesRouter);
// [자리] stats
app.use("/api/posts", postReadRouter);
app.use("/api/stats", statsRouter);
// [자리] blog-setting
app.use("/api/blog", blogSettingsRouter);
app.use("/api/blogs/:userId/guestbook", guestbookRouter);
app.use("/api/manage/guestbook", manageGuestbookRouter);
app.use("/api/blog", blogResetRouter);
// [자리] team
app.use("/api/blog/members", teamRouter);
app.use("/api/me/teams", myTeamsRouter);
// [자리] dm
app.use("/api/dm", dmRouter);
app.use("/api/users", blockRouter);
app.use("/api/users", usersRouter);
app.use("/api/avatars", avatarsRouter);
app.use("/api/admin/dm", adminDmRouter);
// [자리] report
app.use("/api/reports", reportsRouter);
app.use("/api/admin/reports", adminReportsRouter);
// [자리] admin
app.use("/api/admin/metrics", adminMetricsRouter);
app.use("/api/site-settings", siteSettingsRouter);
app.use("/api/admin/site-settings", adminSiteSettingsRouter);
app.use("/api/admin/posts", adminPostsRouter);
app.use("/api/admin/notes", adminNotesRouter);
app.use("/api/admin/monthly-blogs", adminMonthlyRouter);
app.use("/api/admin/home-layout", adminHomeLayoutRouter);
app.use("/api/admin/home-picks", adminHomePicksRouter);
app.use("/api/support", supportRouter);
app.use("/api/admin/support", adminSupportRouter);
app.use("/api/admin/comments", adminCommentsRouter);
app.use("/api/admin/banned-words", adminBannedWordsRouter);
app.use("/api/issues", issuesRouter);
app.use("/api/admin/issues", adminIssuesRouter);

app.use("/api", apiNotFound);
recordServerErrors(recordApiError); // 5xx → api_errors (운영 홈 "최근 오류")
app.use(errorHandler);

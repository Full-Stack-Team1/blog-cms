// 글 공감 ♡ (button_action.md 8-4). Types only.

/**
 * POST /api/posts/:id/like and DELETE /api/posts/:id/like (Idempotency-Key needed, no body) → data.
 * Liking twice or taking back a like that is not there answers 200 with the state as it is.
 */
export interface PostLikeState {
  liked: boolean;
  likeCount: number;
}

/**
 * One post in GET /api/post-counts. commentCount: its comments and replies not deleted. bookmarked: I put a 책갈피 on
 * it (8-14; false when signed out).
 */
export interface PostCount extends PostLikeState {
  postId: string;
  commentCount: number;
  bookmarked: boolean;
}

/**
 * GET /api/post-counts?ids=a,b,c (50 ids at most) → data: the ♡ and 💬 numbers of the posts the viewer may read, in the
 * order asked, for list pages and the feed. A missing post or one the viewer may not read is left out. Signed out:
 * liked is false.
 */
export interface PostCounts {
  items: PostCount[];
}

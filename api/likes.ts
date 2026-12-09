// 글 공감 ♡ (button_action.md 8-4). Types only.

/**
 * POST /api/posts/:id/like and DELETE /api/posts/:id/like (Idempotency-Key needed, no body) → data.
 * Liking twice or taking back a like that is not there answers 200 with the state as it is.
 */
export interface PostLikeState {
  liked: boolean;
  likeCount: number;
}

/** One post in GET /api/post-likes. */
export interface PostLikeCount extends PostLikeState {
  postId: string;
}

/**
 * GET /api/post-likes?ids=a,b,c (50 ids at most) → data: the counts of the posts the viewer may read, in the order
 * asked. A missing post or one the viewer may not read is left out. Signed out: liked is false.
 */
export interface PostLikeCounts {
  items: PostLikeCount[];
}

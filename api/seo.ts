// 검색·공유 (명세 (3)-필수2, backend/src/routes/seo.ts). GET /api/post-slug/:key 응답 data.

/** 글 주소의 id 또는 슬러그로 찾은 글. slug는 0032가 처음 발행할 때 정한다(제목 + id 앞 8자, 고쳐도 그대로).
 * id로 물었을 때 공개 글이 아니고 내 글도 아니면 slug는 null(제목이 담겨 있어서). */
export interface PostSlug {
  id: string;
  slug: string | null;
}

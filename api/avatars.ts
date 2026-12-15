// 여러 회원의 프로필 사진을 한 번에 (팀장 2026-12-15). Types only.
/** 한 회원의 프로필 사진: 올린 사진 id, GET /api/media/:id로 그린다. */
export interface Avatar {
  userId: string;
  image: string;
}
/** GET /api/avatars?ids=a,b,c (한 번에 50명까지) → data: 사진을 올린 회원만, 물어본 순서대로. 로그인 없이 볼 수 있다. */
export interface Avatars {
  items: Avatar[];
}

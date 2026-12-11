// 빈 자리 타입(화면마다 /api/admin 타입으로 바꾼다)
// Op's server router types (#128). The backend was not brought over, so these are
// placeholders until each screen is fitted to the blog API.
export type AppRouter = Record<string, unknown>;
export type AppRouterClient = Record<string, unknown>;
export type RegionTreeNode = { children?: RegionTreeNode[]; code: string; name: string };

// 서버 연결 전까지 빈 목록을 돌려준다
// The operator screens were imported without its backend (#128).
// Every server call lands here and answers "nothing yet": an empty list that also
// carries the usual paged-result fields, so both `data.map` and `data.items` work.
export type FakeResult = ReturnType<typeof emptyResult>;

export const emptyResult = () =>
  Object.assign([] as unknown[], {
    boards: [],
    items: [],
    rows: [],
    data: [],
    list: [],
    total: 0,
    totalCount: 0,
    count: 0,
    page: 1,
    pageCount: 0,
    totalPages: 0,
    nextCursor: null,
    hasMore: false,
    ok: true,
  });

export const fakeCall = async (): Promise<FakeResult> => emptyResult();

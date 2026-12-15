// 목록의 페이지 번호를 주소(?page=)에 둔다 (팀장 2026-12-15). 화면 상태로만 두면 [뒤로]가 앞 페이지가 아니라 그 전에 보던 화면으로
// 갔다. 번호를 누를 때마다 방문 기록이 하나씩 생겨 뒤로·앞으로·새로고침·글에서 돌아오기가 모두 보던 페이지로 온다.
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

/** 이 표시가 있는 이동은 맨 위로 올리지 않는다 (hooks/use-scroll-memory.ts). */
export const KEEP_SCROLL = { keepScroll: true };

/** [지금 페이지(1부터), 옮기기]. replace: 방문 기록을 만들지 않는다(거르기를 바꿔 1페이지로 돌아갈 때). */
export function usePageParam(): [number, (page: number, options?: { replace?: boolean }) => void] {
  const [params, setParams] = useSearchParams();
  const n = Number(params.get("page"));
  const page = Number.isInteger(n) && n > 1 ? n : 1;
  // setParams는 주소가 바뀔 때마다 새 함수라, 부르는 쪽 effect가 다시 돌지 않게 ref로 잡는다.
  const set = useRef(setParams);
  set.current = setParams;
  const setPage = useCallback((next: number, options: { replace?: boolean } = {}) => {
    set.current((old) => {
      const q = new URLSearchParams(old);
      if (next > 1) q.set("page", String(next)); else q.delete("page");
      return q;
    }, { replace: options.replace, state: KEEP_SCROLL });
  }, []);
  return [page, setPage];
}

/** 거르기(filters)가 바뀌면 1페이지부터. 처음 그릴 때는 주소의 페이지를 그대로 둔다. */
export function useFirstPageOn(filters: unknown[], page: number, setPage: (page: number, options?: { replace?: boolean }) => void) {
  const key = JSON.stringify(filters);
  const before = useRef(key);
  useEffect(() => {
    if (before.current === key) return;
    before.current = key;
    if (page > 1) setPage(1, { replace: true });
  }, [key, page, setPage]);
}

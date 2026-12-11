// 사용자 목록 불러오기(사용자 관리·쪽지 화면이 같이 쓴다). 검색어는 한 글자씩 바뀔 때마다 다시 묻고(150ms 모아서),
// 늦게 온 옛 답은 버린다.
import { useEffect, useState } from "react";
import { type AdminUserPage, loadAdminUsers } from "@/utils/admin-users";

export function useAdminUsers(q: string, page: number, reload = 0) {
  const [state, setState] = useState<{ data: AdminUserPage | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let on = true;
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(() => {
      void loadAdminUsers(q, page).then((r) => {
        if (on) setState(r.ok ? { data: r.data, error: null, loading: false } : { data: null, error: r.error, loading: false });
      });
    }, 150);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [q, page, reload]);
  return state;
}

// Page title of a 관리 page: "글 관리 19" (count in grey), an optional small note ("최근 3일") and a right-hand slot
// (the [글 쓰기 ✎] box, or the "2026-11-20 23:07 기준" time).
import type { ReactNode } from "react";

export function ManageHead({ title, count, note, right, accent }: { title: string; count?: number; note?: string; right?: ReactNode; accent?: string }) {
  return (
    <header className="bm-head">
      <h2>{accent && <em>{accent} </em>}{title}{count !== undefined && <small>{count}</small>}{note && <small>{note}</small>}</h2>
      {right}
    </header>
  );
}

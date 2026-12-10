// 서로이웃 신청 (8-15): people who added me that I have not added back (GET /api/neighbors/requests), newest first.
// [이웃추가] adds them back (POST /api/neighbors/:userId), which makes us 서로이웃 and takes them off this list.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { USERS } from "@/dummy/blog";
import { useBlogCtx } from "@/contexts/blog-context";
import { blogHref } from "@/utils/blog-routes";
import { relTime } from "@/utils/blog-view";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadNeighborRequests, setNeighbor } from "@/utils/server-data";
import { SettingsHead } from "./settings-head";

type Request = { userId: string; requestedAt: string };

export function SettingsRequests() {
  const { b } = useBlogCtx();
  const [rows, setRows] = useState<Request[]>([]);
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void loadNeighborRequests().then((list) => { if (live && list) setRows(list); });
    return () => { live = false; };
  }, []);
  const addBack = (userId: string) => void setNeighbor(userId, true).then((err) => {
    if (err) { b.say(err); return; }
    setRows((r) => r.filter((x) => x.userId !== userId));
    b.say("서로이웃이 되었어요.");
  });
  return (
    <section className="bs-page">
      <SettingsHead title="서로이웃 신청" />
      {rows.length === 0
        ? <p className="bs-empty">받은 서로이웃 신청이 없습니다.</p>
        : (
          <ul className="bs-list" aria-label="서로이웃 신청 목록">
            {rows.map((r) => (
              <li key={r.userId}>
                <Link to={blogHref.blog(r.userId)}>{USERS[r.userId]?.name ?? "알 수 없음"}</Link>
                <small>{relTime(r.requestedAt)}</small>
                <button type="button" className="bs-button" onClick={() => addBack(r.userId)}>이웃추가</button>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

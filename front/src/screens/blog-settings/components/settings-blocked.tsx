// 차단된 글목록 (8-15, #398): 스팸 필터에 걸려 내 댓글 휴지통으로 간 댓글(GET /api/blog/blocked?page=), 최신순 20개씩.
// 줄마다 쓴 사람 · 글 제목 · 댓글 · 시각 · 걸린 필터. 복구·영구 삭제는 블로그 관리 → 댓글 관리 휴지통에서 한다.
import { useEffect, useState } from "react";
import { usePageParam } from "@/hooks/use-page-param";
import { Link } from "react-router-dom";
import { blogHref } from "@/utils/blog-routes";
import { dotDateTime } from "@/utils/blog-view";
import { SPAM_FIELD_LABEL, loadBlockedComments, type BlockedPage } from "@/utils/spam-filters";
import { SettingsHead } from "./settings-head";

export function SettingsBlocked() {
  const [page, setPage] = usePageParam();
  const [data, setData] = useState<BlockedPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadBlockedComments(page).then((r) => {
      if (!live) return;
      setData(r.ok ? r.data : null);
      setError(r.ok ? null : r.error);
    });
    return () => { live = false; };
  }, [page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <section className="bs-page">
      <SettingsHead title="차단된 글목록" />
      <p className="bs-hint">
        스팸 필터에 걸려 휴지통으로 간 댓글과 문장 의견이에요. 복구하거나 영구 삭제하려면 <Link to={blogHref.manage("comments/trash")}>댓글 관리 → 휴지통</Link>으로 가세요.
      </p>
      {error ? <p className="bs-empty">{error}</p>
        : !data || data.items.length === 0 ? <p className="bs-empty">차단된 글이 없습니다.</p>
        : (
          <ul className="bs-list" aria-label="차단된 글목록">
            {data.items.map((c) => (
              <li key={c.id} className="bs-blocked">
                <div>
                  <b>{c.nickname ?? "알 수 없음"}</b>
                  <Link to={blogHref.post(c.postId)}>{c.postTitle}</Link>
                  {c.quote !== null && <small>문장 의견 <q>{c.quote}</q></small>}
                  <p>{c.text}</p>
                  <small>{dotDateTime(c.at)} · 걸린 필터: {c.spam.map((f) => SPAM_FIELD_LABEL[f]).join(" · ")}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      {pages > 1 && (
        <div className="bs-pager">
          <button type="button" className="bs-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
          <span>{page} / {pages}</span>
          <button type="button" className="bs-button" disabled={page >= pages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      )}
    </section>
  );
}

// 유입 경로 (Tistory /manage/statistics/referrer, measured 2026-11-20): "유입 경로 최근 3일" + "기준" time; two boxes:
// 순위 (address · count) and 로그 with [최신순 ⌄] (최신순 · 유입순). Dummy referrers (button_action.md 8-13).
import { useStats } from "@/hooks/use-stats";
import { useState } from "react";
import { TODAY } from "@/dummy/blog";
import { REFERRERS } from "@/dummy/blog-manage";
import { dashDateTime } from "@/utils/blog-view";
import { ManageHead } from "./manage-head";
import { ManageDropdown } from "./manage-dropdown";

export function ManageReferrer() {
  useStats();
  const [sort, setSort] = useState<"최신순" | "유입순">("최신순");
  const ranked = [...REFERRERS].sort((a, b) => b.count - a.count);
  const log = sort === "최신순" ? [...REFERRERS].sort((a, b) => b.at.localeCompare(a.at)) : ranked;
  return (
    <section className="bm-page">
      <ManageHead title="유입 경로" note="최근 3일" right={<span className="bm-when">{TODAY} 기준</span>} />
      <div className="bm-ref">
        <section className="bm-box bm-card" aria-labelledby="bm-ref-rank">
          <h3 id="bm-ref-rank">순위</h3>
          {ranked.length === 0 ? <p className="bm-muted">유입된 경로가 없습니다.</p>
            : <ol className="bm-rank">{ranked.map((r, i) => <li key={r.url}><i>{i + 1}</i><span>{r.url}</span><b>{r.count}</b></li>)}</ol>}
        </section>
        <section className="bm-box bm-card" aria-labelledby="bm-ref-log">
          <div className="bm-card-head">
            <h3 id="bm-ref-log">로그</h3>
            <ManageDropdown label={sort} align="right" groups={[{ items: (["최신순", "유입순"] as const).map((s) => ({ label: s, on: sort === s, onClick: () => setSort(s) })) }]} />
          </div>
          {log.length === 0 ? <p className="bm-muted">유입 경로 데이터가 없습니다.</p>
            : <ul className="bm-log">{log.map((r) => <li key={r.url}><span>{dashDateTime(r.at)}</span><a href={r.url} target="_blank" rel="noreferrer">{r.url}</a></li>)}</ul>}
        </section>
      </div>
    </section>
  );
}

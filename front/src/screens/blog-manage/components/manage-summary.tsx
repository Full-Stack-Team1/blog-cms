// The number row on top of 블로그관리 홈 and 방문 통계 (Tistory): 오늘·어제·누적 조회수 | 오늘·어제·누적 방문자 | 구독자, and an optional right slot.
import type { ReactNode } from "react";
import { DAILY_VIEWS, DAILY_VISITORS, NEIGHBORS_OF_ME } from "@/dummy/blog";
import { STATS_TOTAL } from "@/utils/server-data";

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);

export function ManageSummary({ right }: { right?: ReactNode }) {
  const last = DAILY_VIEWS.length - 1;
  const groups: [string, number][][] = [
    [["오늘 조회수", DAILY_VIEWS[last]], ["어제 조회수", DAILY_VIEWS[last - 1]], ["누적 조회수", STATS_TOTAL?.views ?? sum(DAILY_VIEWS)]],
    [["오늘 방문자", DAILY_VISITORS[last]], ["어제 방문자", DAILY_VISITORS[last - 1]], ["누적 방문자", STATS_TOTAL?.visitors ?? sum(DAILY_VISITORS)]],
    [["구독자", STATS_TOTAL?.subscribers ?? NEIGHBORS_OF_ME.length]],
  ];
  return (
    <section className="bm-box bm-summary" aria-label="요약">
      {groups.map((g) => (
        <dl key={g[0][0]}>{g.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      ))}
      {right}
    </section>
  );
}

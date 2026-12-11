// 운영 홈 지표 (docs/operator-design.md 3-1 운영 홈). GET /api/admin/metrics?range=1h|24h|7d|30d, role=admin only. Types only.
// Cloudflare 숫자는 GraphQL Analytics API(토큰 CF_API_TOKEN·계정 CF_ACCOUNT_ID)에서, 블로그 숫자는 D1에서 읽는다.
// 서버가 1분 동안 같은 답을 다시 쓴다(운영자가 여러 명이어도 Cloudflare 호출이 늘지 않게).

export type MetricsRange = "1h" | "24h" | "7d" | "30d";

/** up 정상 · down 이상 · off 설정 안 됨(키·토큰 없음). */
export type TargetState = "up" | "down" | "off";

export interface MetricsTarget {
  id: "worker" | "d1" | "r2" | "chat" | "google" | "odsay" | "naver" | "tmap";
  name: string;
  state: TargetState;
  /** "42ms", "오늘 3/30회", "설정 안 됨" … */
  detail: string;
}

export interface MetricsAlert {
  id: string;
  level: "danger" | "warning";
  text: string;
}

/** Worker 핵심 지표(고른 기간). previousRequests = 바로 앞 같은 길이 기간의 요청 수. */
export interface MetricsWorker {
  requests: number;
  errors: number;
  subrequests: number;
  cpuP50Ms: number | null;
  cpuP99Ms: number | null;
  previousRequests: number | null;
}

/** 시간 칸마다 값. labels[i]와 각 배열의 i번째가 같은 칸. */
export interface MetricsSeries {
  labels: string[];
  a: number[];
  b: number[];
}

/** 무료 한도 게이지. used가 null이면 읽지 못함. */
export interface MetricsQuota {
  id: "worker-requests" | "d1-rows-read" | "d1-rows-written" | "d1-storage" | "r2-storage" | "r2-class-a" | "r2-class-b";
  label: string;
  used: number | null;
  limit: number;
  unit: string;
}

export interface MetricsTodo {
  reportsPending: number;
  /** 24시간 넘게 처리 안 한 신고 수. */
  reportsOverdue: number;
  /** 고객센터 표가 아직 없어 null. */
  supportPending: number | null;
  /** 운영자가 숨긴 글(admin_locked, 지우지 않은 것). */
  lockedPosts: number;
  today: { users: number; posts: number; comments: number; reads: number };
}

/** 같은 주소·상태 코드의 5xx를 묶은 줄. path의 id 자리는 :id. */
export interface MetricsError {
  lastAt: string;
  method: string;
  path: string;
  status: number;
  count: number;
}

export interface AdminMetrics {
  range: MetricsRange;
  generatedAt: string;
  cloudflare: { configured: boolean; error: string | null };
  deploy: { versionId: string; at: string; author: string | null } | null;
  targets: MetricsTarget[];
  alerts: MetricsAlert[];
  worker: MetricsWorker | null;
  /** a = 요청, b = 오류 */
  workerSeries: MetricsSeries | null;
  /** a = 읽은 행, b = 쓴 행 */
  d1Series: MetricsSeries | null;
  quotas: MetricsQuota[];
  todo: MetricsTodo;
  errors: MetricsError[];
}

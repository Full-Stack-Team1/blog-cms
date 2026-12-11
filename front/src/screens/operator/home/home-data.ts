// 운영 홈(/moderator)이 보여 주는 값의 모양.
// 서버 GET /api/admin/metrics(api/admin-metrics.ts, 관리자만)의 답을 fromMetrics()로 화면 값으로 바꾼다.
// 서버가 없을 때(로컬 계정 모드)나 실패했을 때만 exampleHome()을 쓰고 화면에 "예시 데이터"라고 표시한다.

export type HomeRange = "1h" | "24h" | "7d" | "30d";

export const HOME_RANGES: { id: HomeRange; label: string }[] = [
  { id: "1h", label: "1시간" },
  { id: "24h", label: "24시간" },
  { id: "7d", label: "7일" },
  { id: "30d", label: "30일" },
];

/** 자동 새로고침 간격(초). 0 = 끔. */
export const REFRESH_CHOICES = [0, 30, 60] as const;
export type RefreshSeconds = (typeof REFRESH_CHOICES)[number];

/** up 정상 · down 이상 · off 설정 안 됨. */
export type TargetState = "up" | "down" | "off";
export type HomeTarget = { id: string; name: string; state: TargetState; detail: string };

export type AlertLevel = "danger" | "warning";
export type HomeAlert = { id: string; level: AlertLevel; text: string };

export type HomeKpi = { id: string; label: string; value: string; note: string; tone?: "good" | "bad" };

/** 그래프 한 줄(또는 막대 한 묶음). */
export type HomeSeries = { id: string; label: string; values: number[] };
export type HomeChart = { id: string; title: string; kind: "line" | "bar"; labels: string[]; series: HomeSeries[] };

/** 무료 한도 게이지: used / limit. */
export type HomeQuota = { id: string; label: string; used: number; limit: number; unit: string };

export type HomeTodo = { id: string; label: string; value: string; note: string; href: string; urgent?: boolean };

export type HomeError = { id: string; at: string; status: number; path: string; count: number };

export type OperatorHomeData = {
  example: boolean;
  /** 예시 데이터를 보여 주는 까닭, 또는 Cloudflare 지표를 못 읽은 까닭. */
  notice: string | null;
  updatedAt: string;
  deploy: { version: string; at: string } | null;
  targets: HomeTarget[];
  alerts: HomeAlert[];
  kpis: HomeKpi[];
  charts: HomeChart[];
  quotas: HomeQuota[];
  todos: HomeTodo[];
  errors: HomeError[];
};

/** 게이지 색이 바뀌는 사용률(설계: 80% 넘으면 경고, 95% 넘으면 위험). */
export const QUOTA_WARN = 0.8;
export const QUOTA_DANGER = 0.95;

// ---- 예시 값 ------------------------------------------------------------------

const POINTS: Record<HomeRange, number> = { "1h": 12, "24h": 24, "7d": 7, "30d": 30 };

function axis(range: HomeRange): string[] {
  const n = POINTS[range];
  if (range === "1h") return Array.from({ length: n }, (_, i) => `${i * 5}분`);
  if (range === "24h") return Array.from({ length: n }, (_, i) => `${i}시`);
  return Array.from({ length: n }, (_, i) => `${i + 1}일`);
}

/** 하루 흐름처럼 보이는 예시 곡선(새벽에 낮고 저녁에 높다). */
function wave(n: number, base: number, swing: number, seed: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const day = Math.sin(((i / n) * 2 - 0.5) * Math.PI);
    const jitter = Math.sin((i + 1) * seed) * 0.12;
    return Math.max(0, Math.round(base + swing * (day + jitter)));
  });
}

export function exampleHome(range: HomeRange): OperatorHomeData {
  const n = POINTS[range];
  const labels = axis(range);
  return {
    example: true,
    notice: null,
    updatedAt: new Date().toLocaleTimeString("ko-KR", { hour12: false }),
    deploy: { version: "12b70dc8", at: "12-09 22:10" },
    targets: [
      { id: "worker", name: "Worker API", state: "up", detail: "42ms" },
      { id: "d1", name: "D1 DB", state: "up", detail: "8ms" },
      { id: "r2", name: "R2 파일", state: "up", detail: "31ms" },
      { id: "chat", name: "실시간 대화", state: "up", detail: "연결 12개" },
      { id: "google", name: "Google 로그인", state: "up", detail: "120ms" },
      { id: "odsay", name: "ODsay", state: "down", detail: "시간 초과" },
      { id: "naver", name: "Naver 길찾기", state: "up", detail: "210ms" },
      { id: "tmap", name: "TMAP", state: "up", detail: "180ms" },
    ],
    alerts: [
      { id: "odsay", level: "danger", text: "ODsay가 3분째 응답 없음 · 대중교통 길찾기가 안 돼요" },
      { id: "d1-read", level: "warning", text: "D1 오늘 읽은 행이 무료 한도의 82% · 기준 80%" },
    ],
    kpis: [
      { id: "req", label: "요청", value: "18,420", note: "+12% 어제보다", tone: "good" },
      { id: "err", label: "오류율", value: "0.4%", note: "5xx 74건" },
      { id: "p99", label: "응답 p99", value: "640ms", note: "p50 48ms" },
      { id: "cpu", label: "CPU 평균", value: "3.1ms", note: "요청당" },
    ],
    charts: [
      {
        id: "worker",
        title: "Worker 요청 · 오류",
        kind: "line",
        labels,
        series: [
          { id: "req", label: "요청", values: wave(n, 700, 550, 1.7) },
          { id: "err", label: "오류 ×20", values: wave(n, 60, 50, 2.3) },
        ],
      },
      {
        id: "d1",
        title: "D1 읽은 행 · 쓴 행",
        kind: "bar",
        labels,
        series: [
          { id: "read", label: "읽기(천)", values: wave(n, 55, 45, 1.1) },
          { id: "write", label: "쓰기(백)", values: wave(n, 6, 5, 2.9) },
        ],
      },
    ],
    quotas: [
      { id: "worker-req", label: "Worker 요청 (오늘)", used: 18_420, limit: 100_000, unit: "건" },
      { id: "d1-read", label: "D1 읽은 행 (오늘)", used: 4_100_000, limit: 5_000_000, unit: "행" },
      { id: "d1-write", label: "D1 쓴 행 (오늘)", used: 9_000, limit: 100_000, unit: "행" },
      { id: "d1-size", label: "D1 저장 용량", used: 42, limit: 5_000, unit: "MB" },
      { id: "r2-size", label: "R2 저장 용량", used: 610, limit: 10_000, unit: "MB" },
      { id: "r2-ops", label: "R2 읽기·쓰기 (이번 달)", used: 31_000, limit: 1_000_000, unit: "회" },
    ],
    todos: [
      { id: "reports", label: "신고 대기", value: "3", note: "1건 24시간 넘음", href: "/moderator/reports", urgent: true },
      { id: "support", label: "문의 대기", value: "1", note: "고객센터로", href: "/moderator/support" },
      { id: "locked", label: "운영자가 숨긴 글", value: "2", note: "글 관리로", href: "/moderator/posts?tab=locked" },
      { id: "today", label: "오늘 새 회원 · 글 · 댓글", value: "4 · 27 · 88", note: "블로그 전체", href: "/moderator/users" },
    ],
    errors: [
      { id: "e1", at: "12:38", status: 502, path: "/api/places/route?mode=transit", count: 41 },
      { id: "e2", at: "11:02", status: 500, path: "/api/media/images", count: 3 },
      { id: "e3", at: "09:15", status: 500, path: "/api/posts/:id/comments", count: 1 },
    ],
  };
}

// ---- 서버 답 → 화면 값 ------------------------------------------------------------
// 서버 타입(api/admin-metrics.ts)에서 화면이 쓰는 부분만 옮겨 적었다. 서버 타입이 바뀌면 여기도 맞춘다.

type MetricsSeries = { labels: string[]; a: number[]; b: number[] };
export type AdminMetrics = {
  range: HomeRange;
  generatedAt: string;
  cloudflare: { configured: boolean; error: string | null };
  deploy: { versionId: string; at: string; author: string | null } | null;
  targets: HomeTarget[];
  alerts: HomeAlert[];
  worker: {
    requests: number;
    errors: number;
    subrequests: number;
    cpuP50Ms: number | null;
    cpuP99Ms: number | null;
    previousRequests: number | null;
  } | null;
  workerSeries: MetricsSeries | null;
  d1Series: MetricsSeries | null;
  quotas: { id: string; label: string; used: number | null; limit: number; unit: string }[];
  todo: {
    reportsPending: number;
    reportsOverdue: number;
    supportPending: number | null;
    lockedPosts: number;
    today: { users: number; posts: number; comments: number; reads: number };
  };
  errors: { lastAt: string; method: string; path: string; status: number; count: number }[];
};

const num = (v: number) => v.toLocaleString("ko-KR");
const ms = (v: number | null) => (v === null ? "—" : `${v < 10 ? v.toFixed(1) : Math.round(v)}ms`);
const time = (iso: string, withDate = false) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", withDate ? { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false } : { hour: "2-digit", minute: "2-digit", hour12: false });
};

function kpis(w: AdminMetrics["worker"]): HomeKpi[] {
  if (!w) {
    return [
      { id: "req", label: "요청", value: "—", note: "Cloudflare 지표 없음" },
      { id: "err", label: "오류율", value: "—", note: "" },
      { id: "p99", label: "CPU p99", value: "—", note: "" },
      { id: "sub", label: "바깥 호출", value: "—", note: "" },
    ];
  }
  const change = w.previousRequests ? (w.requests - w.previousRequests) / w.previousRequests : null;
  const rate = w.requests ? w.errors / w.requests : 0;
  return [
    {
      id: "req",
      label: "요청",
      value: num(w.requests),
      note: change === null ? "앞 기간 없음" : `${change >= 0 ? "+" : ""}${Math.round(change * 100)}% 앞 기간보다`,
      tone: change === null ? undefined : change >= 0 ? "good" : undefined,
    },
    { id: "err", label: "오류율", value: `${(rate * 100).toFixed(1)}%`, note: `오류 ${num(w.errors)}건`, tone: rate > 0.01 ? "bad" : undefined },
    { id: "p99", label: "CPU p99", value: ms(w.cpuP99Ms), note: `p50 ${ms(w.cpuP50Ms)} · 무료 한도 10ms` , tone: (w.cpuP99Ms ?? 0) > 10 ? "bad" : undefined },
    { id: "sub", label: "바깥 호출", value: num(w.subrequests), note: "Worker가 부른 fetch" },
  ];
}

function charts(m: AdminMetrics): HomeChart[] {
  const out: HomeChart[] = [];
  if (m.workerSeries) {
    out.push({
      id: "worker",
      title: "Worker 요청 · 오류",
      kind: "line",
      labels: m.workerSeries.labels,
      series: [
        { id: "req", label: "요청", values: m.workerSeries.a },
        { id: "err", label: "오류", values: m.workerSeries.b },
      ],
    });
  }
  if (m.d1Series) {
    out.push({
      id: "d1",
      title: "D1 읽은 행 · 쓴 행",
      kind: "bar",
      labels: m.d1Series.labels,
      series: [
        { id: "read", label: "읽기", values: m.d1Series.a },
        { id: "write", label: "쓰기", values: m.d1Series.b },
      ],
    });
  }
  return out;
}

function todos(t: AdminMetrics["todo"]): HomeTodo[] {
  const optional = (v: number | null) => (v === null ? "—" : num(v));
  return [
    {
      id: "reports",
      label: "신고 대기",
      value: num(t.reportsPending),
      note: t.reportsOverdue ? `${t.reportsOverdue}건 24시간 넘음` : "밀린 신고 없음",
      href: "/moderator/reports",
      urgent: t.reportsOverdue > 0,
    },
    { id: "support", label: "문의 대기", value: optional(t.supportPending), note: t.supportPending === null ? "고객센터 준비 중" : "고객센터로", href: "/moderator/support" },
    { id: "locked", label: "운영자가 숨긴 글", value: String(t.lockedPosts), note: "글 관리로", href: "/moderator/posts?tab=locked" },
    {
      id: "today",
      label: "오늘 새 회원 · 글 · 댓글",
      value: `${num(t.today.users)} · ${num(t.today.posts)} · ${num(t.today.comments)}`,
      note: `오늘 읽힌 글 ${num(t.today.reads)}회`,
      href: "/moderator/users",
    },
  ];
}

export function fromMetrics(m: AdminMetrics): OperatorHomeData {
  return {
    example: false,
    notice: !m.cloudflare.configured
      ? "Cloudflare 토큰이 없어 서비스 지표·그래프·무료 한도 일부가 비어 있어요"
      : m.cloudflare.error,
    updatedAt: time(m.generatedAt),
    deploy: m.deploy ? { version: m.deploy.versionId.slice(0, 8), at: time(m.deploy.at, true) } : null,
    targets: m.targets,
    alerts: m.alerts,
    kpis: kpis(m.worker),
    charts: charts(m),
    // 읽지 못한 한도(used = null)는 빼고 보여 준다.
    quotas: m.quotas.flatMap((q) => (q.used === null ? [] : [{ ...q, used: q.used }])),
    todos: todos(m.todo),
    errors: m.errors.map((e) => ({ id: `${e.method} ${e.path} ${e.status}`, at: time(e.lastAt, true), status: e.status, path: `${e.method} ${e.path}`, count: e.count })),
  };
}

// HTTP 응답 시간 측정(#157). 쓰는 법은 같은 폴더 README.md. node measure.mjs signup | measure <이름>
import { readFileSync, writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://127.0.0.1:8789";
const STATE = new URL("./state.json", import.meta.url);
const RUNS = Number(process.env.RUNS ?? 100);
const WARMUP = 5;

if (process.argv[2] === "signup") {
  const n = Date.now().toString(36);
  const r = await fetch(BASE + "/api/auth/signup", {
    method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ nickname: "측정" + n.slice(-6), loginId: "perf" + n, email: `perf${n}@example.test`, password: "test-pass-1234" }),
  });
  const json = await r.json();
  writeFileSync(STATE, JSON.stringify({ id: json.data.id ?? json.data.user?.id, cookie: r.headers.get("set-cookie").split(";")[0] }));
  console.log("ok", r.status);
  process.exit(0);
}

const { id: H, cookie } = JSON.parse(readFileSync(STATE, "utf8"));
const cases = [
  ["블로그 글 목록(최신순, 비로그인)", `/api/blogs/${H}/posts`, false],
  ["블로그 글 목록(오래된순)", `/api/blogs/${H}/posts?sort=oldest`, false],
  ["블로그 글 목록(카테고리)", `/api/blogs/${H}/posts?category=cat3`, false],
  ["블로그 글 목록(태그)", `/api/blogs/${H}/posts?tag=${encodeURIComponent("태그7")}`, false],
  ["블로그 글 목록(주인, 비공개 포함)", `/api/blogs/${H}/posts`, true],
  ["글 관리 1쪽", `/api/manage/posts`, true],
  ["글 관리 100쪽(OFFSET)", `/api/manage/posts?page=100`, true],
  ["글 관리 제목 검색", `/api/manage/posts?field=title&q=${encodeURIComponent("검색어")}`, true],
  ["글 관리 본문 검색", `/api/manage/posts?field=content&q=${encodeURIComponent("본문검색어")}`, true],
  ["글 관리 태그 검색", `/api/manage/posts?field=tag&q=${encodeURIComponent("태그7")}`, true],
  ["글 관리 비공개만", `/api/manage/posts?state=private`, true],
  ["글 하나 읽기", `/api/posts/hp2501`, false],
  ["임시저장 목록", `/api/posts/drafts`, true],
  ["임시저장 개수", `/api/posts/drafts/count`, true],
  ["블로그 카테고리", `/api/blogs/${H}/categories`, false],
  ["블로그 태그", `/api/blogs/${H}/tags`, false],
  ["알림 목록", `/api/notifications`, true],
];

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
const rows = [];
for (const [name, path, auth] of cases) {
  // The API limits 120 requests a minute per user (per IP when signed out). Signed-out requests get a different
  // cf-connecting-ip each; signed-in ones are spaced out to stay under the limit. Only the request itself is timed.
  const headers = () => (auth ? { cookie } : { "cf-connecting-ip": `10.9.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}` });
  const pause = () => (auth ? new Promise((r) => setTimeout(r, 560)) : null);
  let status = 0;
  for (let i = 0; i < WARMUP; i++) {
    await pause();
    status = await fetch(BASE + path, { headers: headers() }).then(async (r) => (await r.arrayBuffer(), r.status));
  }
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    await pause();
    const h = headers();
    const t = performance.now();
    const r = await fetch(BASE + path, { headers: h });
    await r.arrayBuffer();
    times.push(performance.now() - t);
    status = r.status;
    if (r.status !== 200) throw new Error(`${name}: ${r.status} on run ${i}`);
  }
  if (status !== 200) throw new Error(`${name}: ${status}`);
  times.sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  rows.push(`| ${name} | \`${path.replace(H, ":H")}\` | ${status} | ${avg.toFixed(1)} | ${pct(times, 50).toFixed(1)} | ${pct(times, 95).toFixed(1)} |`);
}
const out = ["| 요청 | 주소 | 응답 | 평균 ms | p50 ms | p95 ms |", "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
writeFileSync(new URL(`./result-${process.argv[3] ?? "http"}.md`, import.meta.url), out);
console.log(out);

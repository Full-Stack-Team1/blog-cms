// 목록 응답을 저장해서 개선 전후 결과(개수·순서)가 같은지 비교한다. node dump.mjs <이름>
import { readFileSync, writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://127.0.0.1:8789";
const { id: H, cookie } = JSON.parse(readFileSync(new URL("./state.json", import.meta.url), "utf8"));
const paths = [
  [`/api/blogs/${H}/posts`, false], [`/api/blogs/${H}/posts?sort=oldest`, false], [`/api/blogs/${H}/posts?category=cat3`, false],
  [`/api/blogs/${H}/posts?tag=${encodeURIComponent("태그7")}`, false], [`/api/blogs/${H}/posts`, true],
  ["/api/manage/posts", true], ["/api/manage/posts?page=100", true], ["/api/manage/posts?sort=oldest&page=3", true],
  [`/api/manage/posts?field=title&q=${encodeURIComponent("검색어")}`, true], [`/api/manage/posts?field=tag&q=${encodeURIComponent("태그7")}`, true],
  ["/api/manage/posts?state=private", true], ["/api/manage/posts?category=none", true], ["/api/posts/drafts", true], ["/api/posts/drafts/count", true],
];
const out = {};
for (const [p, auth] of paths) {
  let r = await (await fetch(BASE + p, { headers: auth ? { cookie } : { "cf-connecting-ip": `10.9.${Math.random() * 250 | 0}.${Math.random() * 250 | 0}` } })).json();
  out[(auth ? "주인 " : "") + p] = r;
  // follow the cursor once for the blog list
  if (r.nextCursor) out[(auth ? "주인 " : "") + p + " 다음"] = await (await fetch(BASE + p + (p.includes("?") ? "&" : "?") + "cursor=" + encodeURIComponent(r.nextCursor), { headers: auth ? { cookie } : {} })).json();
  if (auth) await new Promise((s) => setTimeout(s, 600));
}
writeFileSync(new URL(`./result-dump-${process.argv[2]}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log("dumped", Object.keys(out).length);

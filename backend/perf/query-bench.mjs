// DB 쿼리 시간만 개선 전후 DB에 번갈아 보내 잰다(컴퓨터 부하가 양쪽에 똑같이 걸리게). 두 DB의 결과가 다르면 멈춘다.
// node query-bench.mjs <전.sqlite> <후.sqlite>  (wrangler d1 migrations apply 뒤 D1 파일 사본. -wal 파일도 같이 복사)
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const dbs = { before: new DatabaseSync(process.argv[2], { readOnly: true }), after: new DatabaseSync(process.argv[3], { readOnly: true }) };
const H = JSON.parse(readFileSync(new URL("./state.json", import.meta.url))).id;
const COLS = "p.id, p.title, substr(p.plain_text, 1, 150) AS excerpt, p.category_id, p.cover_photo_id, p.is_notice, p.visibility, p.published_at";
const BASE = "p.author_id = ? AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL";
const CAT = "p.category_id IN (SELECT id FROM categories WHERE user_id = ? AND (id = ? OR parent_id = ?))";
const TAG = "EXISTS (SELECT 1 FROM post_tags t WHERE t.post_id = p.id AND t.tag = ?)";
const LIST = (w, o = "DESC", lim = "LIMIT 21") => `SELECT ${COLS} FROM posts p WHERE ${BASE}${w} ORDER BY p.published_at ${o}, p.id ${o} ${lim}`;
const COUNT = (w) => `SELECT count(*) AS n FROM posts p WHERE ${BASE}${w}`;
const cases = [
  ["블로그 글 목록(최신순, 비로그인)", [[LIST(" AND p.visibility = 'public'"), [H]]]],
  ["블로그 글 목록(오래된순)", [[LIST(" AND p.visibility = 'public'", "ASC"), [H]]]],
  ["블로그 글 목록(카테고리)", [[LIST(` AND p.visibility = 'public' AND ${CAT}`), [H, H, "cat3", "cat3"]]]],
  ["블로그 글 목록(태그)", [[LIST(` AND p.visibility = 'public' AND ${TAG}`), [H, "태그7"]]]],
  ["블로그 글 목록(주인, 비공개 포함)", [[LIST(""), [H]]]],
  ["글 관리 1쪽(개수+목록)", [[COUNT(""), [H]], [LIST("", "DESC", "LIMIT 20 OFFSET 0"), [H]]]],
  ["글 관리 100쪽(개수+목록)", [[COUNT(""), [H]], [LIST("", "DESC", "LIMIT 20 OFFSET 1980"), [H]]]],
  ["글 관리 제목 검색(개수+목록)", [[COUNT(" AND p.title LIKE ? ESCAPE '!'"), [H, "%검색어%"]], [LIST(" AND p.title LIKE ? ESCAPE '!'", "DESC", "LIMIT 20 OFFSET 0"), [H, "%검색어%"]]]],
  ["글 관리 본문 검색(개수+목록)", [[COUNT(" AND p.plain_text LIKE ? ESCAPE '!'"), [H, "%본문검색어%"]], [LIST(" AND p.plain_text LIKE ? ESCAPE '!'", "DESC", "LIMIT 20 OFFSET 0"), [H, "%본문검색어%"]]]],
  ["글 관리 태그 검색(개수+목록)", [[COUNT(` AND ${TAG}`), [H, "태그7"]], [LIST(` AND ${TAG}`, "DESC", "LIMIT 20 OFFSET 0"), [H, "태그7"]]]],
  ["글 관리 비공개만(개수+목록)", [[COUNT(" AND p.visibility = ?"), [H, "private"]], [LIST(" AND p.visibility = ?", "DESC", "LIMIT 20 OFFSET 0"), [H, "private"]]]],
  ["임시저장 목록", [["SELECT id, title, updated_at FROM posts WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC LIMIT 21", [H]]]],
  ["임시저장 개수", [["SELECT count(*) AS n FROM posts WHERE author_id = ? AND status = 'DRAFT' AND deleted_at IS NULL", [H]]]],
];
const ROUNDS = 40, PER = 25;
const ms = (db, steps) => { const t = performance.now(); for (let i = 0; i < PER; i++) for (const [sql, a] of steps) db.prepare(sql).all(...a); return (performance.now() - t) / PER; };
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
console.log("| 요청(DB 쿼리만) | 전 ms | 후 ms | 빨라진 정도 |\n| --- | --- | --- | --- |");
for (const [name, steps] of cases) {
  const same = JSON.stringify(steps.map(([s, a]) => dbs.before.prepare(s).all(...a))) === JSON.stringify(steps.map(([s, a]) => dbs.after.prepare(s).all(...a)));
  if (!same) throw new Error("결과 다름: " + name);
  const r = { before: [], after: [] };
  for (let i = 0; i < ROUNDS; i++) for (const k of i % 2 ? ["after", "before"] : ["before", "after"]) r[k].push(ms(dbs[k], steps));
  const b = med(r.before), a = med(r.after);
  console.log(`| ${name} | ${b.toFixed(3)} | ${a.toFixed(3)} | ${(b / a).toFixed(1)}배 |`);
}

// 블로그 홈 배치·주제 목록 (api/home-layout.ts, #433·#434). GET은 home.ts의 /api/home/layout(누구나),
// adminHomeLayoutRouter → /api/admin/home-layout(관리자만 저장). 저장하면 이 인스턴스의 홈 캐시(배치·핫토픽)를 지운다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { forgetMemo } from "../http/memo";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { PutHomeLayoutBody, planTopics, toHomeLayout, topicInUse, type SectionRow, type TopicRow } from "./home-layout-schema";

/** The layout as saved now (no cache). */
export async function loadHomeLayout() {
  const [sections, topics] = await env.DB.batch([
    env.DB.prepare("SELECT key, visible FROM home_sections ORDER BY position"),
    env.DB.prepare("SELECT t.name, t.grp, EXISTS (SELECT 1 FROM hidden_topics h WHERE h.topic = t.name) AS hidden FROM blog_topics t ORDER BY t.position"),
  ]);
  return toHomeLayout(sections.results as SectionRow[], topics.results as TopicRow[]);
}

/** Is this topic hidden by an operator (search answers nothing for it). */
export async function isHiddenTopic(topic: string): Promise<boolean> {
  return (await env.DB.prepare("SELECT 1 FROM hidden_topics WHERE topic = ?").bind(topic).first()) !== null;
}

export const adminHomeLayoutRouter = Router();

adminHomeLayoutRouter.get("/", async (_req, res) => {
  await requireAdmin(res, env.DB);
  res.set("Cache-Control", "no-store");
  ok(res, await loadHomeLayout());
});

adminHomeLayoutRouter.put("/", idempotent, async (req, res) => {
  const me = await requireAdmin(res, env.DB);
  const { sections, topics } = parseInput(PutHomeLayoutBody, req.body ?? {});
  const { results: current } = await env.DB.prepare("SELECT name FROM blog_topics").all<{ name: string }>();
  const { renames, removed } = planTopics(topics, current.map((r) => r.name));
  if (removed.length > 0) {
    const { results: used } = await env.DB.prepare("SELECT DISTINCT topic FROM posts WHERE topic IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(removed))
      .all<{ topic: string }>();
    if (used.length > 0) throw topicInUse(used.map((u) => u.topic));
  }
  // 이름 바꾸기는 한 문장으로(서로 바꾸는 이름도 맞게): from이 같은 줄의 to로.
  const map = JSON.stringify(renames);
  const renameIn = (table: string, column: string) =>
    env.DB.prepare(
      `UPDATE ${table} SET ${column} = (SELECT json_extract(value, '$.to') FROM json_each(?1) WHERE json_extract(value, '$.from') = ${table}.${column})
        WHERE ${column} IN (SELECT json_extract(value, '$.from') FROM json_each(?1))`,
    ).bind(map);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM home_sections"),
    ...sections.map((s, i) =>
      env.DB.prepare("INSERT INTO home_sections (key, position, visible, updated_by) VALUES (?, ?, ?, ?)").bind(s.key, i + 1, s.visible ? 1 : 0, me),
    ),
    ...(renames.length > 0 ? [renameIn("posts", "topic"), renameIn("user_publish_defaults", "topic")] : []),
    env.DB.prepare("DELETE FROM blog_topics"),
    ...topics.map((t, i) => env.DB.prepare("INSERT INTO blog_topics (name, grp, position) VALUES (?, ?, ?)").bind(t.name, t.group, i + 1)),
    env.DB.prepare("DELETE FROM hidden_topics"),
    ...topics.filter((t) => t.hidden).map((t) => env.DB.prepare("INSERT INTO hidden_topics (topic, hidden_by) VALUES (?, ?)").bind(t.name, me)),
  ]);
  forgetMemo("home:layout");
  forgetMemo("home:hot-topics");
  ok(res, await loadHomeLayout());
});

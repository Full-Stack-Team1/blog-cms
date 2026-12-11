// 블로그 홈 배치·주제 숨기기 (api/home-layout.ts, #433). GET은 home.ts의 /api/home/layout(누구나),
// adminHomeLayoutRouter → /api/admin/home-layout(관리자만 저장). 저장하면 이 인스턴스의 홈 캐시(배치·핫토픽)를 지운다.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireAdmin } from "../http/auth";
import { idempotent } from "../http/idempotency";
import { forgetMemo } from "../http/memo";
import { ok } from "../http/response";
import { parseInput } from "../http/validate";
import { PutHomeLayoutBody, toHomeLayout, type SectionRow } from "./home-layout-schema";

/** The layout as saved now (no cache). */
export async function loadHomeLayout() {
  const [sections, hidden] = await env.DB.batch([
    env.DB.prepare("SELECT key, visible FROM home_sections ORDER BY position"),
    env.DB.prepare("SELECT topic FROM hidden_topics"),
  ]);
  return toHomeLayout(sections.results as SectionRow[], (hidden.results as { topic: string }[]).map((r) => r.topic));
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
  const { sections, hiddenTopics } = parseInput(PutHomeLayoutBody, req.body ?? {});
  await env.DB.batch([
    env.DB.prepare("DELETE FROM home_sections"),
    ...sections.map((s, i) =>
      env.DB.prepare("INSERT INTO home_sections (key, position, visible, updated_by) VALUES (?, ?, ?, ?)").bind(s.key, i + 1, s.visible ? 1 : 0, me),
    ),
    env.DB.prepare("DELETE FROM hidden_topics WHERE topic NOT IN (SELECT value FROM json_each(?))").bind(JSON.stringify(hiddenTopics)),
    ...hiddenTopics.map((t) => env.DB.prepare("INSERT OR IGNORE INTO hidden_topics (topic, hidden_by) VALUES (?, ?)").bind(t, me)),
  ]);
  forgetMemo("home:layout");
  forgetMemo("home:hot-topics");
  ok(res, await loadHomeLayout());
});

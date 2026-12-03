// 동작 확인용: 서버·D1·R2 연결이 살아 있는지 알려 준다.
import { Router } from "express";
import { env } from "cloudflare:workers";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  let db = false;
  let r2 = false;

  try {
    const row = await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    db = row?.ok === 1;
  } catch {
    db = false;
  }

  try {
    await env.MEDIA.head("health-check");
    r2 = true;
  } catch {
    r2 = false;
  }

  res.status(db && r2 ? 200 : 503).json({ ok: db && r2, db, r2 });
});

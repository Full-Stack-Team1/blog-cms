// 탐색·위 막대 검색 (button_action.md 8-9, 공동작업규칙 4절 최성원). Types in /api/search.ts. Mounted at /api/search.
import { Router } from "express";
import { env } from "cloudflare:workers";
import { requireUser } from "../http/auth";
import { ok } from "../http/response";
import { isHiddenTopic } from "./home-layout";
import { parseSearchQuery, searchSql, toSearchPage, type SearchRow } from "./search-schema";

export const searchRouter = Router();

searchRouter.get("/", async (req, res) => {
  requireUser(res);
  const query = parseSearchQuery(req.query as Record<string, unknown>);
  // 운영자가 숨긴 주제(#433)로는 아무것도 찾지 않는다.
  if (query.topic && (await isHiddenTopic(query.topic))) {
    ok(res, [], { nextCursor: null });
    return;
  }
  const { sql, binds } = searchSql(query);
  const { results } = await env.DB.prepare(sql).bind(...binds).all<SearchRow>();
  const { items, nextCursor } = toSearchPage(results);
  ok(res, items, { nextCursor });
});

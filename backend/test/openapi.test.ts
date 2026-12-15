// API 목록(src/openapi/catalog.ts)이 실제 라우터와 같은지, Swagger 문서(front/public/openapi.json)가 최신인지 검사한다.
// API나 본문 형식을 바꿨으면: catalog.ts를 고치고 `pnpm exec vitest run test/openapi.test.ts -u`로 문서를 다시 만든다.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildOpenApi, type JsonSchema } from "../src/openapi/build";
import { API_CATALOG, CRUD, SPEC, keyOf } from "../src/openapi/catalog";
import { SESSION_COOKIE } from "../src/routes/auth-jwt";

const read = (path: string) => readFileSync(`src/${path}`, "utf8");
const importsOf = (code: string) =>
  [...code.matchAll(/import \{([^}]+)\} from "(\.[^"]+)"/g)].flatMap((m) =>
    m[1]!.split(",").map((s) => s.trim().replace(/^type /, "")).filter(Boolean).map((name) => ({ name, file: m[2]!.replace("./", "") })),
  );

/** Every route in app.ts and its routers, and the zod schema its handler parses the body with. */
function routesInCode() {
  const app = read("app.ts");
  const files = new Map(importsOf(app).map((i) => [i.name, i.file.replace("routes/", "")]));
  const routes: { key: string; schema?: { file: string; name: string } }[] = [];
  for (const [, base, router] of app.matchAll(/app\.use\("([^"]+)", (\w+)\)/g)) {
    const file = files.get(router!);
    if (!file?.length || !base) continue;
    let code: string;
    try { code = read(`routes/${file}.ts`); } catch { continue; } // middleware, not a router
    const found = [...code.matchAll(/(\w+)\.(get|post|put|patch|delete)\(\s*"([^"]*)"/g)].filter((m) => m[1]!.endsWith("Router"));
    found.forEach((m, i) => {
      if (m[1] !== router) return;
      const handler = code.slice(m.index, found[i + 1]?.index);
      // 방명록 휴지통·되살리기·삭제는 한 함수(changeMine)가 본문을 검사한다.
      const name = handler.includes("changeMine(") ? "ManageGuestbookIds" : /parseInput\((\w+), req\.body/.exec(handler)?.[1];
      const from = importsOf(code).find((x) => x.name === name)?.file;
      routes.push({ key: `${m[2]!.toUpperCase()} ${base}${m[3] === "/" ? "" : m[3]}`, ...(name && from ? { schema: { file: from, name } } : {}) });
    });
  }
  return routes;
}

/** Read before Express (index.ts): photo and file uploads, the chat WebSocket. */
const OUTSIDE_EXPRESS = ["GET /api/dm/socket", "POST /api/media/files", "POST /api/media/images"];

describe("API 목록과 Swagger 문서", () => {
  const routes = routesInCode();

  it("라우터에 있는 API와 목록이 하나도 빠짐없이 같다", () => {
    const code = [...routes.map((r) => r.key), ...OUTSIDE_EXPRESS].sort();
    expect(API_CATALOG.map(keyOf).sort()).toEqual(code);
    for (const e of API_CATALOG) expect(e.summary && e.group && ["누구나", "회원", "운영자"].includes(e.access), keyOf(e)).toBeTruthy();
  });

  it("필수 명세로 표시한 API는 모두 실제로 있다", () => {
    const keys = new Set(API_CATALOG.map(keyOf));
    expect([...Object.keys(CRUD), ...Object.keys(SPEC)].filter((k) => !keys.has(k))).toEqual([]);
  });

  it("Swagger 문서가 지금 코드와 같다", async () => {
    const bodies: Record<string, JsonSchema> = {};
    for (const { key, schema } of routes) {
      if (!schema) continue;
      const module = (await import(`../src/routes/${schema.file}.ts`)) as Record<string, z.ZodType>;
      const json = z.toJSONSchema(module[schema.name]!, { target: "openapi-3.0", io: "input", unrepresentable: "any" }) as JsonSchema;
      delete json.$schema;
      bodies[key] = json;
    }
    await expect(`${JSON.stringify(buildOpenApi(bodies, SESSION_COOKIE), null, 1)}\n`).toMatchFileSnapshot("../../front/public/openapi.json");
  });
});

// 목록(catalog.ts)을 OpenAPI 3.0 문서로 바꾼다. Swagger에 올리는 파일이고 운영자 [API 관리] 화면도 이 문서를 읽는다.
// 본문 형식(bodies)은 서버가 실제로 검사하는 zod 스키마에서 뽑아 test/openapi.test.ts가 넘겨 준다.
import { API_CATALOG, CRUD, CRUD_GROUP, SPEC, keyOf, type ApiEntry } from "./catalog";

export type JsonSchema = Record<string, unknown>;

const SITE = "https://blog-cms.choisw0404coconut.workers.dev";

const QUERY_TEXT: Record<string, string> = {
  page: "페이지 번호(1부터)", cursor: "다음 쪽 표시. 앞 응답의 nextCursor를 그대로 보낸다", sort: "정렬", q: "검색어",
  state: "공개 범위 등 상태", category: "카테고리 id", tag: "태그", field: "검색할 칸", ids: "id 여러 개(쉼표로 구분)", month: "달(YYYY-MM)",
  for: "edit이면 글쓴이가 고칠 때 쓰는 값(revision 포함)", limit: "한 번에 받을 개수", before: "이 시각 앞의 메시지",
};
const QUERY_ENUM: Record<string, string[]> = {
  "GET /api/manage/posts sort": ["latest", "oldest"],
  "GET /api/blogs/:userId/posts sort": ["latest", "oldest"],
  "GET /api/posts/drafts sort": ["latest", "oldest"],
  "GET /api/manage/posts state": ["all", "public", "neighbor", "mutual", "private", "protected", "scheduled"],
  "GET /api/manage/posts field": ["title", "content", "tag"],
  "GET /api/posts/:id for": ["edit"],
};
/** 저장한 지 오래된 값으로 덮어쓰지 않게 revision을 받는 API. */
const IF_MATCH = new Set([
  "PUT /api/posts/drafts/:id", "POST /api/posts/:id/publish", "PATCH /api/posts/:id", "DELETE /api/posts/:id/schedule",
  "POST /api/posts/:id/revisions/:rev/restore", "PUT /api/categories", "PATCH /api/blog", "PATCH /api/blog/settings",
  "PUT /api/blog/sidebar", "PUT /api/blog/menu", "PUT /api/blog/links", "PUT /api/blog/feed-hidden", "PUT /api/blog/plugins/:id",
]);

const DOC = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "제주 여행" }] },
    { type: "paragraph", content: [{ type: "text", text: "성산일출봉에 다녀왔어요.", marks: [{ type: "bold" }] }] },
  ],
};
const POST_FIELDS = { title: "제주 여행 첫째 날", doc: DOC, visibility: "public", categoryId: null, tags: ["제주", "여행"] };
const BODY_EXAMPLE: Record<string, unknown> = {
  "POST /api/posts/drafts": { title: "제주 여행 첫째 날", doc: DOC },
  "POST /api/posts/:id/publish": POST_FIELDS,
  "PATCH /api/posts/:id": { ...POST_FIELDS, title: "제주 여행 첫째 날 (고침)" },
  "DELETE /api/posts": { ids: ["지울 글 id"] },
};
/** 새 자원을 만들고 201로 답하는 필수 API. 나머지는 성공 번호를 2XX로 적는다. */
const CREATED = new Set(["POST /api/posts/drafts"]);

const ref = (name: string) => ({ $ref: `#/components/responses/${name}` });

function operation(e: ApiEntry, bodies: Record<string, JsonSchema>) {
  const key = keyOf(e);
  const write = e.method !== "GET";
  const upload = key === "POST /api/media/images" || key === "POST /api/media/files";
  const parameters: JsonSchema[] = [...e.path.matchAll(/:(\w+)/g)].map((m) => ({
    name: m[1], in: "path", required: true, schema: { type: "string" },
  }));
  for (const name of e.query) {
    parameters.push({
      name, in: "query", required: false, ...(QUERY_TEXT[name] ? { description: QUERY_TEXT[name] } : {}),
      schema: { type: name === "page" ? "integer" : "string", ...(QUERY_ENUM[`${key} ${name}`] ? { enum: QUERY_ENUM[`${key} ${name}`] } : {}) },
    });
  }
  if (IF_MATCH.has(key)) {
    parameters.push({ name: "If-Match", in: "header", required: true, description: "마지막으로 받은 revision. 그사이 바뀌었으면 409", schema: { type: "string" }, example: "1" });
  }
  const body = upload
    ? { required: true, content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } } } }
    : bodies[key]
      ? { required: true, content: { "application/json": { schema: bodies[key], ...(BODY_EXAMPLE[key] ? { example: BODY_EXAMPLE[key] } : {}) } } }
      : undefined;
  const spec = CRUD[key] ? "(1)-필수1" : SPEC[key];
  return {
    tags: [e.group],
    summary: e.summary,
    operationId: `${e.method.toLowerCase()}${e.path.replace("/api", "").replace(/[/:-]+(\w)/g, (_, c: string) => c.toUpperCase())}`,
    description: [`사용할 수 있는 사람: ${e.access}`, spec ? `과제 명세: ${spec}` : "", CRUD[key] ? `CRUD: ${CRUD[key]}` : ""].filter(Boolean).join("\n\n"),
    "x-access": e.access,
    ...(spec ? { "x-spec": spec } : {}),
    ...(CRUD[key] ? { "x-crud": CRUD[key] } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(body ? { requestBody: body } : {}),
    responses: {
      [CREATED.has(key) ? "201" : "2XX"]: ref("Ok"),
      ...(write || e.query.length ? { "400": ref("BadRequest") } : {}),
      ...(e.access === "누구나" ? {} : { "401": ref("Unauthorized") }),
      ...(e.access === "운영자" ? { "403": ref("Forbidden") } : {}),
      ...(e.path.includes(":") ? { "404": ref("NotFound") } : {}),
      ...(IF_MATCH.has(key) ? { "409": ref("Conflict") } : {}),
    },
    security: e.access === "누구나" ? [] : [{ loginCookie: [] }],
  };
}

export function buildOpenApi(bodies: Record<string, JsonSchema>, cookieName: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of API_CATALOG) {
    const path = e.path.replace(/:(\w+)/g, "{$1}");
    paths[path] = { ...paths[path], [e.method.toLowerCase()]: operation(e, bodies) };
  }
  const error = (description: string) => ({ description, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } });
  return {
    openapi: "3.0.3",
    info: {
      title: "registro API",
      version: "1.0.0",
      description: `블로그 서비스 레지스트로의 REST API ${API_CATALOG.length}개. 맨 위 "${CRUD_GROUP}"가 과제 명세 (1)-필수1이다.\n\n저장하는 요청은 대부분 Idempotency-Key 헤더를 함께 보낸다(같은 요청이 두 번 저장되지 않게).`,
    },
    servers: [{ url: SITE, description: "운영" }],
    tags: [...new Set(API_CATALOG.map((e) => e.group))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: { loginCookie: { type: "apiKey", in: "cookie", name: cookieName, description: "로그인하면 받는 HttpOnly JWT 쿠키" } },
      schemas: {
        Ok: {
          type: "object", required: ["data"],
          properties: {
            data: { description: "결과. API마다 다르다" },
            revision: { type: "integer", description: "다음 저장 때 If-Match로 보낼 번호(있는 API만)" },
            nextCursor: { type: "string", nullable: true, description: "다음 쪽 표시(목록만)" },
          },
        },
        Error: { type: "object", required: ["error", "code"], properties: { error: { type: "string", description: "화면에 보여 줄 말" }, code: { type: "string", example: "VALIDATION_FAILED" } } },
      },
      responses: {
        Ok: { description: "성공", content: { "application/json": { schema: { $ref: "#/components/schemas/Ok" } } } },
        BadRequest: error("보낸 값이 올바르지 않음"),
        Unauthorized: error("로그인이 필요함"),
        Forbidden: error("운영자만 할 수 있음"),
        NotFound: error("찾을 수 없음"),
        Conflict: error("그사이 다른 곳에서 먼저 저장됨"),
      },
    },
  };
}

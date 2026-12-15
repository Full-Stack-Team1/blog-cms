// 운영자 [API 관리]가 읽는 우리 API 문서(/openapi.json). 서버 코드에서 만들어 검사하는 파일이다(backend/test/openapi.test.ts).
export const API_DOC_URL = "/openapi.json";
/** Swagger 공식 사이트의 Swagger UI가 우리 문서를 읽어 보여 준다(로그인 없음). public/_headers가 이 사이트에서 읽는 것을 허용한다. */
export const swaggerUrl = (origin: string) => `https://petstore.swagger.io/?url=${encodeURIComponent(origin + API_DOC_URL)}`;

export interface ApiRow {
  method: string;
  path: string;
  summary: string;
  group: string;
  /** 누구나 · 회원 · 운영자 */
  access: string;
  /** 과제 명세 번호. 필수 명세와 이어진 API만 */
  spec: string | null;
  /** Create · Read · Update · Delete. 게시글 CRUD만 */
  crud: string | null;
}

interface Operation { tags: string[]; summary: string; "x-access": string; "x-spec"?: string; "x-crud"?: string }
export interface ApiDoc { tags: { name: string }[]; paths: Record<string, Record<string, Operation>> }

/** One row per API, in the document's order of groups. */
export function toApiRows(doc: ApiDoc): ApiRow[] {
  const order = new Map(doc.tags.map((t, i) => [t.name, i]));
  return Object.entries(doc.paths)
    .flatMap(([path, ops]) =>
      Object.entries(ops).map(([method, op]) => ({
        method: method.toUpperCase(), path, summary: op.summary, group: op.tags[0], access: op["x-access"], spec: op["x-spec"] ?? null, crud: op["x-crud"] ?? null,
      })),
    )
    .sort((a, b) => (order.get(a.group) ?? 0) - (order.get(b.group) ?? 0));
}

/** Every word must be somewhere in the row: "글 삭제", "delete posts", "운영자 신고". */
export function findApis(rows: ApiRow[], text: string, method: string | null): ApiRow[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (method !== null && r.method !== method) return false;
    const all = [r.method, r.path, r.summary, r.group, r.access, r.spec, r.crud].join(" ").toLowerCase();
    return words.every((w) => all.includes(w));
  });
}

export function groupApis(rows: ApiRow[]): { group: string; rows: ApiRow[] }[] {
  const groups = new Map<string, ApiRow[]>();
  for (const r of rows) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  return [...groups].map(([group, list]) => ({ group, rows: list }));
}

export async function loadApiRows(): Promise<ApiRow[]> {
  const res = await fetch(API_DOC_URL);
  if (!res.ok) throw new Error(String(res.status));
  return toApiRows((await res.json()) as ApiDoc);
}

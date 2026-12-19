// 운영자 [API 관리] (/moderator/api): 우리 API 전체를 기능별로 묶어 보여 주고 찾는다.
// 맨 위에는 과제 필수인 게시글 CRUD REST API를 따로 둔다. 목록은 /openapi.json(서버 코드에서 만든 Swagger 문서)에서 읽는다.
import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/screens/operator/components/empty-state";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import { API_DOC_URL, findApis, groupApis, loadApiRows, swaggerUrl, type ApiRow } from "@/utils/api-docs";
import { cn } from "@/ui/lib/cn";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
/** Swagger와 같은 색 구분: 읽기 파랑 · 만들기 초록 · 바꾸기 주황·청록 · 지우기 빨강. */
const METHOD_COLOR: Record<string, string> = {
  GET: "bg-blue-700", POST: "bg-green-700", PUT: "bg-amber-700", PATCH: "bg-teal-700", DELETE: "bg-red-700",
};

function ApiLine({ row }: { row: ApiRow }) {
  return (
    <li className="flex flex-col gap-1.5 border-border border-t px-4 py-3 first:border-t-0 md:flex-row md:items-center md:gap-3">
      <span className="flex min-w-0 items-center gap-3 md:w-[46%] md:shrink-0">
        <b className={cn("w-16 shrink-0 rounded-md py-1 text-center text-white text-xs", METHOD_COLOR[row.method])}>{row.method}</b>
        <code className="min-w-0 break-all font-mono text-sm">{row.path}</code>
      </span>
      <span className="min-w-0 flex-1 text-sm">
        {row.crud && <b className="mr-2 text-primary">{row.crud}</b>}
        {row.summary}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {row.spec && <Badge>필수 {row.spec.replace("-필수", "-")}</Badge>}
        <Badge variant="secondary">{row.access}</Badge>
      </span>
    </li>
  );
}

export function ApiListPage() {
  const [rows, setRows] = useState<ApiRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const [text, setText] = useState("");
  const [method, setMethod] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadApiRows().then((r) => { if (live) setRows(r); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [again]);

  const found = useMemo(() => findApis(rows ?? [], text, method), [rows, text, method]);
  const groups = useMemo(() => groupApis(found), [found]);

  if (failed) return <LoadFailed error={null} onRetry={() => { setFailed(false); setAgain((n) => n + 1); }} title="API 목록을 불러오지 못했어요" />;
  if (!rows) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="flex w-full flex-col gap-5 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-extrabold text-2xl">API 관리</h1>
          <p className="text-muted-foreground text-sm">우리가 만든 API {rows.length}개를 기능별로 묶었어요.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} render={<a href={swaggerUrl(window.location.origin)} rel="noreferrer" target="_blank" />}>
            <ExternalLink /> Swagger에서 열기
          </Button>
          <Button nativeButton={false} render={<a download="registro-openapi.json" href={API_DOC_URL} />} variant="outline">
            <Download /> 문서 받기
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="API 검색" className="h-11 bg-card pl-9" onChange={(e) => setText(e.target.value)} placeholder="주소나 기능으로 찾기 (예: 댓글, posts, 로그인)" type="search" value={text} />
        </div>
        <div aria-label="메서드" className="flex flex-wrap gap-2" role="group">
          {[null, ...METHODS].map((m) => (
            <Button aria-pressed={method === m} key={m ?? "all"} onClick={() => setMethod(m)} size="sm" variant={method === m ? "default" : "outline"}>
              {m ?? "전체"} {m ? rows.filter((r) => r.method === m).length : rows.length}
            </Button>
          ))}
        </div>
        <p aria-live="polite" className="text-muted-foreground text-sm">{found.length}개</p>
      </div>

      {groups.length === 0 && <EmptyState description="다른 말로 찾거나 [전체]를 눌러 주세요." title="찾는 API가 없어요." />}
      {groups.map(({ group, rows: list }) => {
        const required = list[0].crud !== null;
        return (
          <section aria-label={group} className={cn("overflow-hidden rounded-xl border bg-card", required && "border-2 border-primary")} key={group}>
            <div className="flex items-baseline gap-2 bg-muted/50 px-4 py-3">
              <h2 className="font-bold text-base">{group}</h2>
              <span className="text-muted-foreground text-sm">{list.length}개</span>
            </div>
            <ul className="m-0 list-none p-0">
              {list.map((r) => <ApiLine key={`${r.method} ${r.path}`} row={r} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

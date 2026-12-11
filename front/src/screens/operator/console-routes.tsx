// 같은 page.tsx 파일을 react-router 주소로 연결
import { type ComponentType, lazy, Suspense, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { blogHref } from "@/utils/blog-routes";
import { PageBoundary } from "./components/page-boundary";
import { operatorLinks } from "./navigation";

// Every page file of the copied console (원본 app/moderator/**/page.tsx) becomes a route under
// /moderator, loaded only when opened. Next's [id] folders become :id (#128).
type Query = Record<string, string | undefined>;
type PageProps = { params: Promise<Query>; searchParams: Promise<Query> };
type PageModule = { default: ComponentType<PageProps> };

const pages = import.meta.glob<PageModule>("./console/web/app/{moderator,manual/moderator}/**/page.tsx");
const prefix = "./console/web/app/";

const toPath = (file: string) => {
  const route = file.slice(prefix.length, -"/page.tsx".length).replace(/\[(\w+)\]/g, ":$1");
  return route === "manual/moderator" ? "manual" : route.replace(/^moderator\/?/, "");
};

const labelOf = (path: string) =>
  operatorLinks().find((item) => item.href === (path ? `${blogHref.operator}/${path}` : blogHref.operator))?.label ??
  "운영자 화면";

// Next 15 hands params and searchParams to a page as promises; keep one per value so `use()` settles once.
const settled = new Map<string, Promise<Query>>();
const once = (value: Query) => {
  const key = JSON.stringify(value);
  if (!settled.has(key)) settled.set(key, Promise.resolve(value));
  return settled.get(key) ?? Promise.resolve(value);
};

function PageHost({ load, source, title }: { load: () => Promise<PageModule>; source: string; title: string }) {
  const params = useParams();
  const [search] = useSearchParams();
  const Page = useMemo(() => lazy(load), [load]);
  const key = JSON.stringify(params);
  return (
    <PageBoundary key={key} source={source} title={title}>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <Page params={once(params)} searchParams={once(Object.fromEntries(search))} />
      </Suspense>
    </PageBoundary>
  );
}

export const consoleRoutes = Object.entries(pages).map(([file, load]) => {
  const path = toPath(file);
  return { element: <PageHost load={load} source={file.slice(prefix.length)} title={labelOf(path)} />, path };
});

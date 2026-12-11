// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/lib/op/crawled-job-management.ts (설명 주석 없음)
import type { Route } from "@/screens/operator/shims/next";

export const CRAWLED_JOB_PAGE_SIZE = 10;

export const CRAWLED_JOB_STATUS_FILTERS = [
  "all",
  "active",
  "needs_review",
  "expired",
  "removed",
] as const;

export type CrawledJobStatusFilter =
  (typeof CRAWLED_JOB_STATUS_FILTERS)[number];

export interface CrawledJobListState {
  page: number;
  status: CrawledJobStatusFilter;
}

const POSITIVE_INTEGER_RE = /^\d+$/;

const isStatusFilter = (
  value: string | null
): value is CrawledJobStatusFilter =>
  CRAWLED_JOB_STATUS_FILTERS.some((status) => status === value);

const parsePage = (value: string | null): number => {
  if (!(value && POSITIVE_INTEGER_RE.test(value))) {
    return 1;
  }
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};

export const parseCrawledJobListState = (
  params: Pick<URLSearchParams, "get">,
  prefix = "job"
): CrawledJobListState => {
  const status = params.get(`${prefix}Status`);
  return {
    page: parsePage(params.get(`${prefix}Page`)),
    status: isStatusFilter(status) ? status : "all",
  };
};

export const crawledJobListHref = ({
  page,
  status,
}: CrawledJobListState): Route => {
  const params = new URLSearchParams();
  params.set("jobPage", String(page));
  params.set("jobStatus", status);
  return `/moderator/import?${params.toString()}` as Route;
};

export const crawledJobImageEditHref = (
  id: string,
  state: CrawledJobListState
): Route => {
  const params = new URLSearchParams();
  params.set("returnPage", String(state.page));
  params.set("returnStatus", state.status);
  return `/moderator/import/jobs/${id}/edit?${params.toString()}` as Route;
};

export const withCrawledJobListState = (
  current: URLSearchParams,
  state: CrawledJobListState
): string => {
  const params = new URLSearchParams(current);
  params.set("jobPage", String(state.page));
  params.set("jobStatus", state.status);
  return `?${params.toString()}`;
};

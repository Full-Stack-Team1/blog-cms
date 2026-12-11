// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/import/jobs/[id]/edit/page.tsx (설명 주석 없음)
import { use } from "react";
import { CrawledImageEditor } from "@/screens/operator/console/web/components/op/crawled-image-editor/crawled-image-editor";
import {
  crawledJobListHref,
  parseCrawledJobListState,
} from "@/screens/operator/console/web/lib/op/crawled-job-management";

export default function CrawledJobImageEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = use(params);
  const query = use(searchParams);
  const normalized = new URLSearchParams();
  const returnPage = query.returnPage;
  const returnStatus = query.returnStatus;
  if (typeof returnPage === "string") {
    normalized.set("returnPage", returnPage);
  }
  if (typeof returnStatus === "string") {
    normalized.set("returnStatus", returnStatus);
  }
  const returnHref = crawledJobListHref(
    parseCrawledJobListState(normalized, "return")
  );
  return <CrawledImageEditor postId={id} returnHref={returnHref} />;
}

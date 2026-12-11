// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/manual/manual-screen.tsx (설명 주석 없음)
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { notFound } from "@/screens/operator/shims/next-navigation";
import { ManualBody } from "@/screens/operator/console/web/components/op/manual/manual-body";
import { ManualScrollTop } from "@/screens/operator/console/web/components/op/manual/manual-scroll-top";
import { ManualTabs } from "@/screens/operator/console/web/components/op/manual/manual-tabs";
import { ManualToc } from "@/screens/operator/console/web/components/op/manual/manual-toc";
import { type ManualKey, manualKeysForRole } from "@/screens/operator/console/web/lib/op/manual";
import { loadManual } from "@/screens/operator/shims/manual-content";
import { enforceManualAccess } from "@/screens/operator/shims/require-role";

// 매뉴얼 한 편의 전체 화면. 가드 → 파일 로드 → 헤더·탭·목차·본문 순으로 조립한다.
// 세 라우트 페이지가 key만 바꿔 재사용한다.
export function ManualScreen({ manualKey }: { manualKey: ManualKey }) {
  const { role } = enforceManualAccess(manualKey);
  const doc = loadManual(manualKey);
  if (!doc) {
    notFound();
  }
  const keys = manualKeysForRole(role);

  return (
    <div className="flex flex-col gap-8 py-8">
      <header className="flex flex-col gap-3">
        <h1 className="m-0 font-extrabold text-2xl tracking-tight md:text-3xl">
          {doc.title}
        </h1>
        <ManualTabs active={manualKey} keys={keys} />
      </header>

      {/* 모바일·태블릿: 본문 위 접이식 목차 */}
      <Accordion className="rounded-xl border px-4 lg:hidden">
        <AccordionItem value="toc">
          <AccordionTrigger>목차</AccordionTrigger>
          <AccordionContent>
            <ManualToc headings={doc.headings} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-x-10">
        {/* 데스크톱: sticky 목차. 좌측 예약 열이라 본문 폭을 잠식하지 않는다. */}
        <aside className="sticky top-20 hidden max-h-(--op-h-dialog) overflow-y-auto pb-8 lg:block">
          <ManualToc headings={doc.headings} />
        </aside>
        <div className="min-w-0 max-w-3xl">
          <ManualBody markdown={doc.markdown} />
        </div>
      </div>

      {/* 모바일·태블릿(<lg) 전용 "맨 위로" — 문의하기 FAB 위에 얹힌다. */}
      <ManualScrollTop />
    </div>
  );
}

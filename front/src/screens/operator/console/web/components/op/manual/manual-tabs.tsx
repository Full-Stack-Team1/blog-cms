// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/manual/manual-tabs.tsx (설명 주석 없음)
import { buttonVariants } from "@/components/ui/button";
import Link from "@/screens/operator/shims/next-link";
import { MANUAL_LABELS, type ManualKey, manualPath } from "@/screens/operator/console/web/lib/op/manual";

// 열람 가능 매뉴얼이 2개 이상인 역할(구인자·운영자)에게만 보이는 전환 링크.
// 내비 링크라 primary는 쓰지 않는다 — 활성은 secondary, 비활성은 ghost.
export function ManualTabs({
  active,
  keys,
}: {
  active: ManualKey;
  keys: ManualKey[];
}) {
  if (keys.length < 2) {
    return null;
  }
  return (
    <nav aria-label="매뉴얼 전환" className="flex flex-wrap gap-2">
      {keys.map((key) => (
        <Link
          aria-current={key === active ? "page" : undefined}
          className={buttonVariants({
            size: "sm",
            variant: key === active ? "secondary" : "ghost",
          })}
          href={manualPath(key)}
          key={key}
        >
          {MANUAL_LABELS[key]}
        </Link>
      ))}
    </nav>
  );
}

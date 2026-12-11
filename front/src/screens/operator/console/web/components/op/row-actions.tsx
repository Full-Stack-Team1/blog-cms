// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/row-actions.tsx (설명 주석 없음)
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontalIcon } from "lucide-react";
import type { Route } from "@/screens/operator/shims/next";
import Link from "@/screens/operator/shims/next-link";

export interface RowAction {
  disabled?: boolean;
  // href가 있으면 링크 이동, 없으면 onSelect 실행.
  href?: Route;
  // 각 항목의 안정 키.
  key: string;
  label: string;
  onSelect?: () => void;
  variant?: "default" | "destructive";
}

// 데이터 테이블 "관리" 컬럼용 공용 행 액션 드롭다운(kebab 트리거).
export function RowActions({
  actions,
  ariaLabel = "관리 메뉴",
}: {
  actions: RowAction[];
  ariaLabel?: string;
}) {
  if (actions.length === 0) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={ariaLabel}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <MoreHorizontalIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {actions.map((action) =>
          action.href ? (
            <DropdownMenuItem
              disabled={action.disabled}
              key={action.key}
              render={<Link href={action.href} />}
              variant={action.variant}
            >
              {action.label}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              disabled={action.disabled}
              key={action.key}
              onClick={action.onSelect}
              variant={action.variant}
            >
              {action.label}
            </DropdownMenuItem>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

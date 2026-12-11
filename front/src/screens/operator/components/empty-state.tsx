// 목록이 비었을 때 안내(제목·설명·버튼). 가져온 코드의 op/empty-state를 옮겨 와 타입을 고쳤다(#436, 가져온 코드 정리).
import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/ui/lib/cn";

export function EmptyState({ action, className, description, title }: { action?: ReactNode; className?: string; description: string; title: string }) {
  return (
    <Empty className={cn("min-h-48", className)}>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}

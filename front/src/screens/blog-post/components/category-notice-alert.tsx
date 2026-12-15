// 운영자가 지운 카테고리 안내 (팀장 2026-12-16): the author sees it once, on opening a post that lost its category.
// [확인] forgets it (DELETE /api/posts/:id/category-notice).
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { confirmCategoryNotice, type CategoryNotice } from "@/utils/server-data";
import { topicParticle } from "@/utils/particle";

export function CategoryNoticeAlert({ id, notice }: { id: string; notice: CategoryNotice }) {
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) confirmCategoryNotice(id); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>카테고리가 삭제되었습니다</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block break-words">운영자가 “{notice.name}”{topicParticle(notice.name)} “{notice.reason}”의 이유로 삭제했습니다.</span>
            <span className="block">작성하신 글은 카테고리가 지워져 카테고리 없음으로 분류됩니다.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => confirmCategoryNotice(id)}>확인</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

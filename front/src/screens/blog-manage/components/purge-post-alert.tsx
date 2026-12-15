// 글 완전 삭제 확인 창 (shadcn AlertDialog, 팀장 2026-12-15): 글 휴지통의 휴지통 아이콘. 되돌릴 수 없어 [취소]·[완전 삭제]로만 닫힌다.
// Server: DELETE /api/manage/trash { ids }.
import { useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { purgePosts, type PostTrashRow } from "@/utils/server-data";

export function PurgePostAlert({ row, onClose, onPurged }: { row: PostTrashRow; onClose: () => void; onPurged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const purge = async () => {
    setBusy(true);
    setError(null);
    const err = await purgePosts([row.id]);
    setBusy(false);
    if (err) setError(err); else onPurged();
  };
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>글을 완전히 삭제할까요?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block break-words">‘{row.title || "제목 없음"}’ 글과 댓글, 공감이 모두 지워져요.</span>
            <span className="block">완전히 삭제하면 다시 되살릴 수 없어요.</span>
          </AlertDialogDescription>
          {error && <p className="m-0 text-destructive text-sm" role="alert">{error}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void purge()}>{busy ? "삭제하는 중…" : "완전 삭제"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

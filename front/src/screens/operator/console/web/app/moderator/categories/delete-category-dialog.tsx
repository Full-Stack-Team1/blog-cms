// 카테고리 지우기 창 (button_action.md 10-15): 삭제 사유를 골라야(기타는 적어야) 지울 수 있다. 사유는 기록되고 글 작성자에게 보인다.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { type AdminCategory, deleteCategory, OTHER_REASON, REMOVAL_REASON_MAX, REMOVAL_REASONS } from "@/utils/admin-categories";

export function DeleteCategoryDialog({ category, onClose, onDone }: { category: AdminCategory; onClose: () => void; onDone: (postCount: number) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reason = picked === OTHER_REASON ? detail.trim() : picked ?? "";

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await deleteCategory(category.name, reason);
    setBusy(false);
    if (r.ok) onDone(r.data.postCount); else setError(r.error);
  };

  return (
    <Dialog onOpenChange={(open) => !open && !busy && onClose()} open>
      <DialogContent>
        <div className="flex flex-col gap-1">
          <DialogTitle>카테고리 지우기</DialogTitle>
          <DialogDescription className="break-words">
            {`‘${category.name}’ 카테고리를 블로그 ${category.blogCount}곳에서 모두 지워요. 글 ${category.postCount}개는 그대로 남고 ‘카테고리 없음’이 돼요. 되돌릴 수 없어요.`}
          </DialogDescription>
        </div>
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0 text-left text-sm">
          <legend className="mb-2 p-0 font-medium">삭제 사유 (필수)</legend>
          {[...REMOVAL_REASONS, OTHER_REASON].map((r) => (
            <label className="flex flex-row items-center justify-start gap-2" key={r}>
              <input checked={picked === r} name="category-removal-reason" onChange={() => setPicked(r)} type="radio" />
              {r === OTHER_REASON ? "기타 (직접 입력)" : r}
            </label>
          ))}
          {picked === OTHER_REASON && (
            <Textarea aria-label="삭제 사유 직접 입력" autoFocus maxLength={REMOVAL_REASON_MAX} onChange={(e) => setDetail(e.target.value)} placeholder="글 작성자에게 그대로 보여요." rows={3} value={detail} />
          )}
        </fieldset>
        {error ? <p className="m-0 text-destructive text-sm" role="alert">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={onClose} variant="outline">닫기</Button>
          <Button disabled={!reason || busy} onClick={() => void submit()} variant="destructive">{busy ? "지우는 중…" : "저장하고 지우기"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

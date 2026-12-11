// 예약 발행 취소 창 (/moderator/scheduled 목록과 상세가 같이 쓴다). 사유는 반드시 적어야 하고(5자 이상), 자주 쓰는 사유를
// 눌러 넣은 뒤 더 적을 수 있다. 사유는 기록으로 남고 작성자에게 운영자 쪽지로 그대로 간다.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, CANCEL_REASON_PRESETS, cancelSchedules } from "@/utils/admin-scheduled";

export function CancelScheduleDialog({ ids, titles, onClose, onDone }: {
  ids: string[];
  /** 고른 글 제목(창에 보여 준다). */
  titles: string[];
  onClose: () => void;
  /** 실제로 취소된 글 id. */
  onDone: (canceled: string[]) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = [...reason.trim()].length;
  const ready = length >= CANCEL_REASON_MIN && !busy;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await cancelSchedules(ids, reason);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(r.data);
  };

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent>
        <div className="flex flex-col gap-1">
          <DialogTitle>예약 발행 취소</DialogTitle>
          <DialogDescription>
            {`고른 글 ${ids.length}개의 예약 발행을 취소해요. 글은 작성자의 임시저장에 그대로 남고, 작성자에게 아래 사유로 운영자 쪽지가 가요.`}
          </DialogDescription>
        </div>
        <ul className="m-0 max-h-32 shrink-0 list-disc overflow-y-auto rounded-md border py-1.5 pr-3 pl-8 text-left text-sm">
          {titles.map((t, i) => (
            <li className="truncate leading-relaxed" key={ids[i]}>{t || "제목 없음"}</li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5 text-left">
          <Label className="flex-row" htmlFor="schedule-cancel-reason">취소 사유 (필수)</Label>
          <div className="flex flex-wrap gap-1.5">
            {CANCEL_REASON_PRESETS.map((p) => (
              <Button key={p} onClick={() => setReason((r) => (r.trim() ? `${r.trim()} / ${p}` : p))} size="sm" type="button" variant="outline">
                {p}
              </Button>
            ))}
          </div>
          <Textarea
            id="schedule-cancel-reason"
            maxLength={CANCEL_REASON_MAX}
            onChange={(e) => setReason(e.target.value)}
            placeholder="운영정책에 맞지 않는 부분, 위반한 내용 등 취소하는 이유를 작성자가 알 수 있게 적어 주세요."
            rows={4}
            value={reason}
          />
          <p className="m-0 text-muted-foreground text-xs">
            {length < CANCEL_REASON_MIN ? `사유를 ${CANCEL_REASON_MIN}자 이상 써 주세요. (${length}/${CANCEL_REASON_MAX})` : `${length}/${CANCEL_REASON_MAX}`}
          </p>
        </div>
        {error ? <p className="m-0 text-destructive text-xs">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="outline">닫기</Button>
          <Button disabled={!ready} onClick={() => void submit()} variant="destructive">
            {busy ? "취소하는 중…" : `${ids.length}개 예약 취소`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

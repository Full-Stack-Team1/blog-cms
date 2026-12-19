// 차단·활동정지 안내 창의 모양 (#477). Its own file so the dialog code is downloaded only when there is something to tell (#611).
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { type Sanction, sanctionLines } from "@/utils/sanction";

export function SanctionAlert({ sanction, onClose }: { sanction: Sanction; onClose: () => void }) {
  const lines = sanctionLines(sanction);
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{lines.title}</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{lines.reason}</span>
            <span className="block">{lines.period}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onClose} variant={sanction.kind === "ban" ? "destructive" : "default"}>
            확인
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

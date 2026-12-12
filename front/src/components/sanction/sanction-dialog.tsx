// 차단·활동정지 안내 창 (#477, 팀장 2026-12-12). 앱에 하나만 두고 utils/sanction.ts의 알림을 받아 연다.
// 차단: "차단된 유저입니다 / 차단사유 / 차단기간" → [확인]을 누르면 메인(블로그 홈)으로 간다(서버가 쿠키를 이미 지웠다).
// 활동정지: "활동정지 유저입니다 / 정지사유 / 정지기간" → [확인]으로 닫고, 쓰던 화면은 그대로 둔다.
import { useEffect, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { blogHref } from "@/utils/blog-routes";
import { type Sanction, onSanction, sanctionLines } from "@/utils/sanction";

export function SanctionDialog() {
  const [shown, setShown] = useState<Sanction | null>(null);
  useEffect(() => onSanction((s) => setShown((now) => now ?? s)), []);
  if (!shown) return null;
  const lines = sanctionLines(shown);
  const close = () => {
    const ban = shown.kind === "ban";
    setShown(null);
    // 전체를 다시 읽어 로그인 상태를 비운다(로그아웃된 채 블로그 홈).
    if (ban) window.location.assign(blogHref.feed);
  };
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) close(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{lines.title}</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{lines.reason}</span>
            <span className="block">{lines.period}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={close} variant={shown.kind === "ban" ? "destructive" : "default"}>
            확인
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

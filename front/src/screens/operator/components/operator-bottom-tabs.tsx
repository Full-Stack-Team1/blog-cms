// 운영 홈·글 관리·회원·신고·더보기.
// 자주 쓰는 네 화면은 탭으로 바로 가고, 나머지 운영자 메뉴(navigation.ts OPERATOR_NAV 전체)는 [더보기] 시트로 연다.
// 위 머리글 ☰ 시트와 같은 목록(OperatorMenuList)을 쓴다.
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FileText, Flag, Home, MoreHorizontal, Users, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/ui/lib/cn";
import { activeHref } from "../navigation";
import { OperatorMenuList } from "./operator-header";

const TABS = [
  { href: "/moderator", label: "운영 홈", Icon: Home },
  { href: "/moderator/posts", label: "글 관리", Icon: FileText },
  { href: "/moderator/users", label: "사용자", Icon: Users },
  { href: "/moderator/reports", label: "신고", Icon: Flag },
] as const;

const tabClass = (on: boolean) =>
  cn("flex flex-1 flex-col items-center gap-1 px-0 py-1 text-xs no-underline", on ? "font-extrabold text-primary" : "font-medium text-muted-foreground");

export function OperatorBottomTabs() {
  const { pathname } = useLocation();
  const active = activeHref(pathname);
  const [open, setOpen] = useState(false);
  const inTabs = TABS.some((t) => t.href === active);
  return (
    <nav aria-label="운영자 바로가기" className="flex px-2 pt-2.5 pb-2">
      {TABS.map(({ href, label, Icon }) => (
        <Link aria-current={href === active ? "page" : undefined} className={tabClass(href === active)} key={href} to={href}>
          <Icon aria-hidden className="size-6" />
          {label}
        </Link>
      ))}
      <button aria-expanded={open} className={cn(tabClass(open || !inTabs), "border-none bg-transparent")} onClick={() => setOpen(true)} type="button">
        {open ? <X aria-hidden className="size-6" /> : <MoreHorizontal aria-hidden className="size-6" />}
        더보기
      </button>
      <Sheet onOpenChange={setOpen} open={open}>
        <SheetContent>
          <SheetTitle className="mb-4 font-bold text-lg">운영자 메뉴</SheetTitle>
          <OperatorMenuList onPick={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </nav>
  );
}

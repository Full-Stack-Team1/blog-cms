// 같은 모양에 테마 전환·블로그로 돌아가기를 더함
// Operator console header, drawn like the original (원본 components/op/responsive-shell.tsx, moderator variant):
// logo, the whole menu with drop-downs, then the bell and the [운영자 모드] badge. Added here: the theme switch and a way
// back to the blog. Below md the menu folds into a sheet, the badge shows only its shield and [블로그로] moves into the sheet,
// so the phone header (393px) fits on one line.
import { Link, useLocation } from "react-router-dom";
import { Bell, Menu, Moon, ShieldIcon, Sun } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useTheme } from "@/contexts/theme";
import { cn } from "@/ui/lib/cn";
import { blogHref } from "@/utils/blog-routes";
import { activeHref, isNavGroup, navFor } from "../navigation";
import { staffLevel } from "@/utils/operator";
import { BrandMark } from "@/components/brand/brand-mark";
import { LOGO_WORD } from "@/utils/brand";

const itemClass = (active: boolean) => cn("h-auto px-3 py-2 font-bold text-muted-foreground text-sm no-underline", active && "bg-muted text-foreground");

function Logo() {
  return (
    <Link aria-label="블로그 운영자 첫 화면" className="flex shrink-0 items-center gap-2 font-extrabold text-foreground text-lg no-underline" to={blogHref.operator}>
      <BrandMark className="size-7 shrink-0" />
      {LOGO_WORD}
    </Link>
  );
}

function BlogLink({ onClick }: { onClick?: () => void }) {
  return (
    <Link className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3 font-bold text-foreground text-sm no-underline")} onClick={onClick} to={blogHref.feed}>
      블로그로
    </Link>
  );
}

function RightActions({ compact = false }: { compact?: boolean }) {
  const [dark, setDark] = useTheme();
  return (
    <>
      <Button aria-label={dark ? "밝은 테마로" : "어두운 테마로"} className="bg-card" onClick={() => setDark(!dark)} size="icon-lg" variant="outline">
        {dark ? <Sun /> : <Moon />}
      </Button>
      <Button aria-label="알림" className="bg-card" size="icon-lg" variant="outline">
        <Bell />
      </Button>
      {compact ? (
        <Badge aria-label="운영자 모드" className="size-9 justify-center p-0" title="운영자 모드" variant="secondary">
          <ShieldIcon className="size-4" />
        </Badge>
      ) : (
        <Badge className="h-9 gap-1.5 px-3 font-bold" variant="secondary">
          <ShieldIcon className="size-3.5" />
          운영자 모드
        </Badge>
      )}
      {compact ? null : <BlogLink />}
    </>
  );
}

/** The whole operator menu as links (the ☰ sheet here and [더보기] in the phone bottom tabs). */
export function OperatorMenuList({ onPick }: { onPick: () => void }) {
  const active = activeHref(useLocation().pathname);
  return (
    <nav aria-label="운영자 메뉴" className="grid gap-4">
      {navFor(staffLevel()).map((entry) => (
        <div className="grid gap-1" key={isNavGroup(entry) ? entry.label : entry.href}>
          {isNavGroup(entry) && <p className="px-2 font-bold text-muted-foreground text-xs">{entry.label}</p>}
          {(isNavGroup(entry) ? entry.items : [entry]).map((item) => (
            <Link className={cn("rounded-md px-2 py-2 font-bold text-sm no-underline text-foreground", item.href === active && "bg-muted")} key={item.href} onClick={onPick} to={item.href}>
              {item.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function OperatorHeader() {
  const { pathname } = useLocation();
  const active = activeHref(pathname);
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-30 hidden border-border border-b bg-background/95 backdrop-blur md:block">
        <div className="mx-auto flex h-16 max-w-op-content items-center gap-3 px-6 lg:gap-7">
          <Logo />
          <NavigationMenu className="min-w-0">
            <NavigationMenuList className="justify-start gap-1 overflow-x-auto [scrollbar-width:none]">
              {navFor(staffLevel()).map((entry) =>
                isNavGroup(entry) ? (
                  <NavigationMenuItem key={entry.label}>
                    <NavigationMenuTrigger className={itemClass(entry.items.some((i) => i.href === active))}>{entry.label}</NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <ul className="grid w-44 gap-1">
                        {entry.items.map((item) => (
                          <li key={item.href}>
                            <NavigationMenuLink className={cn("font-bold text-sm", item.href === active && "bg-muted/50")} render={<Link to={item.href} />}>
                              {item.label}
                            </NavigationMenuLink>
                          </li>
                        ))}
                      </ul>
                    </NavigationMenuContent>
                  </NavigationMenuItem>
                ) : (
                  <NavigationMenuItem key={entry.href}>
                    <NavigationMenuLink aria-current={entry.href === active ? "page" : undefined} className={cn(navigationMenuTriggerStyle(), itemClass(entry.href === active))} render={<Link to={entry.href} />}>
                      {entry.label}
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                ),
              )}
            </NavigationMenuList>
          </NavigationMenu>
          <div className="ml-auto flex items-center gap-2">
            <RightActions />
          </div>
        </div>
      </header>
      <header className="sticky top-0 z-30 border-border border-b bg-background/95 backdrop-blur md:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <Logo />
          <div className="flex items-center gap-1.5">
            <RightActions compact />
            <Button aria-label="운영자 메뉴" className="bg-card" onClick={() => setOpen(true)} size="icon-lg" variant="outline">
              <Menu />
            </Button>
          </div>
        </div>
      </header>
      <Sheet onOpenChange={setOpen} open={open}>
        <SheetContent>
          <SheetTitle className="mb-4 font-bold text-lg">운영자 메뉴</SheetTitle>
          <div className="mb-4">
            <BlogLink onClick={() => setOpen(false)} />
          </div>
          <OperatorMenuList onPick={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

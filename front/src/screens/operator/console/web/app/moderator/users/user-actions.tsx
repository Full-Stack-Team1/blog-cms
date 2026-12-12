// 사용자 관리의 [차단] [활동정지] [해제] [권한부여] (#477, 팀장 2026-12-12). 목록 줄과 사용자 상세가 같이 쓴다.
// 운영자는 넷 다, 매니저는 활동정지·해제(활동정지만 풀 수 있음)만, 일반 회원은 이 화면에 못 들어온다(utils/operator.ts).
// 차단·활동정지 창: 기간(일수 또는 영구)과 사유를 적고 [확인]. [취소]는 아무것도 바꾸지 않고 닫는다.
// 서버가 같은 규칙을 다시 확인한다(backend/src/routes/sanctions-schema.ts).
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type AdminUser, SANCTION_DAYS_MAX, SANCTION_REASON_MAX, STAFF_LABEL, type StaffLevel, changeAdminUserRole, releaseAdminUser, sanctionAdminUser, userName,
} from "@/utils/admin-users";
import { operatorId, staffLevel } from "@/utils/operator";
import { type SanctionKind, untilText } from "@/utils/sanction";

/** 이름 옆 표시: 차단(빨강·흰 글씨), 활동정지(검정·흰 글씨), 운영자·매니저. */
export function UserBadges({ user }: { user: AdminUser }) {
  return (
    <>
      {user.sanction?.kind === "ban" ? <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 font-bold text-white text-xs">차단</span> : null}
      {user.sanction?.kind === "suspend" ? <span className="shrink-0 rounded bg-black px-1.5 py-0.5 font-bold text-white text-xs">활동정지</span> : null}
      {user.staff !== "user" ? <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs">{STAFF_LABEL[user.staff]}</span> : null}
    </>
  );
}

/** 걸려 있는 제재 한 줄: "차단 · 7일 (2026.12.19 22:05까지) · 사유". */
export function sanctionSummary(user: AdminUser): string | null {
  const s = user.sanction;
  if (!s) return null;
  const period = s.days === null ? "영구" : `${s.days}일${s.until ? ` (${untilText(s.until)}까지)` : ""}`;
  return `${s.kind === "ban" ? "차단" : "활동정지"} · ${period} · ${s.reason}`;
}

type Open = { type: "sanction"; kind: SanctionKind } | { type: "role" } | null;

export function UserActions({ user, onChange }: { user: AdminUser; onChange: (u: AdminUser) => void }) {
  const me = staffLevel();
  const self = user.id === operatorId();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const targetAdmin = user.staff === "admin";
  const canBan = me === "admin" && !self && !targetAdmin;
  const canSuspend = (me === "admin" || (me === "manager" && user.staff === "user")) && !self && !targetAdmin;
  const canRelease = !!user.sanction && (me === "admin" || (me === "manager" && user.sanction.kind === "suspend"));
  const canRole = me === "admin";

  const release = async () => {
    setBusy(true);
    const r = await releaseAdminUser(user.id);
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    onChange(r.data);
    toast.success(`${userName(user)}님의 ${user.sanction?.kind === "ban" ? "차단" : "활동정지"}을 풀었어요.`);
  };

  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button disabled={!canBan || busy} onClick={() => setOpen({ type: "sanction", kind: "ban" })} size="sm" variant="destructive">
        차단
      </Button>
      <Button disabled={!canSuspend || busy} onClick={() => setOpen({ type: "sanction", kind: "suspend" })} size="sm" variant="dark">
        활동정지
      </Button>
      <Button disabled={!canRelease || busy} onClick={() => void release()} size="sm" variant="outline">
        해제
      </Button>
      <Button disabled={!canRole || busy} onClick={() => setOpen({ type: "role" })} size="sm" variant="outline">
        권한부여
      </Button>
      {open?.type === "sanction" ? (
        <SanctionDialog
          kind={open.kind}
          onClose={() => setOpen(null)}
          onDone={(u) => {
            setOpen(null);
            onChange(u);
            toast.success(`${userName(u)}님을 ${open.kind === "ban" ? "차단" : "활동정지"}했어요.`);
          }}
          user={user}
        />
      ) : null}
      {open?.type === "role" ? (
        <RoleDialog
          onClose={() => setOpen(null)}
          onDone={(u) => {
            setOpen(null);
            onChange(u);
            toast.success(`${userName(u)}님의 권한을 ${STAFF_LABEL[u.staff]}(으)로 바꿨어요.`);
          }}
          user={user}
        />
      ) : null}
    </span>
  );
}

function SanctionDialog({ user, kind, onClose, onDone }: { user: AdminUser; kind: SanctionKind; onClose: () => void; onDone: (u: AdminUser) => void }) {
  const word = kind === "ban" ? "차단" : "활동정지";
  const [days, setDays] = useState("7");
  const [forever, setForever] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dayCount = Number(days);
  const daysOk = forever || (/^\d+$/.test(days) && dayCount >= 1 && dayCount <= SANCTION_DAYS_MAX);
  const ready = daysOk && reason.trim().length > 0 && !busy;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await sanctionAdminUser(user.id, kind, forever ? null : dayCount, reason.trim());
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(r.data);
  };

  return (
    <AlertDialog onOpenChange={(o) => !o && onClose()} open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`${userName(user)}님을 ${word}할까요?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {kind === "ban"
              ? "차단하면 로그인할 수 없고, 로그인해 있었다면 바로 로그아웃돼요. 로그인하려 하면 아래 사유와 기간이 보여요."
              : "활동정지하면 로그인은 되지만 글·댓글·방명록을 쓸 수 없어요. 쪽지는 보낼 수 있어요."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-1.5 text-left">
          <Label className="flex-row" htmlFor="sanction-days">{`${word} 기간`}</Label>
          <div className="flex items-center gap-2">
            <Input
              aria-invalid={!daysOk}
              className="w-24"
              disabled={forever}
              id="sanction-days"
              inputMode="numeric"
              max={SANCTION_DAYS_MAX}
              min={1}
              onChange={(e) => setDays(e.target.value)}
              type="number"
              value={days}
            />
            <span className="text-sm">일</span>
            <label className="ml-3 flex cursor-pointer items-center gap-1.5 text-sm">
              <Checkbox checked={forever} onCheckedChange={(v) => setForever(v === true)} />
              영구
            </label>
          </div>
          {!daysOk ? <p className="m-0 text-destructive text-xs">{`기간은 1일부터 ${SANCTION_DAYS_MAX}일까지 적어 주세요.`}</p> : null}
        </div>
        <div className="flex flex-col gap-1.5 text-left">
          <Label className="flex-row" htmlFor="sanction-reason">{`${word} 사유`}</Label>
          <Textarea
            id="sanction-reason"
            maxLength={SANCTION_REASON_MAX}
            onChange={(e) => setReason(e.target.value)}
            placeholder={`${word}하는 이유를 적어 주세요. 회원에게 그대로 보여요.`}
            rows={3}
            value={reason}
          />
          <p className="m-0 text-muted-foreground text-xs">{`${[...reason.trim()].length}/${SANCTION_REASON_MAX}`}</p>
        </div>
        {error ? <p className="m-0 text-destructive text-xs" role="alert">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction disabled={!ready} onClick={() => void submit()} variant={kind === "ban" ? "destructive" : "dark"}>
            {busy ? `${word}하는 중…` : "확인"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const LEVELS: StaffLevel[] = ["admin", "manager", "user"];
const LEVEL_HELP: Record<StaffLevel, string> = {
  admin: "차단·활동정지·해제·권한부여를 모두 할 수 있어요.",
  manager: "사용자 관리에서 활동정지와 해제만 할 수 있어요.",
  user: "운영 기능을 쓸 수 없어요.",
};

function RoleDialog({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: (u: AdminUser) => void }) {
  const [level, setLevel] = useState<StaffLevel>(user.staff);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await changeAdminUserRole(user.id, level, operatorId());
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(r.data);
  };

  return (
    <AlertDialog onOpenChange={(o) => !o && onClose()} open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`${userName(user)}님 권한부여`}</AlertDialogTitle>
          <AlertDialogDescription>{`지금 권한: ${STAFF_LABEL[user.staff]}. 바꾼 권한은 다음 요청부터 바로 적용돼요.`}</AlertDialogDescription>
        </AlertDialogHeader>
        <div aria-label="권한" className="flex flex-col gap-2" role="radiogroup">
          {LEVELS.map((l) => (
            <button
              aria-checked={level === l}
              className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left ${level === l ? "border-foreground bg-muted" : "border-border"}`}
              key={l}
              onClick={() => setLevel(l)}
              role="radio"
              type="button"
            >
              <span className="font-semibold text-sm">{STAFF_LABEL[l]}</span>
              <span className="text-muted-foreground text-xs">{LEVEL_HELP[l]}</span>
            </button>
          ))}
        </div>
        {error ? <p className="m-0 text-destructive text-xs" role="alert">{error}</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction disabled={busy || level === user.staff} onClick={() => void submit()}>
            {busy ? "바꾸는 중…" : "확인"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

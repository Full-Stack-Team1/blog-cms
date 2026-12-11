// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/secret-author-mark.tsx (설명 주석 없음)
import { cn } from "@/ui/lib/cn";
import { MarsIcon, VenusIcon } from "lucide-react";

export type SecretAuthorGender = "female" | "male";

export function SecretAuthorMark({
  gender,
  size = "sm",
  showName = true,
}: {
  gender: SecretAuthorGender;
  size?: "md" | "sm";
  showName?: boolean;
}) {
  const Icon = gender === "male" ? MarsIcon : VenusIcon;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full text-foreground",
          size === "md" ? "size-10" : "size-7",
          gender === "male" ? "bg-sky-200" : "bg-primary/15"
        )}
      >
        <Icon aria-hidden className={size === "md" ? "size-5" : "size-4"} />
      </span>
      {showName ? <span>블로그</span> : null}
    </span>
  );
}

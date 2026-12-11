// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 누적 광고일수 등급 아이콘 — 카드 배지·운영자 설정·구인자 안내가 공유한다.
// 운영자가 올린 이미지가 있으면 이미지가 이기고, 없으면 프리셋(메달·왕관)을 그린다.

import { cn } from "@/ui/lib/cn";
import Image from "@/screens/operator/shims/next-image";
import { CrownIcon, MedalIcon } from "@/screens/operator/console/web/components/op/icons";
import type { AdPeriodTier } from "@/screens/operator/console/web/lib/op/ad-period";

// next/image가 요구하는 고유 크기 값일 뿐이다 — unoptimized라 실제로 받는 화소는 업로드한
// 원본 그대로고, 화면 크기는 className(기본 size-4, 카드 배지는 size-6)이 정한다.
const ICON_RENDER_PX = 32;

export function AdPeriodTierIcon({
  className,
  icon,
  iconImageUrl,
}: {
  className?: string;
  icon: AdPeriodTier["icon"];
  iconImageUrl?: null | string;
}) {
  if (iconImageUrl) {
    return (
      <Image
        // 등급명이 항상 옆에 붙어 있어(배지·목록·안내 전부) 아이콘은 장식이다.
        alt=""
        className={cn("size-4 shrink-0 object-contain", className)}
        height={ICON_RENDER_PX}
        src={iconImageUrl}
        // GIF 애니메이션을 살리려면 필수 — next/image 최적화기를 거치면 정지 이미지가 된다.
        unoptimized
        width={ICON_RENDER_PX}
      />
    );
  }

  return (
    <span className={cn("inline-flex size-4 shrink-0", className)}>
      {icon === "crown" ? <CrownIcon /> : <MedalIcon />}
    </span>
  );
}

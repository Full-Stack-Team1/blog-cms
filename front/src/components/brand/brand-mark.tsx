// 서비스 아이콘: 벽돌색 네모 안의 펜촉. 탭 아이콘(front/public/favicon.svg)과 같은 그림. 크기는 부르는 쪽 class가 정한다.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="var(--brand-mark-bg)" />
      <path d="M32 53L17 30l8-18h14l8 18z" fill="var(--brand-mark-nib)" />
      <path d="M32 53V35" stroke="var(--brand-mark-bg)" strokeWidth="3.5" />
      <circle cx="32" cy="31" r="4.5" fill="var(--brand-mark-bg)" />
    </svg>
  );
}

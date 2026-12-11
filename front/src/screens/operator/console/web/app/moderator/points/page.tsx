// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/app/moderator/points/page.tsx (설명 주석 없음)
import { Card } from "@/components/ui/card";
import Link from "@/screens/operator/shims/next-link";

const links = [
  {
    description: "회원 출석 현황과 포인트 지급·차감을 관리합니다.",
    href: "/moderator/points/attendance",
    label: "출석 관리",
  },
  {
    description: "누적 포인트별 회원 등급과 최대 보유 포인트를 관리합니다.",
    href: "/moderator/points/grades",
    label: "등급 관리",
  },
  {
    description: "가입·출석·게시판·공고 결제 포인트를 설정합니다.",
    href: "/moderator/points/settings",
    label: "기타 포인트 설정",
  },
] as const;

export default function ModeratorPointsPage() {
  return (
    <main className="mx-auto flex w-full flex-col gap-5 px-5 py-6 md:px-6">
      <div>
        <h1 className="m-0 font-extrabold text-2xl">포인트 관리</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          포인트 적립 정책과 회원 포인트를 한곳에서 관리합니다.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {links.map((item) => (
          <Link href={item.href} key={item.href}>
            <Card className="h-full p-5 transition-colors hover:border-primary">
              <h2 className="m-0 font-bold text-lg">{item.label}</h2>
              <p className="mt-2 text-muted-foreground text-sm">
                {item.description}
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}

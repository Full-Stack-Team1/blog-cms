// 아직 옮기는 중인 화면 안내 카드
// A menu page whose screen is not moved over yet: says so instead of a blank page (#128, moved page by page).
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function PendingPage({ title, source }: { title: string; source: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-bold text-xl">{title}</CardTitle>
        <CardDescription>이 화면은 아직 옮기는 중이에요. 원본: {source}</CardDescription>
      </CardHeader>
      <CardContent className="text-muted-foreground text-sm">메뉴와 주소는 원래 운영자 화면과 같아요. 데이터는 서버 연결 전까지 더미로 보여요.</CardContent>
    </Card>
  );
}

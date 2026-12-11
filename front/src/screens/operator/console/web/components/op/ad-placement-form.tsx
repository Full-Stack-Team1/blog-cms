// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/ad-placement-form.tsx (설명 주석 없음)
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";

export interface AdPlacementDraft {
  description: string;
  kind: "listing" | "banner";
  name: string;
}

export function AdPlacementForm({
  initialValue,
  onSubmit,
  pending,
  submitLabel = "저장",
}: {
  initialValue?: AdPlacementDraft;
  onSubmit: (draft: AdPlacementDraft) => void;
  pending: boolean;
  submitLabel?: string;
}) {
  const [name, setName] = useState(initialValue?.name ?? "");
  const [description, setDescription] = useState(
    initialValue?.description ?? ""
  );
  const [kind, setKind] = useState<"banner" | "listing">(
    initialValue?.kind ?? "listing"
  );

  const submit = () =>
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      kind,
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="placement-name">위치명</Label>
        <Input
          id="placement-name"
          onChange={(e) => setName(e.target.value)}
          value={name}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="placement-description">안내 문구</Label>
        <Textarea
          id="placement-description"
          onChange={(e) => setDescription(e.target.value)}
          value={description}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>유형</Label>
        <Select
          items={{ listing: "리스팅 노출", banner: "배너 광고" }}
          onValueChange={(v) => setKind(v as "banner" | "listing")}
          value={kind}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="listing">리스팅 노출</SelectItem>
            <SelectItem value="banner">배너 광고</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button disabled={pending || name.trim().length === 0} onClick={submit}>
        {submitLabel}
      </Button>
    </div>
  );
}

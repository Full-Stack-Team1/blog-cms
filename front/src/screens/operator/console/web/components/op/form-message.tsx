// @ts-nocheck -- 가져온 코드(프론트만, #128). 원래 서버의 데이터 타입은 가져오지 않아서, 블로그에 맞게 고칠 때까지
// 타입 검사를 끈다(규칙 5: any 금지). 고친 파일은 이 줄을 지운다.
// [원본] 원래 기능: 원래 운영자 화면의 console/web/components/op/form-message.tsx (설명 주석 없음)
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

interface FieldErrorProps {
  id: string;
  message?: string;
}

interface FieldLabelProps {
  children: ReactNode;
  htmlFor: string;
  optional?: boolean;
}

interface FieldHintProps {
  children: ReactNode;
  id?: string;
}

interface FormErrorProps {
  message: null | string;
}

export function FieldLabel({ children, htmlFor, optional }: FieldLabelProps) {
  return (
    <Label htmlFor={htmlFor}>
      {children}
      {optional ? (
        <span className="font-normal text-muted-foreground text-xs">선택</span>
      ) : (
        <span aria-hidden="true" className="text-destructive">
          *
        </span>
      )}
    </Label>
  );
}

export function FieldHint({ children, id }: FieldHintProps) {
  return (
    <p className="text-muted-foreground text-xs" id={id}>
      {children}
    </p>
  );
}

export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) {
    return null;
  }

  return (
    <p className="text-destructive text-xs" id={id}>
      {message}
    </p>
  );
}

export function FormError({ message }: FormErrorProps) {
  if (!message) {
    return null;
  }

  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

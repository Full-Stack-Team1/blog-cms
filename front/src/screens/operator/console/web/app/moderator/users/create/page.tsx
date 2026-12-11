// 회원가입과 같은 칸(닉네임·아이디·이메일·
// 비밀번호)으로 일반 사용자 계정을 만든다. 만든 계정은 로그인 화면에서 아이디·비밀번호로 바로 로그인한다. 운영자는 로그인한 채로 남는다.
// 서버 POST /api/admin/users(utils/admin-users.ts). 칸 규칙은 회원가입(backend auth-schema.ts)과 같다.
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type NewAccount, createAdminUser } from "@/utils/admin-users";

type Field = keyof NewAccount | "confirm";

const FIELDS: { key: Field; label: string; type: string; hint: string; max: number; autoComplete: string }[] = [
  { key: "nickname", label: "닉네임", type: "text", hint: "2–10자. 블로그와 글에 보이는 이름이에요.", max: 10, autoComplete: "off" },
  { key: "loginId", label: "아이디", type: "text", hint: "3–30자. 영문·숫자와 _ . - 만 쓸 수 있어요.", max: 30, autoComplete: "off" },
  { key: "email", label: "이메일", type: "email", hint: "이미 가입한 이메일은 쓸 수 없어요.", max: 254, autoComplete: "off" },
  { key: "password", label: "비밀번호", type: "password", hint: "8자 이상.", max: 72, autoComplete: "new-password" },
  { key: "confirm", label: "비밀번호 확인", type: "password", hint: "", max: 72, autoComplete: "new-password" },
];

function check(v: Record<Field, string>): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  const nick = [...v.nickname.trim()].length;
  if (nick < 2 || nick > 10) e.nickname = "닉네임은 2–10자로 적어 주세요.";
  if (!/^[a-z0-9._-]{3,30}$/.test(v.loginId.trim().toLowerCase())) e.loginId = "아이디는 3–30자 영문·숫자와 _ . - 로 적어 주세요.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "이메일 형식이 올바르지 않아요.";
  if (v.password.length < 8) e.password = "비밀번호는 8자 이상이어야 해요.";
  if (v.confirm !== v.password) e.confirm = "비밀번호가 서로 달라요.";
  return e;
}

export default function ModeratorUserCreatePage() {
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<Field, string>>({ nickname: "", loginId: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = check(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    const r = await createAdminUser({
      nickname: values.nickname.trim(),
      loginId: values.loginId.trim().toLowerCase(),
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });
    setSaving(false);
    if (r.ok) {
      navigate(`/moderator/users/${encodeURIComponent(r.data.id)}`);
      return;
    }
    const byField: Partial<Record<Field, string>> = {};
    for (const f of r.fields ?? []) if (FIELDS.some((x) => x.key === f.path)) byField[f.path as Field] = f.message;
    setErrors(byField);
    setFormError(Object.keys(byField).length > 0 ? null : r.error);
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-6 pt-3 pb-6">
      <Link className="text-muted-foreground text-sm hover:underline" to="/moderator/users">
        ← 사용자 관리
      </Link>
      <div>
        <h2 className="m-0 font-extrabold text-xl">계정 생성</h2>
        <p className="mt-1 text-muted-foreground text-xs">
          회원가입과 같은 정보로 일반 사용자 계정을 만들어요. 만든 계정은 로그인 화면에서 아이디·비밀번호로 바로 로그인할 수 있어요.
        </p>
      </div>
      <form className="flex flex-col gap-4 rounded-xl border bg-card p-4" noValidate onSubmit={(e) => void submit(e)}>
        {FIELDS.map((f) => (
          <label className="flex flex-col gap-1.5" key={f.key}>
            <span className="font-semibold text-sm">{f.label}</span>
            <Input
              aria-invalid={errors[f.key] ? true : undefined}
              autoComplete={f.autoComplete}
              maxLength={f.max}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              type={f.type}
              value={values[f.key]}
            />
            {errors[f.key] ? (
              <span className="text-destructive text-xs">{errors[f.key]}</span>
            ) : f.hint ? (
              <span className="text-muted-foreground text-xs">{f.hint}</span>
            ) : null}
          </label>
        ))}
        {formError ? <p className="m-0 text-destructive text-sm">{formError}</p> : null}
        <div className="flex justify-end">
          <Button disabled={saving} type="submit">
            {saving ? "만드는 중…" : "계정 만들기"}
          </Button>
        </div>
      </form>
    </div>
  );
}

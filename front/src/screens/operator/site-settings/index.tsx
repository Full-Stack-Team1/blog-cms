// 운영자 [사이트 정보] (/moderator/site-settings): 사이트 전체에 한 번 정하는 값을 고친다.
// ① 서비스 정보 → 로그인 화면·약관 아래 푸터 ② 개인정보 처리방침 → 처리방침 머리말과 9조(보호책임자·문의처)
// ③ 검색·공유 → 첫 화면의 검색 설명과 공유 미리보기 이미지(대표 사진 없는 글에도 쓰임, 서버 routes/seo.ts)
// ④ 보관 기간은 처리방침 3조 문구를 읽기만 한다(실제 파기 동작과 함께 바꿔야 해서 여기서는 고치지 않는다).
// 저장은 utils/site-settings.ts(서버: PUT /api/admin/site-settings, 로컬 로그인 모드: 이 브라우저).
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { blogHref } from "@/utils/blog-routes";
import { PRIVACY } from "@/screens/legal/content";
import { SITE_DEFAULTS, loadSiteSettings, saveSiteSettings, type SiteSettings, type SiteSettingsBody } from "@/utils/site-settings";
import { usesLocalAuth } from "@/utils/local-auth";
import { uploadPhoto } from "@/utils/server-data";

const RETENTION = PRIVACY.sections.find((s) => s.heading.startsWith("3."))?.items ?? [];

type Field = keyof SiteSettingsBody;
/** The fields typed as text (the share image is picked as a file). */
type TextField = Exclude<Field, "shareImageId">;
const toBody = ({ updatedAt: _u, ...body }: SiteSettings): SiteSettingsBody => body;

function Section({ title, note, children }: { title: string; note: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-bold text-base">{title}</h2>
        <p className="mt-1 text-muted-foreground text-xs">{note}</p>
      </div>
      {children}
    </section>
  );
}

function Row({ id, label, hint, error, children }: { id: Field; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-destructive text-xs" id={`${id}-error`}>
          {error}
        </p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}

export function SiteSettingsPage() {
  const [form, setForm] = useState<SiteSettingsBody>(toBody(SITE_DEFAULTS));
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  useEffect(() => {
    let on = true;
    void loadSiteSettings().then((s) => {
      if (!on) return;
      setForm(toBody(s));
      setUpdatedAt(s.updatedAt);
      setLoaded(true);
    });
    return () => {
      on = false;
    };
  }, []);

  const field = (id: TextField) => ({
    id,
    value: form[id],
    "aria-invalid": errors[id] ? true : undefined,
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [id]: e.target.value })),
  });

  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // 공유 이미지: 사진을 올리면(POST /api/media/images) 그 id를 칸에 두고, [저장]해야 사이트에 쓰인다.
  async function pickShareImage(file: File | undefined) {
    if (!file || uploading) return;
    setUploading(true);
    setMessage(null);
    const r = await uploadPhoto(file);
    setUploading(false);
    if ("error" in r) {
      setErrors((e) => ({ ...e, shareImageId: r.error }));
      return;
    }
    setErrors((e) => ({ ...e, shareImageId: undefined }));
    setForm((f) => ({ ...f, shareImageId: r.id }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const r = await saveSiteSettings(form);
    setBusy(false);
    if (r.ok) {
      setForm(toBody(r.data));
      setUpdatedAt(r.data.updatedAt);
      setErrors({});
      setMessage({ ok: true, text: "저장했어요. 푸터·개인정보 처리방침과 검색·공유 미리보기에 바로 쓰여요." });
      return;
    }
    setErrors(Object.fromEntries(r.fields.map((f) => [f.path, f.message])));
    setMessage({ ok: false, text: r.error });
  }

  const saved = updatedAt ? new Date(updatedAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : null;

  return (
    <form className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-6 pt-3 pb-6" noValidate onSubmit={submit}>
      <div>
        <h1 className="font-extrabold text-2xl">사이트 정보</h1>
        <p className="text-muted-foreground text-xs">
          사이트 전체에 한 번 정하는 값이에요. {saved ? `마지막 저장 ${saved}` : "아직 저장하지 않아 기본값을 보여 줘요."}
        </p>
      </div>

      <Section
        note={
          <>
            로그인 화면과 <Link to={blogHref.terms}>이용약관</Link>·<Link to={blogHref.privacy}>개인정보 처리방침</Link> 아래 푸터에 나와요.
          </>
        }
        title="서비스 정보"
      >
        <Row error={errors.serviceIntro} hint="푸터 첫 줄. 200자까지." id="serviceIntro" label="서비스 소개">
          <Textarea maxLength={200} rows={2} {...field("serviceIntro")} />
        </Row>
        <div className="grid gap-4 md:grid-cols-2">
          <Row error={errors.operatorName} hint="푸터의 © 뒤와 처리방침 첫 문장에 나와요." id="operatorName" label="운영 주체">
            <Input maxLength={50} {...field("operatorName")} />
          </Row>
          <Row error={errors.contactEmail} hint="비우면 푸터에 보이지 않아요." id="contactEmail" label="문의 이메일">
            <Input inputMode="email" maxLength={254} placeholder="help@example.com" type="email" {...field("contactEmail")} />
          </Row>
        </div>
      </Section>

      <Section note="개인정보 처리방침 9조 '개인정보 보호책임자와 문의'에 나와요." title="개인정보 처리방침">
        <div className="grid gap-4 md:grid-cols-2">
          <Row error={errors.privacyOfficer} id="privacyOfficer" label="개인정보 보호책임자">
            <Input maxLength={50} {...field("privacyOfficer")} />
          </Row>
          <Row error={errors.privacyEmail} hint="비우면 '서비스 공개 전에 적습니다' 문구가 남아요." id="privacyEmail" label="개인정보 문의 이메일">
            <Input inputMode="email" maxLength={254} placeholder="privacy@example.com" type="email" {...field("privacyEmail")} />
          </Row>
        </div>
      </Section>

      <Section note="검색 결과와 카카오톡·메신저에 사이트 주소를 공유할 때 미리보기에 나와요." title="검색·공유">
        <Row error={errors.siteDescription} hint={`첫 화면의 검색 설명. ${form.siteDescription.length}/150자.`} id="siteDescription" label="사이트 설명">
          <Textarea maxLength={150} rows={2} {...field("siteDescription")} />
        </Row>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="shareImage">기본 공유 이미지</Label>
          <div className="flex flex-wrap items-end gap-3">
            {form.shareImageId ? (
              <img loading="lazy" alt="기본 공유 이미지 미리보기" className="aspect-[1200/630] w-60 rounded-lg border object-cover" src={`/api/media/${encodeURIComponent(form.shareImageId)}`} />
            ) : (
              <div className="grid aspect-[1200/630] w-60 place-items-center rounded-lg border border-dashed text-muted-foreground text-xs">이미지 없음</div>
            )}
            <div className="flex gap-2">
              <Button disabled={uploading || usesLocalAuth()} onClick={() => fileRef.current?.click()} size="sm" type="button" variant="outline">
                {uploading ? "올리는 중…" : form.shareImageId ? "바꾸기" : "이미지 올리기"}
              </Button>
              {form.shareImageId ? (
                <Button onClick={() => setForm((f) => ({ ...f, shareImageId: null }))} size="sm" type="button" variant="ghost">
                  빼기
                </Button>
              ) : null}
            </div>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading || usesLocalAuth()}
              id="shareImage"
              ref={fileRef}
              onChange={(e) => {
                void pickShareImage(e.target.files?.[0]);
                e.target.value = "";
              }}
              type="file"
            />
          </div>
          {errors.shareImageId ? (
            <p className="text-destructive text-xs" id="shareImageId-error">
              {errors.shareImageId}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              {usesLocalAuth() ? "서버에 연결된 화면에서만 올릴 수 있어요." : "1200×630 크기를 권해요. 대표 사진이 없는 글을 공유할 때도 이 이미지가 나와요."}
            </p>
          )}
        </div>
      </Section>

      <Section note="개인정보 처리방침 3조 문구예요. 실제 파기 동작과 함께 바꿔야 해서 여기서는 읽기만 해요." title="보관 기간">
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
          {RETENTION.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {message ? (
          <p className={message.ok ? "text-green-600 text-sm" : "text-destructive text-sm"} role="status">
            {message.text}
          </p>
        ) : null}
        <Button disabled={busy || !loaded} type="submit">
          {busy ? "저장 중…" : "저장"}
        </Button>
      </div>
    </form>
  );
}

// 이용약관·개인정보 처리방침 (/terms, /privacy). Written for this blog: what it really stores (#86 users table, the session
// cookie, posts·photos·comments), where (Cloudflare Workers·D1·R2), and the 30-day trash. A team-project draft: the
// operator contact (머리말·9조) comes from the operator's [사이트 정보] (utils/site-settings.ts, privacyDoc below).
import type { SiteSettings } from "@/utils/site-settings";
export interface LegalSection { heading: string; items: readonly string[] }
export interface LegalDoc { title: string; effective: string; intro: string; sections: readonly LegalSection[] }

export const LEGAL_EFFECTIVE = "2026년 12월 7일";

export const TERMS: LegalDoc = {
  title: "이용약관",
  effective: LEGAL_EFFECTIVE,
  intro: "이 약관은 레지스트로(이하 \"서비스\")를 이용하는 회원과 운영팀 사이의 권리·의무와 책임을 정합니다.",
  sections: [
    { heading: "제1조 (목적)", items: ["이 약관은 서비스가 제공하는 블로그 개설·글쓰기·소통 기능의 이용 조건과 절차를 정하는 것을 목적으로 합니다."] },
    { heading: "제2조 (용어)", items: [
      "\"회원\"은 이 약관에 동의하고 이메일·비밀번호 또는 Google 계정으로 가입한 사람입니다.",
      "\"게시물\"은 회원이 서비스에 올린 글·사진·지도·코드·댓글·채팅 메시지 등 모든 내용입니다.",
      "\"이웃\"은 다른 회원의 블로그 소식을 받아 보기 위해 추가한 관계입니다.",
    ] },
    { heading: "제3조 (약관의 효력과 변경)", items: [
      "이 약관은 서비스 화면에 게시하고, 회원가입 때 동의를 받아 효력이 생깁니다.",
      "약관을 바꿀 때는 시행 7일 전(회원에게 불리한 변경은 30일 전)부터 서비스 화면에 바뀌는 내용과 시행일을 알립니다.",
    ] },
    { heading: "제4조 (회원가입과 계정)", items: [
      "가입은 이메일과 8자 이상의 비밀번호, 또는 Google 계정으로 합니다. 만 14세 미만은 가입할 수 없습니다.",
      "비밀번호는 회원이 직접 관리하며, 다른 사람에게 알려 생긴 손해는 회원이 책임집니다.",
      "다른 사람의 정보로 가입했거나 이 약관을 크게 어긴 계정은 이용을 제한하거나 해지할 수 있습니다.",
    ] },
    { heading: "제5조 (서비스 내용)", items: [
      "블로그 개설과 꾸미기, 글쓰기(사진·지도·코드 넣기, 임시저장, 발행), 카테고리·태그 정리를 제공합니다.",
      "댓글·답글, 이웃, 알림, 공감, 1:1 채팅, 검색 등 소통 기능을 제공합니다.",
    ] },
    { heading: "제6조 (게시물의 권리와 책임)", items: [
      "게시물의 저작권은 작성한 회원에게 있습니다.",
      "서비스는 게시물을 회원이 정한 공개 범위 안에서 보여 주고, 검색 결과·미리보기에 노출하는 데 필요한 만큼만 이용합니다.",
      "게시물 때문에 생긴 다른 사람의 권리 침해는 작성한 회원이 책임집니다.",
    ] },
    { heading: "제7조 (금지 행위)", items: [
      "다른 사람의 저작권·초상권 등 권리를 침해하는 게시물",
      "다른 사람의 개인정보를 동의 없이 올리거나, 다른 사람인 척하는 행위",
      "욕설·혐오·음란·불법 정보, 광고·도배(스팸) 게시물",
      "서비스에 지나친 부담을 주거나 정상 운영을 방해하는 행위",
    ] },
    { heading: "제8조 (신고와 조치)", items: [
      "부적절한 글·댓글은 누구나 [신고하기]로 알릴 수 있습니다.",
      "운영팀(관리자)은 신고된 게시물을 확인해 숨기거나 지울 수 있고, 되풀이하는 회원은 이용을 제한할 수 있습니다.",
    ] },
    { heading: "제9조 (게시물 삭제와 휴지통)", items: [
      "회원이 지운 글은 휴지통에 30일 동안 보관되며, 그 안에는 복구할 수 있습니다.",
      "30일이 지난 글과 그 글의 사진은 자동으로 완전히 삭제되어 복구할 수 없습니다.",
    ] },
    { heading: "제10조 (탈퇴)", items: [
      "회원은 언제든지 탈퇴를 요청할 수 있으며, 탈퇴하면 계정 정보는 개인정보 처리방침에 따라 파기됩니다.",
      "다른 회원의 글에 남긴 댓글처럼 다른 게시물과 연결된 내용은 작성자 표시를 지운 채 남을 수 있습니다.",
    ] },
    { heading: "제11조 (서비스 변경·중단과 책임)", items: [
      "서비스는 교육 과정의 팀 프로젝트로 운영되며, 점검·과정 종료 등으로 기능을 바꾸거나 중단할 수 있습니다. 중단할 때는 미리 알립니다.",
      "천재지변, 회원의 잘못, 무료로 제공되는 외부 서비스(Cloudflare·Google)의 장애로 생긴 손해는 책임지지 않습니다.",
    ] },
  ],
};

/** 개인정보 처리방침의 머리말과 9조는 운영자 [사이트 정보] 값으로 채운다(privacyDoc). 나머지는 이 문구 그대로. */
export const PRIVACY: LegalDoc = {
  title: "개인정보 처리방침",
  effective: LEGAL_EFFECTIVE,
  intro: "레지스트로 운영팀은 회원의 개인정보를 서비스에 꼭 필요한 만큼만 모으고, 아래와 같이 처리합니다.",
  sections: [
    { heading: "1. 모으는 개인정보", items: [
      "필수(이메일 가입): 이메일, 비밀번호. 비밀번호는 원래 값을 저장하지 않고 bcrypt 해시로만 저장합니다.",
      "필수(Google 로그인): Google 계정 식별자와 이메일",
      "선택: 닉네임, 프로필 사진, 블로그 이름·소개, 블로그 정보에 공개하려는 전화번호·주소(공개 전에 따로 동의를 받습니다)",
      "이용 중 생기는 정보: 회원이 올린 글·사진·댓글·채팅 메시지, 이웃·알림 기록",
      "자동으로 생기는 정보: 로그인 유지 쿠키, 요청 수 제한을 위한 접속 IP(저장하지 않고 횟수 확인에만 씁니다)",
    ] },
    { heading: "2. 이용 목적", items: [
      "회원 확인과 로그인 유지, 블로그·글쓰기·댓글·이웃·알림·채팅 기능 제공",
      "신고 처리, 부정 이용과 과도한 요청 막기 등 서비스 보호",
    ] },
    { heading: "3. 보관 기간과 파기", items: [
      "계정 정보는 탈퇴할 때까지 보관하고, 탈퇴하면 바로 파기합니다.",
      "지운 글과 사진은 휴지통에 30일 보관한 뒤 자동으로 완전히 삭제합니다.",
      "로그인 쿠키는 7일이 지나면 만료됩니다.",
      "전자 파일은 복구할 수 없는 방법으로 지웁니다.",
    ] },
    { heading: "4. 제3자 제공", items: ["회원의 개인정보를 다른 곳에 제공하지 않습니다. 법령에 따라 요청받은 경우만 예외입니다."] },
    { heading: "5. 처리 위탁과 국외 이전", items: [
      "Cloudflare, Inc.: 서비스 실행과 데이터 저장(Workers·D1·R2). 데이터는 Cloudflare의 전 세계 서버에 저장·처리될 수 있습니다.",
      "Google LLC: Google 로그인을 고른 경우의 계정 확인",
    ] },
    { heading: "6. 회원의 권리", items: [
      "회원은 언제든지 자기 개인정보를 보고, 고치고, 지우거나 처리를 멈추라고 요청할 수 있습니다.",
      "블로그 정보·설정 화면에서 직접 고치거나, 아래 문의처로 요청할 수 있습니다.",
    ] },
    { heading: "7. 쿠키", items: [
      "로그인 상태를 유지하려고 session 쿠키(HttpOnly·Secure, 7일)를 씁니다. 광고·추적 쿠키는 쓰지 않습니다.",
      "브라우저에서 쿠키를 막을 수 있지만, 그러면 로그인이 필요한 기능을 쓸 수 없습니다.",
    ] },
    { heading: "8. 안전을 위한 조치", items: [
      "비밀번호 해시 저장, HTTPS 통신, 로그인 쿠키 보호(HttpOnly·Secure·SameSite), 비밀 값 분리 보관",
      "운영 데이터베이스는 운영팀 승인 없이 직접 고치거나 지우지 않습니다.",
    ] },
    { heading: "9. 개인정보 보호책임자와 문의", items: [
      "개인정보 보호책임자: 레지스트로 운영팀 팀장",
      "문의처: 서비스 공개 전에 운영팀 이메일을 이곳에 적습니다.",
    ] },
    { heading: "10. 변경", items: ["이 방침을 바꿀 때는 시행 7일 전부터 서비스 화면에 알립니다."] },
  ],
};

export const PRIVACY_CONTACT_HEADING = "9. 개인정보 보호책임자와 문의";
/** 문의 이메일을 아직 정하지 않았을 때 9조에 남는 문구. */
export const PRIVACY_EMAIL_PENDING = "문의처: 서비스 공개 전에 운영팀 이메일을 이곳에 적습니다.";

/** 받침이 있으면 "은", 없으면 "는"(한글이 아니면 "은(는)"). */
function topic(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return "은(는)";
  return (c - 0xac00) % 28 ? "은" : "는";
}

/** 운영자가 정한 운영 주체·보호책임자·문의 이메일을 넣은 처리방침. */
export function privacyDoc(s: Pick<SiteSettings, "operatorName" | "privacyOfficer" | "privacyEmail">): LegalDoc {
  return {
    ...PRIVACY,
    intro: `${s.operatorName}${topic(s.operatorName)} 회원의 개인정보를 서비스에 꼭 필요한 만큼만 모으고, 아래와 같이 처리합니다.`,
    sections: PRIVACY.sections.map((sec) =>
      sec.heading === PRIVACY_CONTACT_HEADING
        ? { ...sec, items: [`개인정보 보호책임자: ${s.privacyOfficer}`, s.privacyEmail ? `문의처: ${s.privacyEmail}` : PRIVACY_EMAIL_PENDING] }
        : sec,
    ),
  };
}

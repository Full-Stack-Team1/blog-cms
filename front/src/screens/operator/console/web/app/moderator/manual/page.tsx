// 운영자 매뉴얼 (#436, button_action.md 10-12). 운영자 메뉴마다 무엇을 하는 곳인지와 자주 하는 일을 적은 설명.
// 가져온 코드의 매뉴얼(구인 서비스 설명, ManualScreen)을 지우고 블로그 기준으로 새로 썼다. 메뉴가 바뀌면 여기도 고친다.
import { Link } from "react-router-dom";
import { ISSUE_TITLE } from "@/utils/brand";

type Section = { id: string; title: string; href: string; what: string; how: string[] };

const SECTIONS: Section[] = [
  { id: "home", title: "운영 홈", href: "/moderator", what: "서비스 상태, 오늘의 숫자(가입·글·댓글), 무료 한도, 처리할 일을 한눈에 봐요.", how: ["처리할 일(신고·문의)이 있으면 눌러서 바로 그 화면으로 가요.", "운영 메모는 운영자끼리 남기는 짧은 메모예요."] },
  { id: "posts", title: "글 관리", href: "/moderator/posts", what: "발행한 글을 공개 범위별로 보고, 문제 있는 글을 숨기거나 숨김을 풀어요.", how: ["숨기면 글이 비공개가 되고 작성자는 다시 공개할 수 없어요.", "숨김을 풀면 잠금만 풀려요. 다시 공개하는 건 작성자가 해요."] },
  { id: "users", title: "사용자 관리", href: "/moderator/users", what: "사용자 · 쪽지 · 예약 발행 · 이달의 블로그를 관리해요.", how: ["사용자: 찾기, 정지·해제, 관리자 지정.", "쪽지: 회원에게 운영자 쪽지를 보내요.", "예약 발행: 문제 있는 예약 글을 사유를 적어 취소해요.", "이달의 블로그: 달마다 블로그를 직접 골라 홈에 보여요."] },
  { id: "reports", title: "신고", href: "/moderator/reports", what: "회원이 신고한 글·댓글을 보고 조치하거나 기각해요.", how: ["조치하면 글은 숨겨지고 댓글은 지워져요.", "신고한 사람에게는 결과 알림이 가요."] },
  { id: "home-admin", title: "블로그 홈 관리 · 홈 글 고르기", href: "/moderator/home", what: "블로그 홈의 영역 순서·보이기, 주제 목록을 정하고, 홈에 올릴 글을 직접 골라요.", how: ["주제는 이름을 바꾸면 그 주제의 글도 함께 바뀌어요. 글이 있는 주제는 지울 수 없으니 숨겨 주세요.", "홈 글 고르기: 오늘의 블로그·핫토픽 묶음·FOCUS 묶음에 공개 글만 넣을 수 있어요."] },
  { id: "issues", title: ISSUE_TITLE, href: "/moderator/issues", what: "운영자가 올리는 블로그 소식·공지예요. 홈 맨 위 한 줄에 가장 위 글이 보여요.", how: ["[위에 고정]을 켜면 목록 맨 위에 남아요.", "댓글을 막을 수도 있어요."] },
  { id: "support", title: "고객센터", href: "/moderator/support", what: "회원이 블로그 홈 맨 아래 [문의하기]로 남긴 1:1 문의에 답해요.", how: ["답변 대기 탭부터 확인하세요. 답하면 답변함으로 옮겨져요.", "끝난 문의는 [문의 닫기]. 닫힌 문의에는 회원이 더 쓸 수 없고 새 문의를 남겨야 해요."] },
  { id: "comments", title: "댓글 관리", href: "/moderator/comments", what: "사이트 전체의 댓글과 방명록을 최신순으로 보고 지우거나 되살려요.", how: ["내용이나 작성자로 찾을 수 있어요.", "운영자가 지운 글은 블로그 주인의 휴지통에도 보여요."] },
  { id: "categories", title: "카테고리", href: "/moderator/categories", what: "회원들이 함께 쓰는 카테고리를 보고 지워요.", how: ["[새로 추가]에서 최근 7일 안에 생긴 것을 볼 수 있어요.", "지우려면 삭제 사유를 골라야 해요. 글은 사라지지 않고 카테고리 없음이 돼요.", "작성자는 그 글을 처음 열 때 사유를 봐요. 지운 것은 [삭제 기록]에 남아요."] },
  { id: "banned-words", title: "금칙어", href: "/moderator/banned-words", what: "사이트 전체에서 쓸 수 없는 말을 정해요.", how: ["넣고 [저장]하면 그 말이 든 댓글·방명록·글 발행·문의가 막혀요.", "이미 올라온 글은 그대로예요. 필요하면 댓글 관리·글 관리에서 정리하세요."] },
  { id: "site-settings", title: "사이트 정보", href: "/moderator/site-settings", what: "서비스 소개, 운영 주체, 문의 이메일, 약관을 정해요. 블로그 홈·로그인 화면 맨 아래 푸터에 보여요.", how: ["바꾸면 바로 모든 화면 푸터에 반영돼요."] },
  { id: "api", title: "API 관리", href: "/moderator/api", what: "우리 서비스의 API 전체를 기능별로 보고 찾아요.", how: ["맨 위에 과제 필수인 게시글 CRUD REST API가 따로 있어요.", "[Swagger에서 열기]를 누르면 Swagger 화면에서 같은 목록과 보내는 값·응답 형식을 볼 수 있어요."] },
];

export default function ModeratorManualPage() {
  return (
    <div className="flex flex-col gap-4 px-6 pt-3 pb-6">
      <div>
        <h2 className="font-extrabold text-xl">운영자 매뉴얼</h2>
        <p className="mt-1 text-muted-foreground text-xs">운영자 메뉴마다 무엇을 하는 곳인지와 자주 하는 일이에요.</p>
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
        <nav aria-label="매뉴얼 목차" className="md:sticky md:top-4 md:self-start">
          <ol className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {SECTIONS.map((s) => <li key={s.id}><a className="text-muted-foreground hover:text-foreground" href={`#manual-${s.id}`}>{s.title}</a></li>)}
          </ol>
        </nav>
        <div className="flex flex-col gap-4">
          {SECTIONS.map((s) => (
            <section aria-labelledby={`manual-${s.id}-title`} className="scroll-mt-4 rounded-xl border bg-card p-4" id={`manual-${s.id}`} key={s.id}>
              <h3 className="m-0 flex items-center gap-2 font-bold" id={`manual-${s.id}-title`}>
                {s.title}
                <Link className="font-normal text-muted-foreground text-xs underline" to={s.href}>열기</Link>
              </h3>
              <p className="m-0 mt-1 text-sm">{s.what}</p>
              <ul className="m-0 mt-2 flex flex-col gap-1 pl-5 text-muted-foreground text-sm">
                {s.how.map((h) => <li key={h}>{h}</li>)}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

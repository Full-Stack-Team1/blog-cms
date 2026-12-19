// @vitest-environment jsdom
// 글쓰기 화면(네이버식 UI): 버튼이 실측 순서대로 있고, 화면 안의 동작(블록 넣기·창 열기·닫기)이 되며
// 서버에 연결되지 않은 버튼은 안내만 하는지 검사한다.
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "./render";
import PostEditor from "../src/screens/post-editor";

afterEach(cleanup);
const blocks = () => [...document.querySelectorAll(".pe-block")].map((b) => b.className.match(/is-(\w+)/)?.[1]);
const docButton = (tip: string) => within(document.querySelector(".pe-doc-toolbar") as HTMLElement).getByText(tip, { selector: ".pe-tip" }).closest("button") as HTMLButtonElement;

describe("글쓰기 화면", () => {
  it("1행 툴바는 네이버·티스토리 공통 기능만 네이버 순서로 있고, 수식·일정·동영상·스티커·라이브러리는 없다", () => {
    render(<PostEditor />);
    const labels = [...document.querySelectorAll(".pe-doc-toolbar .pe-doc-label")].map((l) => l.textContent);
    expect(labels).toEqual(["사진", "인용구", "구분선", "링크 카드", "파일", "소스코드", "표", "마크다운", "장소"]);
  });

  it("처음에는 빈 본문 하나와 제목 칸이 있고, 저장 개수는 0이다", () => {
    render(<PostEditor />);
    expect(screen.getByRole("textbox", { name: "제목" })).toBeTruthy();
    expect(blocks()).toEqual(["text"]);
    expect(screen.getByRole("button", { name: "임시저장된 글 보기, 0개" }).textContent).toBe("0");
  });

  it("인용구·표·구분선을 누르면 고른 블록 뒤에 들어가고, 구분선 뒤에는 빈 문단이 생긴다", () => {
    render(<PostEditor />);
    fireEvent.click(docButton("인용구 추가"));
    fireEvent.click(docButton("표 추가"));
    fireEvent.click(docButton("구분선 추가"));
    expect(blocks()).toEqual(["text", "quotation", "table", "divider", "text"]);
    // 표는 3열×3행으로 들어간다 (NAVER-UI 3-12).
    expect(document.querySelectorAll(".pe-table td")).toHaveLength(9);
  });

  it("문단 옆 +를 누르면 바로 아래에 새 문단이 생기고 커서가 그 문단으로 간다", async () => {
    render(<PostEditor />);
    const section = document.querySelector(".pe-block") as HTMLElement;
    fireEvent.click(section);
    fireEvent.click(screen.getByRole("button", { name: "문단 추가" }));
    expect(blocks()).toEqual(["text", "text"]);
    await waitFor(() => expect(document.activeElement?.closest(".pe-block")).toBe(document.querySelectorAll(".pe-block")[1]));
    expect(document.querySelectorAll(".pe-block")[1].className).toContain("is-selected");
  });

  it("고른 블록 종류에 따라 2행 툴바가 바뀌고, 떠 있는 툴바의 삭제로 블록이 빠진다", () => {
    render(<PostEditor />);
    fireEvent.click(docButton("소스코드 추가"));
    expect(document.querySelector(".pe-prop-toolbar")?.className).toContain("is-code");
    fireEvent.click(within(document.querySelector(".pe-context-toolbar") as HTMLElement).getByRole("button", { name: "삭제" }));
    expect(blocks()).toEqual(["text"]);
  });

  it("인용구 ▾는 6개, 구분선 ▾는 8개 모양을 보여 주고 고르면 그 모양으로 들어간다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: "인용구 선택" }));
    expect(screen.getAllByRole("option")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "구분선 선택" }));
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(8);
    fireEvent.click(options[3]);
    expect(document.querySelector(".pe-divider")?.className).toContain("is-line3");
  });

  it("발행을 누르면 설정 창이 열리고 공개 설정은 '비공개'로 시작한다(새 글 기본값)", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: /발행/ }));
    const layer = screen.getByRole("dialog", { name: "발행 설정" });
    expect((within(layer).getByLabelText("비공개") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(layer).getByRole("button", { name: /주제 선택 안 함/ }));
    expect(screen.getByRole("dialog", { name: "주제 설정" })).toBeTruthy();
  });

  it("발행하면 글 보기 화면이 되고(제목·작성자·비공개·태그·블록), 수정하기로 쓰던 내용 그대로 돌아온다", () => {
    render(<PostEditor author="테스트" />);
    fireEvent.change(screen.getByRole("textbox", { name: "제목" }), { target: { value: "첫 글" } });
    fireEvent.click(docButton("인용구 추가"));
    fireEvent.click(screen.getByRole("button", { name: /발행/ }));
    const layer = screen.getByRole("dialog", { name: "발행 설정" });
    fireEvent.change(within(layer).getByLabelText("태그"), { target: { value: "#여행, 제주 #여행" } });
    fireEvent.click(within(layer).getByRole("button", { name: "발행" }));
    const post = screen.getByRole("article", { name: "발행한 글" });
    expect(within(post).getByRole("heading", { level: 1 }).textContent).toBe("첫 글");
    expect(post.textContent).toContain("테스트");
    expect(post.textContent).toContain("비공개");
    expect(within(post).getByRole("list", { name: "태그" }).textContent).toBe("#여행#제주");
    expect(post.querySelector(".pe-quote")).toBeTruthy();
    expect(post.querySelector("[contenteditable]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "수정하기" }));
    expect((screen.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value).toBe("첫 글");
    expect(blocks()).toEqual(["text", "quotation"]);
  });

  it("서버가 필요한 저장 버튼은 화면을 바꾸지 않고 연결 전이라는 안내만 한다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(screen.getByRole("status").textContent).toContain("button_action.md");
    expect(blocks()).toEqual(["text"]);
  });

  it("서체 목록은 각 글꼴 모양으로 보이고, 고르면 본문과 제목에 그 글꼴이 적용된다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("textbox", { name: "본문" }));
    fireEvent.click(screen.getByRole("button", { name: /프리텐다드/ }));
    const option = screen.getByRole("option", { name: "다시시작해" });
    expect(option.style.fontFamily).toBe("var(--pe-font-dasi)");
    fireEvent.click(option);
    expect((document.querySelector(".pe-text") as HTMLElement).style.fontFamily).toBe("var(--pe-font-dasi)");
    fireEvent.focus(screen.getByRole("textbox", { name: "제목" }));
    fireEvent.click(screen.getByRole("button", { name: /프리텐다드/ }));
    fireEvent.click(screen.getByRole("option", { name: "마루부리" }));
    expect((screen.getByRole("textbox", { name: "제목" }) as HTMLElement).style.fontFamily).toBe("var(--pe-font-maruburi)");
  });

  it("Esc는 열린 창을 닫는다", () => {
    render(<PostEditor />);
    fireEvent.click(docButton("파일 추가"));
    expect(screen.getByRole("dialog", { name: "파일 불러오기" })).toBeTruthy();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(screen.queryByRole("dialog", { name: "파일 불러오기" })).toBeNull();
  });


  it("저장 옆 테마 버튼은 화면 테마를 바꾼다(블로그 화면과 같은 설정, 계정 저장은 백엔드 연결 후)", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: "다크 테마로 바꾸기" }));
    expect(screen.getByRole("button", { name: "라이트 테마로 바꾸기" })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("보기 버튼은 PC → 모바일 → 태블릿 → PC 순으로 바뀐다", () => {
    render(<PostEditor />);
    const root = document.querySelector(".pe") as HTMLElement;
    for (const [label, view] of [["PC 화면", "mobile"], ["모바일 화면", "tablet"], ["테블릿 화면", "pc"]]) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(root.dataset.view).toBe(view);
    }
  });
});

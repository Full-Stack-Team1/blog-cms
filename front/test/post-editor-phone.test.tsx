// @vitest-environment jsdom
// 글쓰기 화면 휴대폰 배치(네이버 블로그 앱 캡처): 위 [취소·카테고리·등록], 아래 도구 줄, ··· 판, 등록 시트.
// 휴대폰 판정(CSS --layout)은 jsdom에서 읽을 수 없어 훅을 휴대폰으로 고정한다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { render } from "./render";
import PostEditor from "../src/screens/post-editor";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => true }));
afterEach(cleanup);

describe("글쓰기 화면 — 휴대폰 배치", () => {
  it("PC 툴바 대신 위에 취소·카테고리·등록, 아래에 사진·글자·문단·더보기·저장이 있다", () => {
    render(<PostEditor />);
    expect(document.querySelector(".pe-doc-toolbar")).toBeNull();
    expect(screen.getByRole("link", { name: "취소" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /게시판/ })).toBeTruthy();
    for (const name of ["사진", "글자 서식", "문단 서식", "더보기", "저장", "등록"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(screen.getByRole("button", { name: /위치 추가/ })).toBeTruthy();
  });

  it("더보기 판에는 뺀 기능(수식·일정·동영상·스티커 등) 없이 도구와 맞춤법 검사가 있고, 누르면 블록이 들어간다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: "더보기" }));
    const panel = screen.getByRole("menu", { name: "더보기" });
    const names = within(panel).getAllByRole("menuitem").map((b) => b.textContent);
    expect(names).toEqual(["장소", "링크", "인용구", "구분선", "파일", "소스코드", "표", "마크다운", "맞춤법 검사"]);
    fireEvent.click(within(panel).getByRole("menuitem", { name: "표" }));
    expect(document.querySelectorAll(".pe-table td")).toHaveLength(9);
    expect(screen.queryByRole("menu", { name: "더보기" })).toBeNull();
  });

  it("등록은 발행 옵션 시트를 열고 공개 설정은 비공개로 시작하며, 글쓰기 설정은 하위 페이지로 열린다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    const sheet = screen.getByRole("dialog", { name: "발행 옵션" });
    expect(within(sheet).getByRole("radio", { name: "비공개" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(within(sheet).getByRole("button", { name: /글쓰기 설정/ }));
    expect(screen.getByRole("dialog", { name: "글쓰기 설정" })).toBeTruthy();
    expect((screen.getByRole("switch", { name: "댓글 허용" }) as HTMLInputElement).checked).toBe(true);
  });

  it("문단 판에서 정렬을 고르면 고른 블록의 정렬이 바뀐다", () => {
    render(<PostEditor />);
    fireEvent.click(screen.getByRole("textbox", { name: "본문" }).closest("section") as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "문단 서식" }));
    fireEvent.click(screen.getByRole("button", { name: "가운데 정렬" }));
    expect((screen.getByRole("textbox", { name: "본문" }) as HTMLElement).style.textAlign).toBe("center");
  });
});

// @vitest-environment jsdom
// 사용자 관리·쪽지(로컬 로그인 모드, 더미 사용자): 대상 역할 없이 유저 검색이 오른쪽 목록을 바로 바꾸고, 체크한 사람에게만 보낸다.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "./render";
import ModeratorMessagesPage from "../src/screens/operator/console/web/app/moderator/messages/page";
import ModeratorUserCreatePage from "../src/screens/operator/console/web/app/moderator/users/create/page";
import { loadUserNotes } from "../src/utils/admin-users";

afterEach(cleanup);

describe("쪽지", () => {
  it("구직자·구인자 대상 역할이 없고, 검색하면 오른쪽 목록이 바뀐다", async () => {
    render(<ModeratorMessagesPage />, "/moderator/messages");
    expect(screen.queryByText(/구직자|구인자|대상 역할/)).toBeNull();
    const list = screen.getByRole("region", { name: "유저 목록" });
    expect(await within(list).findByText("하나의 여행")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("닉네임·아이디·이메일"), { target: { value: "민" } });
    await waitFor(() => expect(within(list).queryByText("하나의 여행")).toBeNull());
    expect(within(list).getByText("민준개발")).toBeTruthy();
  });

  it("쪽지 생성으로 제목·내용을 적고, 체크한 사람에게만 발송한다", async () => {
    render(<ModeratorMessagesPage />, "/moderator/messages");
    const list = screen.getByRole("region", { name: "유저 목록" });
    await within(list).findByText("지호");
    const send = () => screen.getByRole("button", { name: /^발송/ }) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(screen.queryByPlaceholderText("쪽지 제목")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "쪽지 생성" }));
    fireEvent.change(screen.getByPlaceholderText("쪽지 제목"), { target: { value: "안내" } });
    fireEvent.change(screen.getByPlaceholderText("쪽지 내용"), { target: { value: "점검이 있어요" } });
    expect(send().disabled).toBe(true);
    fireEvent.click(within(list).getByRole("checkbox", { name: "지호 고르기" }));
    expect(send().textContent).toBe("발송 (1명)");
    fireEvent.click(send());
    expect(await screen.findByText("1명에게 쪽지를 보냈어요.")).toBeTruthy();
    const notes = await loadUserNotes("jiho");
    expect(notes.ok && notes.data.map((n) => n.title)).toEqual(["안내"]);
    const hana = await loadUserNotes("hana");
    expect(hana.ok && hana.data).toEqual([]);
  });
});

describe("계정 생성", () => {
  it("성별·직업·구인자 칸 없이 닉네임·아이디·이메일·비밀번호만, 틀리면 칸마다 알려 준다", () => {
    render(<ModeratorUserCreatePage />, "/moderator/users/create");
    expect(screen.queryByText(/성별|직업|구인자|생년월일/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "계정 만들기" }));
    expect(screen.getByText("닉네임은 2–10자로 적어 주세요.")).toBeTruthy();
    expect(screen.getByText("비밀번호는 8자 이상이어야 해요.")).toBeTruthy();
  });
});

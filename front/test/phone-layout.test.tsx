// @vitest-environment jsdom
// 휴대폰 폭을 알기 전에는 '모름'(null)이어야 한다. 예전에는 처음에 넓은 화면으로 가정해서 휴대폰에서 넓은 화면이 잠깐 보였다.
import { renderToString } from "react-dom/server";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePhoneLayout } from "@/hooks/use-phone-layout";

const phone = vi.hoisted(() => ({ on: true }));
vi.mock("@/ui/theme", () => ({ isPhone: () => phone.on }));

function Probe() {
  const layout = usePhoneLayout();
  return <p>{layout === null ? "모름" : layout ? "휴대폰" : "넓은 화면"}</p>;
}

describe("usePhoneLayout", () => {
  it("서버에서 그린 첫 화면은 폭을 모른다고 답하고 넓은 화면으로 가정하지 않는다", () => {
    expect(renderToString(<Probe />)).toContain("모름");
  });

  it("브라우저에 붙으면 휴대폰 폭을 바로 알려 준다", () => {
    phone.on = true;
    render(<Probe />);
    expect(screen.getByText("휴대폰")).toBeTruthy();
  });

  it("넓은 폭이면 넓은 화면이라고 알려 준다", () => {
    phone.on = false;
    render(<Probe />);
    expect(screen.getByText("넓은 화면")).toBeTruthy();
  });
});

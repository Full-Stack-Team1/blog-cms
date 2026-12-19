// @vitest-environment jsdom
// 핫토픽·이달의 블로그가 서버 값으로 바뀌었을 때: 핫토픽이 하나도 없어도 첫 화면이 그려지고, 이달의 블로그는 서버가 센 글 수·사진을 쓴다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { render } from "./render";
import { HOT_TOPICS, MONTHLY_BLOGS } from "../src/dummy/blog";
import { MONTHLY_INFO } from "../src/utils/server-data";
import BlogApp from "../src/screens/blog";

vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => false }));
afterEach(cleanup);

describe("서버 핫토픽·이달의 블로그", () => {
  it("핫토픽이 비어도 넓은 첫 화면은 오늘의 블로그만 두고 그려진다", () => {
    const saved = HOT_TOPICS.splice(0, HOT_TOPICS.length);
    try {
      render(<BlogApp slug={[]} category={null} />);
      expect(screen.queryByRole("region", { name: "핫토픽" })).toBeNull();
      expect(screen.getByRole("heading", { name: "이웃새글" })).toBeTruthy();
    } finally {
      HOT_TOPICS.push(...saved);
    }
  });

  it("이달의 블로그는 서버가 센 공개 글 수와 사진을 쓰고, 고른 블로그가 없으면 안내한다", () => {
    const id = MONTHLY_BLOGS[0];
    MONTHLY_INFO[id] = { postCount: 42, photos: [{ postId: "p-x", url: "/api/media/m-x" }], topPost: null };
    try {
      render(<BlogApp slug={["monthly"]} category={null} />);
      expect(screen.getByText(/글 42개/)).toBeTruthy();
      expect(document.querySelector('img[src="/api/media/m-x"]')).toBeTruthy();
    } finally {
      delete MONTHLY_INFO[id];
    }
    cleanup();
    const saved = MONTHLY_BLOGS.splice(0, MONTHLY_BLOGS.length);
    try {
      render(<BlogApp slug={["monthly"]} category={null} />);
      expect(screen.getByText("이번 달에 글을 올린 블로그가 아직 없어요.")).toBeTruthy();
    } finally {
      MONTHLY_BLOGS.push(...saved);
    }
  });
});

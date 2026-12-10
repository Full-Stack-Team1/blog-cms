// @vitest-environment jsdom
// 휴대폰 홈 맨 위 핫토픽(사용자 2026-12-07): 오늘의 블로그 같은 큰 사진 카드를 좌우로 넘기고, 누르면 그 글로 들어가며,
// 보고 있던 카드는 이 기록(history) 칸에 남아 뒤로 오면 같은 카드가 보인다.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HOT_TOPICS, POSTS } from "../src/dummy/blog";
import { blogHref } from "../src/utils/blog-routes";
import { hotTopicSlides } from "../src/screens/blog-feed/components/feed-hot-topic";
import BlogApp from "../src/screens/blog";

const phone = vi.hoisted(() => ({ on: true }));
vi.mock("@/hooks/use-phone-layout", () => ({ usePhoneLayout: () => phone.on }));
afterEach(() => { cleanup(); phone.on = true; });

const draw = (state?: unknown) =>
  render(<MemoryRouter initialEntries={[{ pathname: blogHref.feed, state }]}><BlogApp slug={[]} category={null} /></MemoryRouter>);

describe("휴대폰 홈 핫토픽", () => {
  it("모든 핫토픽의 공개 글이 주제 순서대로 한 줄 카드가 된다", () => {
    const slides = hotTopicSlides();
    const expected = HOT_TOPICS.flatMap(({ topic, postIds }) =>
      postIds.filter((id) => POSTS.find((p) => p.id === id)?.visibility === "public").map((id) => `${topic}:${id}`));
    expect(slides.map((s) => `${s.topic}:${s.post.id}`)).toEqual(expected);
    expect(slides.length).toBeGreaterThan(HOT_TOPICS.length);
  });

  it("피드 맨 위에 있고, 카드를 누르면 그 글 주소로 간다", () => {
    draw();
    const hot = screen.getByRole("region", { name: "핫토픽" });
    const feed = hot.parentElement!;
    expect(feed.querySelector(".bl-hot")).toBe(feed.querySelector(".bl-hot, .bl-feed-card"));
    const [first] = hotTopicSlides();
    const link = within(hot).getAllByRole("link")[0];
    expect(link.getAttribute("href")).toBe(blogHref.post(first.post.id));
    expect(link.textContent).toContain(`“${first.post.title}”`);
    expect(within(hot).getByRole("heading").textContent).toContain(first.topic);
  });

  it("점을 누르면 그 카드로 넘어가고 제목줄의 주제도 바뀐다", () => {
    draw();
    const hot = screen.getByRole("region", { name: "핫토픽" });
    const slides = hotTopicSlides();
    const last = slides.length - 1;
    fireEvent.click(within(hot).getByRole("tab", { name: `${last + 1}번째` }));
    expect(within(hot).getByRole("tab", { name: `${last + 1}번째` }).getAttribute("aria-selected")).toBe("true");
    expect(within(hot).getByRole("heading").textContent).toContain(slides[last].topic);
  });

  it("뒤로 와서 기록에 남은 카드가 있으면 그 카드부터 보인다", () => {
    draw({ hotTopic: 4 });
    const hot = screen.getByRole("region", { name: "핫토픽" });
    expect(within(hot).getByRole("tab", { name: "5번째" }).getAttribute("aria-selected")).toBe("true");
    expect(within(hot).getByRole("heading").textContent).toContain(hotTopicSlides()[4].topic);
  });

  it("넓은 화면 홈에는 이 띠가 없다(포털의 핫토픽을 쓴다)", () => {
    phone.on = false;
    draw();
    expect(document.querySelector(".bl-hot")).toBeNull();
  });
});

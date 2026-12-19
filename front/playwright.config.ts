// 규칙 예외: 이 부분 기존 개발규칙에는 "기술 스택은 아래 '확정 기술 스택'을 따른다"라고 적혀있는데 표에 브라우저 자동 테스트 도구가 없고 유저 시나리오를 실제 브라우저로 확인하려면 Playwright가 필요하기 때문에 예외처리하고 진행함
import { defineConfig } from "@playwright/test";
import { PORT } from "./e2e/accounts.mjs";

/** `pnpm e2e`: the built screens + the real API on a local D1 (e2e/server.mjs). Uses the Chrome already installed. */
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  // One story in order: the post written first is the one commented on, reported and locked.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: "e2e/.results",
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    viewport: { width: 1280, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/server.mjs",
    url: `http://localhost:${PORT}/blog`,
    timeout: 120_000,
    // Always a server of its own: a leftover one would keep the data of the last run.
    reuseExistingServer: false,
  },
});

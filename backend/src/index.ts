// API 시작 파일: Express 앱을 Cloudflare Workers에서 실행한다.
// cloudflare:node의 httpServerHandler가 Workers 요청을 app.listen()한 포트로 넘겨 준다.
import { httpServerHandler } from "cloudflare:node";
import { app } from "./app";
import { handleUpload, isUploadPath } from "./routes/media-upload";
import { scheduled } from "./scheduled";
import { homePageHtml, postPageHtml, robots, sitemap } from "./routes/seo";
import { postKey } from "./routes/seo-schema";
import { DM_SOCKET_PATH, handleDmSocket } from "./realtime/socket";

// 1:1 대화 실시간: one Durable Object per member (UserHub, WebSocket Hibernation). Bound as USER_HUB in /wrangler.jsonc.
export { UserHub } from "./realtime/user-hub";

const PORT = 8080;

app.listen(PORT);

const http = httpServerHandler({ port: PORT });

// HTTP requests go to Express; Cron Triggers (/wrangler.jsonc "triggers") go to scheduled.ts.
// Photo and file uploads (#125, #149) are the paths read before Express: Express spent 150–440ms CPU on a 10MB body,
// past the free plan's 10ms, so routes/media-upload.ts reads the Workers Request natively (팀장님 2026-12-07).
export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && isUploadPath(pathname)) return handleUpload(request, pathname);
    // The 1:1 대화 WebSocket is also read before Express: Express cannot hand a socket to a Durable Object.
    if (request.method === "GET" && pathname === DM_SOCKET_PATH) return handleDmSocket(request);
    // 검색·공유 (명세 (3)-필수2): these are not /api/*, so /wrangler.jsonc "run_worker_first" sends them here before the screen's files.
    if (request.method === "GET") {
      if (pathname === "/sitemap.xml") return sitemap(request);
      if (pathname === "/robots.txt") return robots(request);
      if (pathname === "/" || pathname === "/blog") return homePageHtml(request);
      const key = postKey(pathname);
      if (key) return postPageHtml(request, key);
      if (pathname.startsWith("/blog/p/")) return env.ASSETS.fetch(request);
    }
    return http.fetch!(request, env, ctx);
  },
  scheduled,
} satisfies ExportedHandler<Env>;

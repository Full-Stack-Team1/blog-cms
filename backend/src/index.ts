// API 시작 파일: Express 앱을 Cloudflare Workers에서 실행한다.
// cloudflare:node의 httpServerHandler가 Workers 요청을 app.listen()한 포트로 넘겨 준다.
import { httpServerHandler } from "cloudflare:node";
import { app } from "./app";
import { handleUpload, isUploadPath } from "./routes/media-upload";
import { scheduled } from "./scheduled";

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
    return http.fetch!(request, env, ctx);
  },
  scheduled,
} satisfies ExportedHandler<Env>;

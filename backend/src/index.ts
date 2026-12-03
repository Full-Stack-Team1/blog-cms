// API 시작 파일: Express 앱을 Cloudflare Workers에서 실행한다.
// cloudflare:node의 httpServerHandler가 Workers 요청을 app.listen()한 포트로 넘겨 준다.
import { httpServerHandler } from "cloudflare:node";
import { app } from "./app";
import { scheduled } from "./scheduled";

const PORT = 8080;

app.listen(PORT);

const http = httpServerHandler({ port: PORT });

// HTTP requests go to Express; Cron Triggers (/wrangler.jsonc "triggers") go to scheduled.ts.
export default { fetch: http.fetch, scheduled } satisfies ExportedHandler;

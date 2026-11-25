// Express 앱. 각 영역의 라우터는 "영역별 라우터" 자리에 연결한다(예: app.use("/api/posts", postsRouter)).
// 요청 입구 순서(front/button_action.md 0절): 같은 출처 확인(403) → 로그인(401) → 요청 수 제한(429) → 처리
import express from "express";
import { apiNotFound, errorHandler } from "./http/error-handler";
import { rateLimit } from "./http/rate-limit";
import { sameOrigin } from "./http/same-origin";
import { healthRouter } from "./routes/health";
import { neighborGroupsRouter } from "./routes/neighbor-groups";
import { neighborsRouter } from "./routes/neighbors";

export const app = express();

app.use("/api", sameOrigin);
// 로그인 미들웨어(feat/backend-auth-*)는 여기, sameOrigin과 rateLimit 사이에 넣는다.
app.use("/api", rateLimit);
app.use(express.json({ limit: "1mb" }));

// 영역별 라우터
app.use("/api/health", healthRouter);
app.use("/api/neighbors", neighborsRouter);
app.use("/api/neighbor-groups", neighborGroupsRouter);

app.use("/api", apiNotFound);
app.use(errorHandler);

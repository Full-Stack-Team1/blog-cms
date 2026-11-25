// Express 앱. 각 영역의 라우터는 여기에 연결한다(예: app.use("/api/posts", postsRouter)).
import express from "express";
import { healthRouter } from "./routes/health";

export const app = express();

app.use(express.json({ limit: "1mb" }));

app.use("/api/health", healthRouter);

// 없는 API 주소
app.use("/api", (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "없는 API 주소입니다." } });
});

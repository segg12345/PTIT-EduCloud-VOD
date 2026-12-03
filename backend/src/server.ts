import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { initDatabase } from "./db/database";
import { ensureBucketsExist } from "./services/s3.service";
import { authRouter } from "./routes/auth.routes";
import { coursesRouter } from "./routes/courses.routes";
import { videosRouter } from "./routes/videos.routes";
import { adminRouter } from "./routes/admin.routes";
import { startTranscodeWorkerLoop } from "./worker/transcoder.worker";

const app = express();

app.use(
  cors({
    origin: "*",
    exposedHeaders: ["X-Upstream-Server", "X-Instance-Id", "X-Cache-Status", "X-Storage-Node"],
  })
);
app.use(express.json({ limit: "10mb" }));

// Dinh kem header dinh danh Backend Replica phuc vu minh chung Load Balancing (Cau 2)
app.use((_req, res, next) => {
  res.setHeader("X-Instance-Id", env.instanceId);
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "UP",
    instanceId: env.instanceId,
    port: env.port,
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/courses", coursesRouter);
app.use("/api/videos", videosRouter);
app.use("/api/admin", adminRouter);

async function bootstrap(): Promise<void> {
  initDatabase();
  try {
    await ensureBucketsExist();
  } catch (err) {
    console.warn("[S3 Init Warning] MinIO may still be starting:", err);
  }

  app.listen(env.port, "0.0.0.0", () => {
    console.log(
      `[EduCloud Backend] Instance "${env.instanceId}" listening on http://127.0.0.1:${env.port}`
    );
  });

  if (env.enableEmbeddedWorker) {
    startTranscodeWorkerLoop(2500);
  }
}

void bootstrap();

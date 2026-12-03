import { initDatabase } from "./db/database";
import { ensureBucketsExist } from "./services/s3.service";
import { startTranscodeWorkerLoop } from "./worker/transcoder.worker";

async function main(): Promise<void> {
  initDatabase();
  await ensureBucketsExist();
  console.log("[Standalone FFmpeg Worker] Started dedicated HLS AES-128 Transcoder.");
  startTranscodeWorkerLoop(2000);
}

void main();

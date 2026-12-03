import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { db, logSystemEvent } from "../db/database";
import { env } from "../config/env";
import { generateHlsAes128Secrets } from "../utils/crypto";
import {
  primaryS3,
  downloadS3ObjectToFile,
  uploadDirectoryToS3,
  replicateVideoHlsToBackup,
} from "../services/s3.service";

interface MediaProbeInfo {
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
}

interface RenditionProfile {
  name: string;
  width: number;
  height: number;
  videoBitrate: string;
  maxrate: string;
  bufsize: string;
  bandwidth: number;
}

function runProcess(cmd: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.slice(-600)}`));
    });
  });
}

async function probeVideo(filePath: string): Promise<MediaProbeInfo> {
  try {
    const { stdout } = await runProcess("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,width,height",
      "-of",
      "json",
      filePath,
    ]);
    const parsed = JSON.parse(stdout);
    const streams: Array<Record<string, unknown>> = parsed.streams || [];
    const videoStream = streams.find((s) => s.codec_type === "video") || {};
    const hasAudio = streams.some((s) => s.codec_type === "audio");
    const durationSec = Number(parsed.format?.duration || 0);
    return {
      width: Number(videoStream.width || 1280),
      height: Number(videoStream.height || 720),
      durationSec: Number.isFinite(durationSec) ? durationSec : 0,
      hasAudio,
    };
  } catch {
    return { width: 1280, height: 720, durationSec: 0, hasAudio: false };
  }
}

function updateVideoProgress(videoId: string, progress: number, status = "PROCESSING"): void {
  db.prepare(
    "UPDATE videos SET status = ?, progress_percent = ?, updated_at = ? WHERE id = ?"
  ).run(status, Math.min(99, Math.max(0, Math.round(progress))), new Date().toISOString(), videoId);
}

export async function processSingleVideoJob(videoId: string): Promise<void> {
  const video = db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as
    | Record<string, unknown>
    | undefined;
  if (!video) return;

  const workDir = path.join(env.tmpTranscodeDir, videoId);
  const inputFilePath = path.join(workDir, "source.mp4");
  const outputHlsDir = path.join(workDir, "hls_out");

  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(outputHlsDir, { recursive: true });

  try {
    updateVideoProgress(videoId, 5, "PROCESSING");
    logSystemEvent(
      "TRANSCODE_START",
      "INFO",
      "ffmpeg-worker",
      `Bắt đầu tải video gốc "${video.title}" từ bucket ${video.raw_bucket}.`,
      { videoId }
    );

    // 1. Tai video goc tu MinIO bucket raw-videos
    await downloadS3ObjectToFile(
      primaryS3,
      String(video.raw_bucket),
      String(video.raw_key),
      inputFilePath
    );
    const stat = fs.statSync(inputFilePath);
    updateVideoProgress(videoId, 18);

    // 2. Doc thong so ky thuat bang ffprobe
    const meta = await probeVideo(inputFilePath);

    // 3. Trich xuat anh Thumbnail dai dien
    const seekSec = meta.durationSec > 4 ? Math.min(3, meta.durationSec * 0.15) : 0.5;
    const thumbLocalPath = path.join(outputHlsDir, "thumbnail.jpg");
    await runProcess("ffmpeg", [
      "-y",
      "-ss",
      seekSec.toFixed(2),
      "-i",
      inputFilePath,
      "-frames:v",
      "1",
      "-vf",
      "scale=960:-2",
      "-q:v",
      "3",
      thumbLocalPath,
    ]);
    updateVideoProgress(videoId, 28);

    // 4. Sinh khoa AES-128 & IV (Envelope Encryption)
    const { rawKey, wrappedKey, hlsIvHex } = generateHlsAes128Secrets();
    const keyFileLocal = path.join(workDir, "enc.key");
    const keyInfoLocal = path.join(workDir, "enc.keyinfo");
    fs.writeFileSync(keyFileLocal, rawKey);

    // Luu y quan trong tren Windows: File keyinfo bat buoc dung dau '/' va xuong dong LF (\n)
    const keyUri = `${env.keyApiBaseUrl.replace(/\/$/, "")}/${videoId}/key`;
    const keyInfoContent = [
      keyUri,
      keyFileLocal.replace(/\\/g, "/"),
      hlsIvHex,
    ].join("\n");
    fs.writeFileSync(keyInfoLocal, keyInfoContent, { encoding: "utf8" });

    // 5. Xac dinh cac muc chat luong Adaptive Bitrate (ABR)
    const profiles: RenditionProfile[] = [
      {
        name: "360p",
        width: 640,
        height: 360,
        videoBitrate: "750k",
        maxrate: "850k",
        bufsize: "1500k",
        bandwidth: 890000,
      },
      {
        name: "720p",
        width: 1280,
        height: 720,
        videoBitrate: "2200k",
        maxrate: "2500k",
        bufsize: "4400k",
        bandwidth: 2650000,
      },
    ];

    if (meta.height >= 1000) {
      profiles.push({
        name: "1080p",
        width: 1920,
        height: 1080,
        videoBitrate: "4200k",
        maxrate: "4600k",
        bufsize: "8400k",
        bandwidth: 4850000,
      });
    }

    // 6. Chay FFmpeg nen tung do phan giai va ma hoa AES-128 tung segment .ts
    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      const variantDir = path.join(outputHlsDir, p.name);
      fs.mkdirSync(variantDir, { recursive: true });

      const playlistPath = path.join(variantDir, "index.m3u8").replace(/\\/g, "/");
      const segmentPattern = path.join(variantDir, "seg_%03d.ts").replace(/\\/g, "/");

      const ffmpegArgs: string[] = ["-y", "-i", inputFilePath];
      if (!meta.hasAudio) {
        // Neu video quay man hinh khong co am thanh -> sinh kenh am thanh tinh lang de tuong thich moi trinh phat HLS
        ffmpegArgs.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
      }

      ffmpegArgs.push(
        "-vf",
        `scale=w=${p.width}:h=${p.height}:force_original_aspect_ratio=decrease,pad=${p.width}:${p.height}:(ow-iw)/2:(oh-ih)/2`,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-profile:v",
        "main",
        "-crf",
        "22",
        "-g",
        "48",
        "-keyint_min",
        "48",
        "-sc_threshold",
        "0",
        "-b:v",
        p.videoBitrate,
        "-maxrate",
        p.maxrate,
        "-bufsize",
        p.bufsize,
        "-c:a",
        "aac",
        "-ar",
        "44100",
        "-b:a",
        "128k",
        "-shortest",
        "-hls_time",
        "4",
        "-hls_playlist_type",
        "vod",
        "-hls_flags",
        "independent_segments",
        "-hls_key_info_file",
        keyInfoLocal.replace(/\\/g, "/"),
        "-hls_segment_filename",
        segmentPattern,
        playlistPath
      );

      await runProcess("ffmpeg", ffmpegArgs);
      const pct = 30 + Math.round(((i + 1) / profiles.length) * 48);
      updateVideoProgress(videoId, pct);
    }

    // 7. Tao Master Playlist (master.m3u8) cho Adaptive Bitrate Streaming
    const masterLines = ["#EXTM3U", "#EXT-X-VERSION:3", ""];
    for (const p of profiles) {
      masterLines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${p.bandwidth},RESOLUTION=${p.width}x${p.height},NAME="${p.name}"`
      );
      masterLines.push(`${p.name}/index.m3u8`);
    }
    fs.writeFileSync(path.join(outputHlsDir, "master.m3u8"), masterLines.join("\n") + "\n", "utf8");

    // 8. Day toan bo output HLS + Thumbnail len bucket hls-videos cua Cum MinIO Chinh
    updateVideoProgress(videoId, 85);
    const uploadedFiles = await uploadDirectoryToS3(
      primaryS3,
      env.hlsBucket,
      videoId,
      outputHlsDir
    );

    // 9. Tu dong sao luu cheo sang Node MinIO Backup DR (Cau 2 - Sao luu du lieu)
    let mirrored = 0;
    if (env.autoMirrorToBackup) {
      try {
        await replicateVideoHlsToBackup(videoId);
        mirrored = 1;
      } catch (mirrorErr) {
        console.warn("[Worker] Auto-mirror warning:", mirrorErr);
      }
    }

    // 10. Luu metadata & khoa AES da boc ma hoa vao Database, chuyen trang thai READY
    const resolutionNames = profiles.map((p) => p.name);
    db.prepare(`
      UPDATE videos
      SET status = 'READY',
          progress_percent = 100,
          hls_master_key = ?,
          thumbnail_key = ?,
          duration_sec = ?,
          file_size_bytes = ?,
          width = ?,
          height = ?,
          resolutions_json = ?,
          aes_key_wrapped = ?,
          aes_iv_hex = ?,
          mirrored_to_backup = ?,
          error_message = NULL,
          updated_at = ?
      WHERE id = ?
    `).run(
      `${videoId}/master.m3u8`,
      `${videoId}/thumbnail.jpg`,
      meta.durationSec,
      stat.size,
      meta.width,
      meta.height,
      JSON.stringify(resolutionNames),
      wrappedKey,
      hlsIvHex,
      mirrored,
      new Date().toISOString(),
      videoId
    );

    logSystemEvent(
      "TRANSCODE_SUCCESS",
      "SUCCESS",
      "ffmpeg-worker",
      `Hoàn tất nén ABR HLS (${resolutionNames.join("/")}) + mã hóa AES-128 cho "${video.title}" (${uploadedFiles} files, DR Mirror: ${mirrored ? "YES" : "NO"}).`,
      { videoId, resolutions: resolutionNames, uploadedFiles, mirrored }
    );
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[Worker Error] Video ${videoId}:`, errMsg);
    db.prepare(`
      UPDATE videos
      SET status = 'FAILED', error_message = ?, updated_at = ?
      WHERE id = ?
    `).run(errMsg.slice(0, 500), new Date().toISOString(), videoId);

    logSystemEvent(
      "TRANSCODE_FAILED",
      "ERROR",
      "ffmpeg-worker",
      `Lỗi xử lý video "${video.title}": ${errMsg.slice(0, 200)}`,
      { videoId }
    );
  } finally {
    // Xoa sach file tam & khoa AES dang ro tren o cung cuc bo de bao mat tuyet doi
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

let isPolling = false;
let workerTimer: NodeJS.Timeout | null = null;

export function startTranscodeWorkerLoop(pollIntervalMs = 2500): void {
  if (workerTimer) return;
  console.log(`[FFmpeg Worker] Listening for QUEUED video jobs every ${pollIntervalMs}ms...`);

  const tick = async () => {
    if (isPolling) return;
    isPolling = true;
    try {
      // Claim atomic job bang SQLite transaction de tranh 2 worker trung nhau
      let claimedId: string | null = null;
      db.exec("BEGIN IMMEDIATE");
      try {
        const nextJob = db
          .prepare(
            "SELECT id FROM videos WHERE status = 'QUEUED' ORDER BY created_at ASC LIMIT 1"
          )
          .get() as { id: string } | undefined;

        if (nextJob) {
          db.prepare(
            "UPDATE videos SET status = 'PROCESSING', progress_percent = 2, updated_at = ? WHERE id = ?"
          ).run(new Date().toISOString(), nextJob.id);
          claimedId = nextJob.id;
        }
        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        throw txErr;
      }

      if (claimedId) {
        await processSingleVideoJob(claimedId);
      }
    } catch (err) {
      console.error("[Worker Poll Error]", err);
    } finally {
      isPolling = false;
    }
  };

  workerTimer = setInterval(tick, pollIntervalMs);
  void tick();
}

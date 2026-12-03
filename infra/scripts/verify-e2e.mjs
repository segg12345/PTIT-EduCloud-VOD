/**
 * ============================================================================
 * KIEM THU TU DONG END-TO-END & DO LUONG THUC NGHIEM (PHUC VU BAO CAO CAU 1 & 2)
 * Kiem tra toan bo 6 hang muc:
 *  1. Nginx Edge Gateway & Load Balancing giua api-node-1 (:4001) va api-node-2 (:4002)
 *  2. Dang nhap RBAC & Xin AWS S3 SigV4 Presigned PUT URL
 *  3. Upload MP4 truc tiep len MinIO (:9000) & Cho FFmpeg Worker nen ABR (360p/720p/1080p)
 *  4. Kiem chung Ma hoa HLS AES-128: Segment .ts bi khoa, giai ma thanh cong ra MPEG-TS (0x47)
 *  5. Kiem chung Nginx Edge Proxy Cache: Lan 1 X-Cache-Status=MISS -> Lan 2 X-Cache-Status=HIT
 *  6. Kiem chung Sao luu Toan phan (Backup) & Khoi phuc Tham hoa (DR Restore + Do RTO)
 * ============================================================================
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";

const GATEWAY = "http://127.0.0.1:8080";

function assert(cond, msg) {
  if (!cond) {
    console.error(`\n[FAILED] ${msg}`);
    process.exit(1);
  }
}

function synthShortMp4(outPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const ff = spawn(
      "ffmpeg",
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=1920x1080:rate=24:duration=8",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=44100:duration=8",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        outPath,
      ],
      { windowsHide: true }
    );
    ff.on("error", reject);
    ff.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}`))));
  });
}

async function main() {
  console.log("======================================================================");
  console.log(" BAT DAU KIEM THU END-TO-END HE THONG PTIT EDUCLOUD VOD (MINIO + HLS)");
  console.log("======================================================================\n");

  // 1. Kiem tra Nginx Gateway & Load Balancing
  const gwRes = await fetch(`${GATEWAY}/gateway-health`);
  assert(gwRes.ok, "Nginx Edge Gateway (:8080) khong phan hoi!");
  console.log("[PASS 1/6] Nginx Edge Gateway (:8080) dang hoat dong tot.");

  const seenNodes = new Set();
  for (let i = 0; i < 8; i++) {
    const r = await fetch(`${GATEWAY}/api/health?i=${i}`);
    const body = await r.json();
    seenNodes.add(`${body.instanceId}:${body.port}`);
  }
  console.log(`  -> Phan phoi Load Balancing qua cac Backend Replicas: ${[...seenNodes].join(", ")}`);
  assert(seenNodes.size >= 2, "Can bang tai Nginx chua phan phoi du cho ca 2 Backend Replicas!");

  // 2. Dang nhap Giang vien & Sinh vien
  const teacherLogin = await (
    await fetch(`${GATEWAY}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "giangvien@ptit.edu.vn", password: "Teacher@123" }),
    })
  ).json();
  assert(Boolean(teacherLogin.token), "Dang nhap Giang vien that bai!");

  const studentLogin = await (
    await fetch(`${GATEWAY}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sinhvien@ptit.edu.vn", password: "Student@123" }),
    })
  ).json();
  assert(Boolean(studentLogin.token), "Dang nhap Sinh vien that bai!");
  console.log("[PASS 2/6] Xac thuc JWT & RBAC (Giang vien / Sinh vien) thanh cong.");

  // 3. Tao MP4 1080p, Xin Presigned PUT URL & Upload thang len MinIO
  const tmpMp4 = path.resolve(".tmp/e2e-lecture-1080p.mp4");
  await synthShortMp4(tmpMp4);
  const mp4Buffer = fs.readFileSync(tmpMp4);

  const initRes = await (
    await fetch(`${GATEWAY}/api/videos/init-upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${teacherLogin.token}`,
      },
      body: JSON.stringify({
        title: "Bài giảng Kiểm thử Tự động: Lưu trữ Phân tán MinIO & Bảo mật HLS AES-128",
        filename: "lecture-cloud-1080p.mp4",
        contentType: "video/mp4",
        fileSizeBytes: mp4Buffer.length,
        courseId: "crs-cloud-computing",
      }),
    })
  ).json();
  assert(Boolean(initRes.uploadUrl && initRes.videoId), "Khong tao duoc Presigned PUT URL!");

  const s3PutStart = Date.now();
  const s3PutRes = await fetch(initRes.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4" },
    body: mp4Buffer,
  });
  const s3PutMs = Date.now() - s3PutStart;
  assert(s3PutRes.ok, `Upload PUT truc tiep len MinIO that bai (${s3PutRes.status})`);
  fs.rmSync(tmpMp4, { force: true });

  await fetch(`${GATEWAY}/api/videos/${initRes.videoId}/complete-upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${teacherLogin.token}` },
  });
  console.log(
    `[PASS 3/6] Upload truc tiep MP4 (${(mp4Buffer.length / 1024).toFixed(1)} KB) len MinIO bang Presigned URL trong ${s3PutMs}ms.`
  );

  // Cho FFmpeg Worker xu ly xong
  const transcodeStart = Date.now();
  let statusObj = null;
  for (let attempt = 0; attempt < 45; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    statusObj = await (
      await fetch(`${GATEWAY}/api/videos/${initRes.videoId}/status`, {
        headers: { Authorization: `Bearer ${teacherLogin.token}` },
      })
    ).json();
    process.stdout.write(`  -> Trang thai Worker: ${statusObj.status} (${statusObj.progress_percent}%)\r`);
    if (statusObj.status === "READY" || statusObj.status === "FAILED") break;
  }
  console.log("");
  assert(
    statusObj?.status === "READY",
    `Transcode that bai hoac timeout: ${JSON.stringify(statusObj)}`
  );
  const transcodeMs = Date.now() - transcodeStart;
  console.log(
    `[PASS 4/6] FFmpeg Worker hoan tat nen ABR (${statusObj.resolutions.join("/")}) + AES-128 sau ${transcodeMs}ms.`
  );

  // 4. Kiem tra Nginx Edge Cache (MISS -> HIT) & Ma hoa AES-128 thuc su
  const variantPlaylistUrl = `${GATEWAY}/hls/${initRes.videoId}/720p/index.m3u8`;
  const m3u8Text = await (await fetch(variantPlaylistUrl)).text();
  assert(m3u8Text.includes("#EXT-X-KEY:METHOD=AES-128"), "Playlist khong chua the ma hoa #EXT-X-KEY!");

  const ivMatch = m3u8Text.match(/IV=0x([0-9a-fA-F]{32})/);
  const segMatch = m3u8Text.match(/(seg_\d+\.ts)/);
  assert(Boolean(ivMatch && segMatch), "Khong doc duoc IV hoac ten segment .ts tu playlist!");

  const segUrl = `${GATEWAY}/hls/${initRes.videoId}/720p/${segMatch[1]}`;

  const t1 = performance.now();
  const segRes1 = await fetch(segUrl);
  const segBuf = Buffer.from(await segRes1.arrayBuffer());
  const missMs = (performance.now() - t1).toFixed(2);
  const cacheHeader1 = segRes1.headers.get("x-cache-status");

  const t2 = performance.now();
  const segRes2 = await fetch(segUrl);
  await segRes2.arrayBuffer();
  const hitMs = (performance.now() - t2).toFixed(2);
  const cacheHeader2 = segRes2.headers.get("x-cache-status");

  console.log(
    `[PASS 5/6] Nginx Edge CDN Cache hoat dong chinh xac: Lan 1 = ${cacheHeader1} (${missMs}ms) -> Lan 2 = ${cacheHeader2} (${hitMs}ms).`
  );
  assert(cacheHeader2 === "HIT", `Ky vong X-Cache-Status=HIT o lan tai thu 2, nhung nhan ${cacheHeader2}`);

  // Kiem chung Bao mat Key Server & Giai ma AES-128-CBC thuc te
  const unauthKeyRes = await fetch(`${GATEWAY}/api/videos/${initRes.videoId}/key`);
  assert(unauthKeyRes.status === 401, "Loi bao mat: Nguoi chua dang nhap van lay duoc khoa!");

  const authKeyRes = await fetch(`${GATEWAY}/api/videos/${initRes.videoId}/key`, {
    headers: { Authorization: `Bearer ${studentLogin.token}` },
  });
  assert(authKeyRes.status === 200, `Sinh vien hop le khong lay duoc khoa (${authKeyRes.status})`);
  const aesKey = Buffer.from(await authKeyRes.arrayBuffer());
  assert(aesKey.length === 16, `Khoa AES-128 phai dung 16 bytes, nhan duoc ${aesKey.length}`);

  const ivBuf = Buffer.from(ivMatch[1], "hex");
  const decipher = crypto.createDecipheriv("aes-128-cbc", aesKey, ivBuf);
  const decryptedTs = Buffer.concat([decipher.update(segBuf), decipher.final()]);
  assert(
    decryptedTs[0] === 0x47,
    `Byte dau tien sau khi giai ma phai la MPEG-TS Sync Byte (0x47), nhan 0x${decryptedTs[0].toString(16)}`
  );
  console.log(
    `  -> Kiem chung Mat ma hoc: Khong Token -> HTTP 401 | Co Token -> Nhan 16-byte Key, giai ma thanh cong segment .ts (MPEG-TS Sync Byte = 0x47)!`
  );

  // 6. Kiem chung Phan quyen cung RBAC Admin & Sao luu / Khoi phuc Tham hoa (DR Restore)
  const teacherForbiddenAdmin = await fetch(`${GATEWAY}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${teacherLogin.token}` },
  });
  assert(
    teacherForbiddenAdmin.status === 403,
    `Giang vien phai bi chan 403 tren /api/admin/*, nhung nhan ${teacherForbiddenAdmin.status}`
  );

  const adminLogin = await (
    await fetch(`${GATEWAY}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@ptit.edu.vn", password: "Admin@123" }),
    })
  ).json();
  assert(Boolean(adminLogin.token), "Dang nhap Admin that bai!");

  const backupRes = await (
    await fetch(`${GATEWAY}/api/admin/backup/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    })
  ).json();
  assert(backupRes.success === true, "Sao luu toan he thong that bai!");

  const restoreRes = await (
    await fetch(`${GATEWAY}/api/admin/dr/restore-hls`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    })
  ).json();
  assert(restoreRes.success === true, "Khoi phuc DR that bai!");

  console.log(
    `[PASS 6/6] Sao luu (${backupRes.durationMs}ms, ${backupRes.syncedObjects} objects) & Khoi phuc DR (RTO = ${restoreRes.rtoMs}ms, phuc hoi ${restoreRes.restoredObjects} objects) thanh cong!`
  );

  console.log("\n======================================================================");
  console.log(" TAT CA 6 HANG MUC KIEM THU END-TO-END DEU DAT 100%!");
  console.log("======================================================================");
}

main().catch((err) => {
  console.error("\n[E2E ERROR]", err);
  process.exit(1);
});

import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import { Readable } from "stream";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  ListObjectsV2CommandOutput,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env";

/**
 * Su dung chinh thuc bo AWS SDK v3 (@aws-sdk/client-s3) tro vao MinIO.
 * Chung minh tinh tuong thich 100% giao thuc S3 (Cloud-Agnostic):
 * Chi can doi S3_ENDPOINT sang AWS S3 that la chay ma khong sua 1 dong code logic.
 */
export const primaryS3 = new S3Client({
  region: env.s3Region,
  endpoint: env.s3Endpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.s3AccessKey,
    secretAccessKey: env.s3SecretKey,
  },
});

// Client dung endpoint cong khai (localhost:9000) de ky chu ky AWS SigV4 khop voi Host header cua trinh duyet
export const publicSignerS3 = new S3Client({
  region: env.s3Region,
  endpoint: env.s3PublicEndpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.s3AccessKey,
    secretAccessKey: env.s3SecretKey,
  },
});

// Client ket noi sang Node MinIO Backup doc lap phuc vu Sao luu & Khoi phuc tham hoa (Cau 2)
export const backupS3 = new S3Client({
  region: env.s3Region,
  endpoint: env.s3BackupEndpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.s3BackupAccessKey,
    secretAccessKey: env.s3BackupSecretKey,
  },
});

export async function ensureBucketsExist(): Promise<void> {
  const buckets = [env.rawBucket, env.hlsBucket, env.backupBucket];
  for (const bucket of buckets) {
    try {
      await primaryS3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await primaryS3.send(new CreateBucketCommand({ Bucket: bucket }));
    }
  }
  for (const bucket of [env.hlsBucket, env.backupBucket]) {
    try {
      await backupS3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      try {
        await backupS3.send(new CreateBucketCommand({ Bucket: bucket }));
      } catch {
        // Node backup co the dang tam ngat khi dien tap DR
      }
    }
  }
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 900
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: env.rawBucket,
    Key: key,
    ContentType: contentType || "video/mp4",
  });
  return getSignedUrl(publicSignerS3, command, { expiresIn: expiresInSeconds });
}

export async function downloadS3ObjectToFile(
  client: S3Client,
  bucket: string,
  key: string,
  localDestPath: string
): Promise<void> {
  fs.mkdirSync(path.dirname(localDestPath), { recursive: true });
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!response.Body) {
    throw new Error(`Empty S3 body for ${bucket}/${key}`);
  }
  await pipeline(response.Body as Readable, fs.createWriteStream(localDestPath));
}

function guessContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".m3u8") return "application/vnd.apple.mpegurl";
  if (ext === ".ts") return "video/mp2t";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".json") return "application/json";
  return "application/octet-stream";
}

export async function uploadFileToS3(
  client: S3Client,
  bucket: string,
  key: string,
  localFilePath: string,
  contentType?: string
): Promise<void> {
  const fileStream = fs.createReadStream(localFilePath);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileStream,
      ContentType: contentType || guessContentType(localFilePath),
    })
  );
}

export async function uploadDirectoryToS3(
  client: S3Client,
  bucket: string,
  s3Prefix: string,
  localDir: string
): Promise<number> {
  let uploadedCount = 0;
  const walk = async (currentDir: string) => {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else {
        const relPath = path.relative(localDir, fullPath).replace(/\\/g, "/");
        const s3Key = `${s3Prefix.replace(/\/$/, "")}/${relPath}`;
        await uploadFileToS3(client, bucket, s3Key, fullPath);
        uploadedCount++;
      }
    }
  };
  await walk(localDir);
  return uploadedCount;
}

/**
 * Sao luu cheo (Cross-Cluster Replication) toan bo HLS cua 1 video sang Node Backup DR
 */
export async function replicateVideoHlsToBackup(videoId: string): Promise<number> {
  const prefix = `${videoId}/`;
  const listed = await primaryS3.send(
    new ListObjectsV2Command({ Bucket: env.hlsBucket, Prefix: prefix })
  );
  const contents = listed.Contents || [];
  let copied = 0;

  for (const item of contents) {
    if (!item.Key) continue;
    const obj = await primaryS3.send(
      new GetObjectCommand({ Bucket: env.hlsBucket, Key: item.Key })
    );
    if (!obj.Body) continue;
    const chunks: Buffer[] = [];
    for await (const chunk of obj.Body as Readable) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const bodyBuf = Buffer.concat(chunks);
    await backupS3.send(
      new PutObjectCommand({
        Bucket: env.hlsBucket,
        Key: item.Key,
        Body: bodyBuf,
        ContentType: obj.ContentType || guessContentType(item.Key),
      })
    );
    copied++;
  }
  return copied;
}

/**
 * Khoi phuc du lieu HLS tu Node Backup DR ve lai Cum MinIO Chinh (Disaster Recovery Restore)
 */
export async function restoreAllHlsFromBackup(): Promise<{ restoredObjects: number }> {
  let restoredObjects = 0;
  let continuationToken: string | undefined = undefined;

  do {
    const listed: ListObjectsV2CommandOutput = await backupS3.send(
      new ListObjectsV2Command({
        Bucket: env.hlsBucket,
        ContinuationToken: continuationToken,
      })
    );
    for (const item of listed.Contents || []) {
      if (!item.Key) continue;
      const obj = await backupS3.send(
        new GetObjectCommand({ Bucket: env.hlsBucket, Key: item.Key })
      );
      if (!obj.Body) continue;
      const chunks: Buffer[] = [];
      for await (const chunk of obj.Body as Readable) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      await primaryS3.send(
        new PutObjectCommand({
          Bucket: env.hlsBucket,
          Key: item.Key,
          Body: Buffer.concat(chunks),
          ContentType: obj.ContentType || guessContentType(item.Key),
        })
      );
      restoredObjects++;
    }
    continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (continuationToken);

  return { restoredObjects };
}

export interface BucketSummary {
  bucket: string;
  objectCount: number;
  totalBytes: number;
}

export async function inspectS3Node(
  client: S3Client,
  buckets: string[]
): Promise<{ online: boolean; latencyMs: number; buckets: BucketSummary[] }> {
  const start = Date.now();
  try {
    await client.send(new HeadBucketCommand({ Bucket: buckets[0] }));
    const latencyMs = Date.now() - start;
    const summaries: BucketSummary[] = [];

    for (const bucket of buckets) {
      try {
        const res = await client.send(new ListObjectsV2Command({ Bucket: bucket }));
        const items = res.Contents || [];
        summaries.push({
          bucket,
          objectCount: items.length,
          totalBytes: items.reduce((acc, cur) => acc + (cur.Size || 0), 0),
        });
      } catch {
        summaries.push({ bucket, objectCount: 0, totalBytes: 0 });
      }
    }
    return { online: true, latencyMs, buckets: summaries };
  } catch {
    return { online: false, latencyMs: Date.now() - start, buckets: [] };
  }
}

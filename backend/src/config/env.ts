import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const rootDir = path.resolve(__dirname, "../../..");

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4001),
  instanceId: process.env.INSTANCE_ID || `api-node-${process.env.PORT || 4001}`,

  dbPath: process.env.DB_PATH
    ? path.resolve(process.cwd(), process.env.DB_PATH)
    : path.join(rootDir, ".data", "db", "educloud_vod.sqlite"),

  tmpTranscodeDir: process.env.TMP_TRANSCODE_DIR
    ? path.resolve(process.cwd(), process.env.TMP_TRANSCODE_DIR)
    : path.join(rootDir, ".tmp", "transcode"),

  // Cau hinh AWS S3-Compatible (MinIO Cluster hoac AWS S3)
  s3Region: process.env.S3_REGION || "us-east-1",
  s3Endpoint: process.env.S3_ENDPOINT || "http://127.0.0.1:9000",
  s3PublicEndpoint: process.env.S3_PUBLIC_ENDPOINT || "http://localhost:9000",
  s3AccessKey: process.env.S3_ACCESS_KEY || "minioadmin",
  s3SecretKey: process.env.S3_SECRET_KEY || "MinioCloud@2026!",

  // Cau hinh MinIO Disaster Recovery Backup Node (Cau 2)
  s3BackupEndpoint: process.env.S3_BACKUP_ENDPOINT || "http://127.0.0.1:9010",
  s3BackupAccessKey: process.env.S3_BACKUP_ACCESS_KEY || "backupadmin",
  s3BackupSecretKey: process.env.S3_BACKUP_SECRET_KEY || "BackupCloud@2026!",

  rawBucket: process.env.RAW_BUCKET || "raw-videos",
  hlsBucket: process.env.HLS_BUCKET || "hls-videos",
  backupBucket: process.env.BACKUP_BUCKET || "system-backups",

  // URL phat HLS qua tang Nginx Edge Proxy Cache
  cdnBaseUrl: process.env.CDN_BASE_URL || "/hls",
  keyApiBaseUrl: process.env.KEY_API_BASE_URL || "/api/videos",

  jwtSecret: process.env.JWT_SECRET || "EduCloud_JWT_SuperSecret_2026",
  masterKeyHex:
    process.env.MASTER_KEY_SECRET ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",

  enableEmbeddedWorker: (process.env.ENABLE_EMBEDDED_WORKER ?? "true") === "true",
  autoMirrorToBackup: (process.env.AUTO_MIRROR_TO_BACKUP ?? "true") === "true",

  // Cau hinh Google OAuth 2.0 / OpenID Connect (Federated SSO)
  googleClientId: (process.env.GOOGLE_CLIENT_ID || "").trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
  googleRedirectUri:
    (process.env.GOOGLE_REDIRECT_URI || "").trim() ||
    "http://localhost:8080/api/auth/google/callback",
  frontendDefaultOrigin:
    (process.env.FRONTEND_DEFAULT_ORIGIN || "").trim() || "http://localhost:8080",
};

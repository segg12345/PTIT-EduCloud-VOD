import crypto from "crypto";
import { env } from "../config/env";

/**
 * Co che Envelope Encryption (Tuong tu AWS KMS):
 * - Moi video bai giang co mot Data Key AES-128 rieng biet (16 bytes) + IV (16 bytes)
 * - Data Key khong luu dang ro (plaintext) trong Database ma duoc boc ma hoa
 *   bang Master Key 256-bit theo thuat toan AES-256-GCM co xac thuc toan ven (AuthTag).
 */
function getMasterKeyBuffer(): Buffer {
  const hex = env.masterKeyHex.trim();
  if (hex.length === 64) {
    return Buffer.from(hex, "hex");
  }
  return crypto.createHash("sha256").update(hex).digest();
}

export interface HlsEncryptionBundle {
  rawKey: Buffer;       // 16 bytes dua cho FFmpeg ma hoa cac segment .ts
  wrappedKey: string;   // Chuoi AES-256-GCM luu an toan vao CSDL
  hlsIvHex: string;     // 32 ky tu hex Initialization Vector cho HLS AES-128
}

export function generateHlsAes128Secrets(): HlsEncryptionBundle {
  const rawKey = crypto.randomBytes(16); // AES-128 key = 128 bits = 16 bytes
  const hlsIvHex = crypto.randomBytes(16).toString("hex");
  const wrappedKey = wrapDataKey(rawKey);
  return { rawKey, wrappedKey, hlsIvHex };
}

export function wrapDataKey(rawKey: Buffer): string {
  const masterKey = getMasterKeyBuffer();
  const gcmIv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey, gcmIv);
  const encrypted = Buffer.concat([cipher.update(rawKey), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${gcmIv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function unwrapDataKey(wrappedKey: string): Buffer {
  const parts = wrappedKey.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid wrapped AES key format");
  }
  const [ivHex, tagHex, cipherHex] = parts;
  const masterKey = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    masterKey,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
}

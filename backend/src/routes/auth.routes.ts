import crypto from "crypto";
import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { db, logSystemEvent } from "../db/database";
import { env } from "../config/env";
import { authenticate, AuthUserPayload } from "../middlewares/auth.middleware";

export const authRouter = Router();

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
  department: string;
  auth_provider?: string;
  avatar_url?: string | null;
}

const ALLOWED_RETURN_ORIGINS = new Set([
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:5173",
]);

function sanitizeReturnOrigin(rawOrigin?: string): string {
  if (rawOrigin && ALLOWED_RETURN_ORIGINS.has(rawOrigin.trim())) {
    return rawOrigin.trim();
  }
  return env.frontendDefaultOrigin;
}

/**
 * Ky HMAC-SHA256 stateless cho tham so OAuth `state` (Chong CSRF + Hoat dong an toan
 * khi chay sau Nginx Load Balancer nhieu Backend Replicas api-node-1 / api-node-2).
 */
function signOAuthState(returnOrigin: string): string {
  const payload = JSON.stringify({
    ts: Date.now(),
    nonce: crypto.randomBytes(12).toString("hex"),
    origin: sanitizeReturnOrigin(returnOrigin),
  });
  const b64 = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", env.jwtSecret).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

function verifyOAuthState(stateToken: string): { origin: string } | null {
  const parts = stateToken.split(".");
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", env.jwtSecret).update(b64).digest("base64url");
  if (sig !== expectedSig) return null;

  try {
    const parsed = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as {
      ts: number;
      origin: string;
    };
    if (Date.now() - parsed.ts > 10 * 60 * 1000) return null; // Het han sau 10 phut
    return { origin: sanitizeReturnOrigin(parsed.origin) };
  } catch {
    return null;
  }
}

function issueToken(user: UserRow): string {
  const payload: AuthUserPayload = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: "24h" });
}

authRouter.get("/oauth-status", (_req: Request, res: Response) => {
  res.json({
    googleConfigured: Boolean(env.googleClientId && env.googleClientSecret),
    redirectUri: env.googleRedirectUri,
  });
});

/**
 * Buoc 1 Google OAuth 2.0: Chuyen huong trinh duyet sang Google Consent Screen
 */
authRouter.get("/google/start", (req: Request, res: Response) => {
  const returnOrigin = sanitizeReturnOrigin(
    typeof req.query.returnOrigin === "string" ? req.query.returnOrigin : undefined
  );

  if (!env.googleClientId || !env.googleClientSecret) {
    res.redirect(
      `${returnOrigin}/?oauth_error=${encodeURIComponent(
        "Chưa cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong file backend/.env"
      )}`
    );
    return;
  }

  const state = signOAuthState(returnOrigin);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.googleClientId);
  authUrl.searchParams.set("redirect_uri", env.googleRedirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  res.redirect(authUrl.toString());
});

/**
 * Buoc 2 Google OAuth 2.0 Callback: Xac minh state, doi code lay token & profile tu Google
 */
authRouter.get("/google/callback", async (req: Request, res: Response) => {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const oauthErr = typeof req.query.error === "string" ? req.query.error : "";

  const verifiedState = state ? verifyOAuthState(state) : null;
  const targetOrigin = verifiedState?.origin || env.frontendDefaultOrigin;

  if (oauthErr) {
    res.redirect(
      `${targetOrigin}/?oauth_error=${encodeURIComponent(`Đã hủy hoặc từ chối đăng nhập Google (${oauthErr}).`)}`
    );
    return;
  }

  if (!verifiedState || !code) {
    res.redirect(
      `${targetOrigin}/?oauth_error=${encodeURIComponent("Phiên xác thực OAuth 2.0 không hợp lệ hoặc đã quá hạn.")}`
    );
    return;
  }

  try {
    // 1. Doi authorization code lay access_token tai Google Token Endpoint
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenResp.ok) {
      const errText = await tokenResp.text();
      throw new Error(`Google token exchange failed (${tokenResp.status}): ${errText.slice(0, 160)}`);
    }

    const tokenJson = (await tokenResp.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error("Không nhận được access_token từ Google.");
    }

    // 2. Lay thong tin nguoi dung da xac thuc tu OpenID Connect UserInfo Endpoint
    const profileResp = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });

    if (!profileResp.ok) {
      throw new Error(`Không đọc được hồ sơ Google (${profileResp.status}).`);
    }

    const profile = (await profileResp.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || profile.email_verified === false) {
      throw new Error("Tài khoản Google chưa xác minh địa chỉ email.");
    }

    const cleanEmail = profile.email.trim().toLowerCase();
    const displayName = (profile.name || cleanEmail.split("@")[0]).trim();
    const avatarUrl = profile.picture || null;

    // 3. Tim user theo email hoac tu dong khoi tao voi quyen mac dinh an toan la STUDENT
    let user = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)")
      .get(cleanEmail) as UserRow | undefined;

    if (!user) {
      const newId = uuidv4();
      const now = new Date().toISOString();
      const dept = cleanEmail.endsWith(".ptit.edu.vn") || cleanEmail.endsWith("@ptit.edu.vn")
        ? "Học viện CNBCVT (PTIT SSO)"
        : "Tài khoản Liên kết Google SSO";
      const randomUnusablePass = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 10);

      db.prepare(`
        INSERT INTO users (id, email, password_hash, full_name, role, department, auth_provider, avatar_url, created_at)
        VALUES (?, ?, ?, ?, 'STUDENT', ?, 'GOOGLE', ?, ?)
      `).run(newId, cleanEmail, randomUnusablePass, displayName, dept, avatarUrl, now);

      user = {
        id: newId,
        email: cleanEmail,
        password_hash: randomUnusablePass,
        full_name: displayName,
        role: "STUDENT",
        department: dept,
        auth_provider: "GOOGLE",
        avatar_url: avatarUrl,
      };

      logSystemEvent(
        "AUTH_GOOGLE_REGISTER",
        "SUCCESS",
        cleanEmail,
        "Khởi tạo tài khoản mới qua Google OAuth 2.0 (Vai trò mặc định: STUDENT)."
      );
    } else {
      if (avatarUrl && user.avatar_url !== avatarUrl) {
        db.prepare("UPDATE users SET avatar_url = ? WHERE id = ?").run(avatarUrl, user.id);
        user.avatar_url = avatarUrl;
      }
      logSystemEvent(
        "AUTH_GOOGLE_LOGIN",
        "INFO",
        user.email,
        `Đăng nhập SSO thành công qua Google OAuth 2.0 với vai trò ${user.role}.`
      );
    }

    const jwtToken = issueToken(user);
    res.redirect(`${targetOrigin}/?oauth_token=${encodeURIComponent(jwtToken)}`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logSystemEvent("AUTH_GOOGLE_FAILED", "ERROR", "google-oauth", `Lỗi đăng nhập Google: ${msg}`);
    res.redirect(`${targetOrigin}/?oauth_error=${encodeURIComponent(msg)}`);
  }
});

authRouter.post("/login", (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: "Vui lòng nhập đầy đủ email và mật khẩu." });
    return;
  }

  const user = db
    .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)")
    .get(String(email).trim()) as UserRow | undefined;

  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    logSystemEvent("AUTH_FAILED", "WARN", String(email), "Đăng nhập thất bại (sai thông tin xác thực).");
    res.status(401).json({ error: "Email hoặc mật khẩu không chính xác." });
    return;
  }

  const token = issueToken(user);
  logSystemEvent("AUTH_LOGIN", "INFO", user.email, `Đăng nhập thành công với vai trò ${user.role}.`);

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      department: user.department,
      authProvider: user.auth_provider || "LOCAL",
      avatarUrl: user.avatar_url || null,
    },
  });
});

authRouter.post("/register", (req: Request, res: Response) => {
  const { email, password, fullName, department } = req.body || {};
  if (!email || !password || !fullName) {
    res.status(400).json({ error: "Vui lòng điền họ tên, email và mật khẩu." });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: "Mật khẩu cần tối thiểu 6 ký tự." });
    return;
  }

  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
    .get(String(email).trim());
  if (existing) {
    res.status(409).json({ error: "Email này đã được đăng ký trong hệ thống." });
    return;
  }

  const id = uuidv4();
  const now = new Date().toISOString();
  const dept = department ? String(department) : "Ngành Kỹ thuật Dữ liệu - PTIT";

  db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, role, department, auth_provider, created_at)
    VALUES (?, ?, ?, ?, 'STUDENT', ?, 'LOCAL', ?)
  `).run(id, String(email).trim(), bcrypt.hashSync(String(password), 10), String(fullName).trim(), dept, now);

  const createdUser: UserRow = {
    id,
    email: String(email).trim(),
    password_hash: "",
    full_name: String(fullName).trim(),
    role: "STUDENT",
    department: dept,
    auth_provider: "LOCAL",
  };

  const token = issueToken(createdUser);
  logSystemEvent("AUTH_REGISTER", "SUCCESS", createdUser.email, "Đăng ký tài khoản Sinh viên mới.");

  res.status(201).json({
    token,
    user: {
      id: createdUser.id,
      email: createdUser.email,
      fullName: createdUser.full_name,
      role: createdUser.role,
      department: createdUser.department,
      authProvider: "LOCAL",
      avatarUrl: null,
    },
  });
});

authRouter.get("/me", authenticate, (req: Request, res: Response) => {
  const user = db
    .prepare(
      "SELECT id, email, full_name, role, department, auth_provider, avatar_url, created_at FROM users WHERE id = ?"
    )
    .get(req.user!.id) as Record<string, unknown> | undefined;

  if (!user) {
    res.status(404).json({ error: "Không tìm thấy người dùng." });
    return;
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      department: user.department,
      authProvider: user.auth_provider || "LOCAL",
      avatarUrl: user.avatar_url || null,
    },
  });
});

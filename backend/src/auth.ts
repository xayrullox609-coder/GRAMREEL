import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";

export interface TgUser {
  id: number;
  first_name: string;
  username?: string;
  photo_url?: string;
}

// Telegram initData ni HMAC bilan tekshirish
export function verifyInitData(initData: string, botToken: string): TgUser | null {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calc = crypto.createHmac("sha256", secret).update(dataCheck).digest("hex");
  if (calc !== hash) return null;
  const authDate = Number(params.get("auth_date") || 0);
  if (Date.now() / 1000 - authDate > 86400) return null;
  try {
    return JSON.parse(params.get("user") || "");
  } catch {
    return null;
  }
}

const SECRET = process.env.JWT_SECRET || "dev-secret";
export const signToken = (uid: number) => jwt.sign({ uid }, SECRET, { expiresIn: "7d" });
export const readToken = (t: string): number | null => {
  try {
    return (jwt.verify(t, SECRET) as any).uid;
  } catch {
    return null;
  }
};

export function authMw(req: Request, res: Response, next: NextFunction) {
  const t = (req.headers.authorization || "").replace("Bearer ", "");
  const uid = readToken(t);
  if (!uid) return res.status(401).json({ error: "unauthorized" });
  (req as any).uid = uid;
  next();
}

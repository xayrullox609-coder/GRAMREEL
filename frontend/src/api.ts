import { io, Socket } from "socket.io-client";

export const API = import.meta.env.VITE_API_URL as string;
let token = "";

export interface Me { id: number; first_name: string; username?: string; photo_url?: string }
export interface Post {
  id: number; user_id: number; video_url: string; media_type: string; caption: string;
  first_name: string; username?: string; photo_url?: string;
  likes: number; comments: number; liked: boolean; following: boolean;
}
export interface UserLite { id: number; first_name: string; username?: string; photo_url?: string }
export interface ProfileData extends UserLite {
  bio: string; posts: number; followers: number; following: number; is_following: boolean;
}

export async function login(): Promise<Me> {
  const initData = window.Telegram?.WebApp?.initData || (import.meta.env.DEV ? "dev" : "");
  const r = await fetch(`${API}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ initData }),
  });
  if (!r.ok) throw new Error("Kirish xatosi. Ilovani Telegram ichida oching.");
  const d = await r.json();
  token = d.token;
  return d.user as Me;
}

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "xato");
  return r.json();
}

export const connectSocket = (): Socket => io(API, { auth: { token } });

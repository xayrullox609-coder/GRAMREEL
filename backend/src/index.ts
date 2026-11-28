import "dotenv/config";
import http from "http";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import { Server } from "socket.io";
import { Bot, InlineKeyboard, Keyboard, webhookCallback } from "grammy";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";
import { q, initDb } from "./db";
import { authMw, readToken, signToken, verifyInitData, TgUser } from "./auth";

const {
  BOT_TOKEN = "",
  WEBAPP_URL = "http://localhost:5173",
  PUBLIC_API_URL,
  WEBHOOK_SECRET = "secret",
  PORT = "3000",
} = process.env;

const app = express();
app.use(cors({ origin: WEBAPP_URL }));
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: WEBAPP_URL } });

const wrap =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);
const uidOf = (req: Request) => (req as any).uid as number;
const like = (s: string) => "%" + s.replace(/[%_\\]/g, "\\$&") + "%";

// ---------- BOT ----------
const bot = new Bot(BOT_TOKEN || "0:dev");

async function notify(uid: number, text: string) {
  if (!BOT_TOKEN) return;
  try {
    await bot.api.sendMessage(uid, text, {
      reply_markup: new InlineKeyboard().webApp("Ochish", WEBAPP_URL),
    });
  } catch {
    /* foydalanuvchi botni hali ishga tushirmagan bo'lishi mumkin */
  }
}

bot.command("start", async (ctx) => {
  await ctx.reply("Salom GRAMREEL botiga xush kelibsiz 🎉\nPastdagi tugmani bosing va sinab ko‘ring 🚀", {
    reply_markup: new InlineKeyboard().webApp("🚀 Ochish", WEBAPP_URL),
  });
  // ...pastdagi telefon raqam qismi o'zgarmaydi
});
  const row = (await q("SELECT phone FROM users WHERE id=$1", [ctx.from!.id])).rows[0];
  if (!row?.phone) {
    await ctx.reply("Xohlasangiz, telefon raqamingizni ulashing (ixtiyoriy, boshqalarga ko‘rinmaydi):", {
      reply_markup: new Keyboard().requestContact("📱 Raqamni ulashish").oneTime().resized(),
    });
  }
});

bot.on("message:contact", async (ctx) => {
  const c = ctx.message.contact;
  if (c.user_id !== ctx.from.id) return ctx.reply("Faqat o‘zingizning raqamingizni yuboring.");
  await q(
    `INSERT INTO users (id, first_name, username, phone) VALUES ($1,$2,$3,$4)
     ON CONFLICT (id) DO UPDATE SET phone=$4`,
    [ctx.from.id, ctx.from.first_name, ctx.from.username || null, c.phone_number]
  );
  await ctx.reply("Raqam saqlandi ✅", { reply_markup: { remove_keyboard: true } });
});

if (BOT_TOKEN) app.post("/webhook", webhookCallback(bot, "express", { secretToken: WEBHOOK_SECRET }));

// ---------- AUTH (Telegram orqali avtomatik akkaunt) ----------
app.post(
  "/api/auth",
  wrap(async (req, res) => {
    const { initData } = req.body;
    let user: TgUser | null = null;
    if (process.env.DEV_AUTH === "true" && initData === "dev") {
      user = { id: 1, first_name: "Dev", username: "dev" };
    } else {
      user = verifyInitData(initData || "", BOT_TOKEN);
    }
    if (!user) return res.status(401).json({ error: "bad initData" });
    await q(
      `INSERT INTO users (id, username, first_name, photo_url) VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE SET username=$2, first_name=$3, photo_url=$4`,
      [user.id, user.username || null, user.first_name, user.photo_url || null]
    );
    res.json({ token: signToken(user.id), user });
  })
);

// ---------- PROFIL ----------
app.put(
  "/api/me",
  authMw,
  wrap(async (req, res) => {
    const bio = String(req.body.bio || "").slice(0, 150);
    await q("UPDATE users SET bio=$1 WHERE id=$2", [bio, uidOf(req)]);
    res.json({ ok: true });
  })
);

app.get(
  "/api/users/:id",
  authMw,
  wrap(async (req, res) => {
    const { rows } = await q(
      `SELECT u.id, u.first_name, u.username, u.photo_url, u.bio,
        (SELECT count(*) FROM reels WHERE user_id=u.id)::int AS posts,
        (SELECT count(*) FROM follows WHERE following_id=u.id)::int AS followers,
        (SELECT count(*) FROM follows WHERE follower_id=u.id)::int AS following,
        EXISTS(SELECT 1 FROM follows WHERE follower_id=$2 AND following_id=u.id) AS is_following
       FROM users u WHERE u.id=$1`,
      [Number(req.params.id), uidOf(req)]
    );
    if (!rows[0]) return res.status(404).json({ error: "not found" });
    res.json(rows[0]);
  })
);

app.post(
  "/api/users/:id/follow",
  authMw,
  wrap(async (req, res) => {
    const target = Number(req.params.id);
    const me = uidOf(req);
    if (target === me) return res.status(400).json({ error: "o'zingizga obuna bo'lib bo'lmaydi" });
    const del = await q("DELETE FROM follows WHERE follower_id=$1 AND following_id=$2", [me, target]);
    if (del.rowCount === 0) {
      await q("INSERT INTO follows (follower_id, following_id) VALUES ($1,$2)", [me, target]);
      const u = (await q("SELECT first_name FROM users WHERE id=$1", [me])).rows[0];
      notify(target, `👤 ${u.first_name} sizga obuna bo‘ldi`);
    }
    res.json({ following: del.rowCount === 0 });
  })
);

// ---------- QIDIRUV ----------
app.get(
  "/api/search",
  authMw,
  wrap(async (req, res) => {
    const term = String(req.query.q || "").trim().slice(0, 50);
    const me = uidOf(req);
    if (!term) {
      const users = (await q("SELECT id, first_name, username, photo_url FROM users WHERE id<>$1 ORDER BY created_at DESC LIMIT 10", [me])).rows;
      const posts = (await q(POST_SQL + " ORDER BY r.id DESC LIMIT 18", [me])).rows;
      return res.json({ users, chats: [], posts });
    }
    const p = like(term);
    const users = (await q(
      `SELECT id, first_name, username, photo_url FROM users
       WHERE first_name ILIKE $1 OR username ILIKE $1 ORDER BY first_name LIMIT 20`, [p])).rows;
    const chats = (await q(
      `SELECT id, type, title FROM chats WHERE is_public AND type IN ('group','channel') AND title ILIKE $1 LIMIT 10`, [p])).rows;
    const posts = (await q(POST_SQL + " WHERE r.caption ILIKE $2 ORDER BY r.id DESC LIMIT 18", [me, p])).rows;
    res.json({ users, chats, posts });
  })
);

// ---------- MEDIA YUKLASH (Cloudflare R2) ----------
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

app.post(
  "/api/upload-url",
  authMw,
  wrap(async (req, res) => {
    const contentType: string = req.body.contentType || "video/mp4";
    if (!/^(video|image)\//.test(contentType)) return res.status(400).json({ error: "video yoki rasm" });
    const ext = contentType.split("/")[1].split(";")[0] || "bin";
    const key = `posts/${uidOf(req)}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key, ContentType: contentType }),
      { expiresIn: 600 }
    );
    res.json({ uploadUrl, publicUrl: `${process.env.R2_PUBLIC_URL}/${key}` });
  })
);

// ---------- POSTLAR (video / rasm) ----------
const POST_SQL = `SELECT r.id, r.user_id, r.video_url, r.media_type, r.caption, r.created_at,
    u.first_name, u.username, u.photo_url,
    (SELECT count(*) FROM reel_likes l WHERE l.reel_id=r.id)::int AS likes,
    (SELECT count(*) FROM reel_comments c WHERE c.reel_id=r.id)::int AS comments,
    EXISTS(SELECT 1 FROM reel_likes l WHERE l.reel_id=r.id AND l.user_id=$1) AS liked,
    EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=r.user_id) AS following
  FROM reels r JOIN users u ON u.id=r.user_id`;

app.get(
  "/api/reels",
  authMw,
  wrap(async (req, res) => {
    const me = uidOf(req);
    const cursor = req.query.cursor ? Number(req.query.cursor) : null;
    const feed = String(req.query.feed || "all");
    const userId = req.query.user ? Number(req.query.user) : null;
    const params: any[] = [me, cursor];
    let where = "WHERE ($2::int IS NULL OR r.id < $2)";
    if (userId) {
      params.push(userId);
      where += ` AND r.user_id=$${params.length}`;
    } else if (feed === "following") {
      where += " AND (r.user_id=$1 OR r.user_id IN (SELECT following_id FROM follows WHERE follower_id=$1))";
    }
    const limit = userId ? 30 : 10;
    const { rows } = await q(`${POST_SQL} ${where} ORDER BY r.id DESC LIMIT ${limit}`, params);
    res.json(rows);
  })
);

app.post(
  "/api/reels",
  authMw,
  wrap(async (req, res) => {
    const { videoUrl, caption, mediaType } = req.body;
    if (!videoUrl) return res.status(400).json({ error: "url kerak" });
    if (process.env.R2_PUBLIC_URL && !String(videoUrl).startsWith(process.env.R2_PUBLIC_URL))
      return res.status(400).json({ error: "noto'g'ri url" });
    const type = mediaType === "image" ? "image" : "video";
    const { rows } = await q(
      "INSERT INTO reels (user_id, video_url, media_type, caption) VALUES ($1,$2,$3,$4) RETURNING id",
      [uidOf(req), videoUrl, type, String(caption || "").slice(0, 500)]
    );
    res.json(rows[0]);
  })
);

app.delete(
  "/api/reels/:id",
  authMw,
  wrap(async (req, res) => {
    await q("DELETE FROM reels WHERE id=$1 AND user_id=$2", [Number(req.params.id), uidOf(req)]);
    res.json({ ok: true });
  })
);

app.post(
  "/api/reels/:id/like",
  authMw,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const del = await q("DELETE FROM reel_likes WHERE reel_id=$1 AND user_id=$2", [id, uidOf(req)]);
    if (del.rowCount === 0) await q("INSERT INTO reel_likes VALUES ($1,$2)", [id, uidOf(req)]);
    res.json({ liked: del.rowCount === 0 });
  })
);

app.get(
  "/api/reels/:id/comments",
  authMw,
  wrap(async (req, res) => {
    const { rows } = await q(
      `SELECT c.id, c.text, c.created_at, c.user_id, u.first_name, u.username, u.photo_url FROM reel_comments c
       JOIN users u ON u.id=c.user_id WHERE c.reel_id=$1 ORDER BY c.id DESC LIMIT 100`,
      [Number(req.params.id)]
    );
    res.json(rows);
  })
);

app.post(
  "/api/reels/:id/comments",
  authMw,
  wrap(async (req, res) => {
    const text = String(req.body.text || "").trim().slice(0, 500);
    if (!text) return res.status(400).json({ error: "bo'sh" });
    const id = Number(req.params.id);
    const me = uidOf(req);
    await q("INSERT INTO reel_comments (reel_id, user_id, text) VALUES ($1,$2,$3)", [id, me, text]);
    const owner = (await q("SELECT user_id FROM reels WHERE id=$1", [id])).rows[0];
    if (owner && owner.user_id !== me) {
      const u = (await q("SELECT first_name FROM users WHERE id=$1", [me])).rows[0];
      notify(owner.user_id, `💬 ${u.first_name}: ${text.slice(0, 100)}`);
    }
    res.json({ ok: true });
  })
);

// ---------- CHAT / KANAL ----------
const isMember = async (chatId: number, uid: number) =>
  (await q("SELECT 1 FROM chat_members WHERE chat_id=$1 AND user_id=$2", [chatId, uid])).rowCount! > 0;

app.get(
  "/api/chats",
  authMw,
  wrap(async (req, res) => {
    const { rows } = await q(
      `SELECT c.id, c.type, c.owner_id,
         COALESCE(c.title, (SELECT u.first_name FROM chat_members m2 JOIN users u ON u.id=m2.user_id
                            WHERE m2.chat_id=c.id AND m2.user_id<>$1 LIMIT 1)) AS title,
         (SELECT text FROM messages WHERE chat_id=c.id ORDER BY id DESC LIMIT 1) AS last
       FROM chats c JOIN chat_members m ON m.chat_id=c.id AND m.user_id=$1
       ORDER BY COALESCE((SELECT max(id) FROM messages WHERE chat_id=c.id), 0) DESC, c.id DESC`,
      [uidOf(req)]
    );
    res.json(rows);
  })
);

app.get(
  "/api/chats/discover",
  authMw,
  wrap(async (req, res) => {
    const { rows } = await q(
      `SELECT c.id, c.type, c.title FROM chats c
       WHERE c.is_public AND c.type IN ('group','channel')
         AND NOT EXISTS (SELECT 1 FROM chat_members m WHERE m.chat_id=c.id AND m.user_id=$1)
       ORDER BY c.id DESC LIMIT 30`,
      [uidOf(req)]
    );
    res.json(rows);
  })
);

app.post(
  "/api/chats",
  authMw,
  wrap(async (req, res) => {
    const { type, title, isPublic } = req.body;
    if (!["group", "channel"].includes(type) || !title) return res.status(400).json({ error: "bad" });
    const { rows } = await q(
      "INSERT INTO chats (type, title, owner_id, is_public) VALUES ($1,$2,$3,$4) RETURNING id",
      [type, String(title).slice(0, 80), uidOf(req), !!isPublic]
    );
    await q("INSERT INTO chat_members VALUES ($1,$2)", [rows[0].id, uidOf(req)]);
    io.in(`user:${uidOf(req)}`).socketsJoin(`chat:${rows[0].id}`);
    res.json(rows[0]);
  })
);

app.post(
  "/api/chats/direct",
  authMw,
  wrap(async (req, res) => {
    const me = uidOf(req);
    const other = Number(req.body.userId);
    if (!other || other === me) return res.status(400).json({ error: "bad" });
    const exists = await q("SELECT 1 FROM users WHERE id=$1", [other]);
    if (!exists.rowCount) return res.status(404).json({ error: "foydalanuvchi yo'q" });
    const ex = await q(
      `SELECT c.id FROM chats c
       JOIN chat_members a ON a.chat_id=c.id AND a.user_id=$1
       JOIN chat_members b ON b.chat_id=c.id AND b.user_id=$2
       WHERE c.type='direct' LIMIT 1`,
      [me, other]
    );
    if (ex.rows[0]) return res.json(ex.rows[0]);
    const { rows } = await q("INSERT INTO chats (type) VALUES ('direct') RETURNING id");
    await q("INSERT INTO chat_members VALUES ($1,$2),($1,$3)", [rows[0].id, me, other]);
    for (const u of [me, other]) io.in(`user:${u}`).socketsJoin(`chat:${rows[0].id}`);
    res.json(rows[0]);
  })
);

app.post(
  "/api/chats/:id/join",
  authMw,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const c = await q("SELECT is_public FROM chats WHERE id=$1 AND type<>'direct'", [id]);
    if (!c.rows[0]?.is_public) return res.status(403).json({ error: "private" });
    await q("INSERT INTO chat_members VALUES ($1,$2) ON CONFLICT DO NOTHING", [id, uidOf(req)]);
    io.in(`user:${uidOf(req)}`).socketsJoin(`chat:${id}`);
    res.json({ ok: true });
  })
);

app.get(
  "/api/chats/:id/messages",
  authMw,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await isMember(id, uidOf(req)))) return res.status(403).json({ error: "forbidden" });
    const { rows } = await q(
      `SELECT * FROM (
         SELECT m.id, m.chat_id, m.user_id, m.text, m.created_at, u.first_name
         FROM messages m JOIN users u ON u.id=m.user_id
         WHERE m.chat_id=$1 ORDER BY m.id DESC LIMIT 50
       ) t ORDER BY id ASC`,
      [id]
    );
    res.json(rows);
  })
);

// ---------- SOCKET.IO ----------
io.use((socket, next) => {
  const uid = readToken(socket.handshake.auth?.token || "");
  if (!uid) return next(new Error("unauthorized"));
  socket.data.uid = uid;
  next();
});

io.on("connection", async (socket) => {
  const uid: number = socket.data.uid;
  socket.join(`user:${uid}`);
  const { rows } = await q("SELECT chat_id FROM chat_members WHERE user_id=$1", [uid]);
  rows.forEach((r) => socket.join(`chat:${r.chat_id}`));

  socket.on("message:send", async (data: { chatId: number; text: string }, ack?: Function) => {
    try {
      const text = String(data.text || "").trim().slice(0, 2000);
      if (!text || !(await isMember(data.chatId, uid))) return ack?.({ error: "forbidden" });
      const chat = (await q("SELECT type, owner_id FROM chats WHERE id=$1", [data.chatId])).rows[0];
      if (chat.type === "channel" && chat.owner_id !== uid) return ack?.({ error: "faqat o'qish uchun kanal" });
      const ins = await q(
        "INSERT INTO messages (chat_id, user_id, text) VALUES ($1,$2,$3) RETURNING id, created_at",
        [data.chatId, uid, text]
      );
      const u = (await q("SELECT first_name FROM users WHERE id=$1", [uid])).rows[0];
      io.to(`chat:${data.chatId}`).emit("message:new", {
        id: ins.rows[0].id,
        chat_id: data.chatId,
        user_id: uid,
        text,
        created_at: ins.rows[0].created_at,
        first_name: u.first_name,
      });
      ack?.({ ok: true });

      // shaxsiy chatda qabul qiluvchi oflayn bo'lsa, bot orqali xabar berish
      if (chat.type === "direct") {
        const other = (await q("SELECT user_id FROM chat_members WHERE chat_id=$1 AND user_id<>$2", [data.chatId, uid])).rows[0];
        if (other) {
          const online = await io.in(`user:${other.user_id}`).fetchSockets();
          if (online.length === 0) notify(other.user_id, `✉️ ${u.first_name}: ${text.slice(0, 100)}`);
        }
      }
    } catch (e) {
      console.error(e);
      ack?.({ error: "server" });
    }
  });
});

app.get("/health", (_, res) => res.send("ok"));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "server error" });
});

(async () => {
  await initDb();
  server.listen(Number(PORT), async () => {
    console.log("API listening on", PORT);
    if (BOT_TOKEN && PUBLIC_API_URL) {
      await bot.api.setWebhook(`${PUBLIC_API_URL}/webhook`, { secret_token: WEBHOOK_SECRET });
      await bot.api.setChatMenuButton({
        menu_button: { type: "web_app", text: "Ochish", web_app: { url: WEBAPP_URL } },
      });
    }
  });
})();

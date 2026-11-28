import { Pool, types } from "pg";
types.setTypeParser(20, (v) => Number(v)); // bigint -> number

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
});

export const q = (text: string, params: any[] = []) => pool.query(text, params);

export async function initDb() {
  await q(`
  CREATE TABLE IF NOT EXISTS users (
    id BIGINT PRIMARY KEY,
    username TEXT,
    first_name TEXT NOT NULL,
    photo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS reels (
    id SERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id),
    video_url TEXT NOT NULL,
    caption TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS reel_likes (
    reel_id INT REFERENCES reels(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id),
    PRIMARY KEY (reel_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS reel_comments (
    id SERIAL PRIMARY KEY,
    reel_id INT REFERENCES reels(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id),
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS chats (
    id SERIAL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('direct','group','channel')),
    title TEXT,
    owner_id BIGINT REFERENCES users(id),
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS chat_members (
    chat_id INT REFERENCES chats(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id),
    PRIMARY KEY (chat_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    chat_id INT REFERENCES chats(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id),
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, id DESC);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';
  ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
  ALTER TABLE reels ADD COLUMN IF NOT EXISTS media_type TEXT DEFAULT 'video';
  CREATE TABLE IF NOT EXISTS follows (
    follower_id BIGINT REFERENCES users(id),
    following_id BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    PRIMARY KEY (follower_id, following_id)
  );
  CREATE INDEX IF NOT EXISTS idx_reels_user ON reels(user_id, id DESC);
  `);
}

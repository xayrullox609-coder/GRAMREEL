# TgApp — Instagram uslubidagi Telegram Mini App

Imkoniyatlar: Telegram orqali avtomatik akkaunt, asosiy lenta (Siz uchun / Obunalar), video va rasm postlari,
like, izoh, ulashish, qidiruv (odam / kanal / post), profil (bio, obunachilar, postlar to'ri),
obuna bo'lish, shaxsiy chat, guruh va kanallar, bot orqali bildirishnomalar.

## Akkaunt qanday ochiladi
Mini App ochilganda Telegram `initData` yuboradi, backend uni HMAC bilan tekshiradi va foydalanuvchini
Telegram ID bo'yicha avtomatik yaratadi. Telefon raqami shart emas. Xohlasangiz, bot `/start` da raqamni
ulashishni taklif qiladi (ixtiyoriy, boshqalarga ko'rinmaydi).

## Render sozlamalari
**Backend (Web Service)** — Root Directory: `backend`, Build: `npm install`, Start: `npm start`, Health check: `/health`
**Frontend (Static Site)** — Root Directory: `frontend`, Build: `npm install && npm run build`, Publish: `dist`

Backend env: `NODE_VERSION=20, DATABASE_URL, BOT_TOKEN, JWT_SECRET, WEBHOOK_SECRET, WEBAPP_URL, PUBLIC_API_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL`
Frontend env: `VITE_API_URL` (backend URL)

Jadvallar backend ishga tushganda avtomatik yaratiladi/yangilanadi.

## Cloudflare R2
Bucket'da Public access yoqing. CORS: AllowedOrigins = frontend URL, AllowedMethods = PUT, GET, AllowedHeaders = Content-Type.

## Lokal
backend: `cp .env.example .env` (DEV_AUTH=true) → `npm install && npm run dev`
frontend: `cp .env.example .env` → `npm install && npm run dev`

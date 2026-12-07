# ⚡ PD Auto FLOW — V7

แดชบอร์ดสร้างคอนเทนต์ขายของ สไตล์ Sci-Fi / Cyberpunk HUD — ไฟล์เดียว ไม่ต้อง build ติดตั้งเป็นแอปบนมือถือได้ (PWA)

## ออนไลน์ด้วย GitHub Pages
1. Push โค้ดขึ้น branch `main`
2. ไปที่ **Settings → Pages → Source: GitHub Actions**
3. รอ workflow เสร็จ ลิงก์จะเป็น `https://<ชื่อคุณ>.github.io/<ชื่อ repo>/`

ทางเลือก: ลากโฟลเดอร์นี้ไปวางที่ https://app.netlify.com/drop ได้ทันที

## ใช้งาน
- ข้อมูลเก็บใน localStorage ของเบราว์เซอร์ — สำรอง/นำเข้าได้ที่ Settings (ย้ายเครื่องได้)
- ใส่ OpenAI / Gemini API Key ที่ Settings (เก็บในเครื่องเท่านั้น) ถ้าไม่ใส่จะใช้เทมเพลตออฟไลน์
- ยังไม่โพสต์อัตโนมัติลง TikTok/Facebook/Instagram (ต้องมี Backend + OAuth) — ใช้ปุ่ม ↗ คัดลอกแล้วเปิดแอป

> ไม่ควรใส่ API Key ลงในซอร์สโค้ดหรือ commit เพราะผู้ที่เข้าถึง Repository อาจนำไปใช้จนเกิดค่าใช้จ่ายได้

## Backend พื้นฐาน

โปรเจกต์มีโครงสร้าง Express + TypeScript อยู่ในโฟลเดอร์ `backend/` สำหรับต่อยอด API, Cloud Storage และระบบ AI ฝั่งเซิร์ฟเวอร์ในอนาคต

```bash
cp .env.example .env
npm install
npm run dev
```

ตรวจสอบ API ได้ที่ `http://localhost:8787/api/health` โดยค่าเริ่มต้น Backend จะใช้พอร์ต `8787` และอนุญาต CORS จาก `http://localhost:8000`

### OAuth Login

Backend มีโครงสร้าง Passport.js สำหรับ Google และ Facebook OAuth โดยใช้ค่าจาก `.env` เท่านั้น ดูรายละเอียดและ callback URL ได้ที่ [`backend/README.md`](backend/README.md) ห้าม commit `GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_SECRET` หรือ `SESSION_SECRET`

## Mobile App

แอป Expo สำหรับ iOS และ Android อยู่ในโฟลเดอร์ `mobile/` โดยมีหน้าล็อกอิน Google/Facebook และ deep link scheme `pdautoflow://`

```bash
cd mobile
npm install
cp .env.example .env
npm start
```

# Smart Flat Management System

An **AI-Powered Residential Society & Flat Management Platform** built with the **MERN Stack (MongoDB, Express, React, Node.js) + TypeScript**.

It digitizes day-to-day society operations—from wing & flat records, maintenance billing, and transparent expense ledgers to complaints, worker directories, events, meetings, voting, parking, amenities booking, visitor QR passes, real-time chat, and multilingual AI assistance (**English, Gujarati, Hindi**).

---

## Key Highlights

- **3 Role-Based Modules (Strict Access Isolation)**
  1. **Main President (`MAIN_PRESIDENT`)**: Controls the entire society, creates wings dynamically, assigns/transfers Wing Presidents, approves high-value expenses, views society-wide charts, audit logs, and AI analytics.
  2. **Wing President (`WING_PRESIDENT`)**: Manages only their assigned wing—floors, flats, owners, tenants, family members, maintenance collection, wing expenses, complaints, work orders, events, and announcements.
  3. **Flat Member (`FLAT_MEMBER` — Owner / Tenant / Family Member)**: Views own flat details, pays maintenance (online via Razorpay Test Mode or offline proof upload), downloads PDF receipts, views published expenses, raises AI-classified complaints, votes on polls, books amenities, issues visitor QR passes, chats in real time, and sends Emergency SOS alerts.
- **Dynamic Society Hierarchy**: No hardcoded wings, floors, or flats. Creating a new wing automatically provisions its operating account, floors, and flats.
- **Ledger-Backed Finance**: Money is stored in integer paise (`INR`), duplicate monthly invoices are prevented by database indexes, high-value expenses require independent approval, and corrections use reversal records rather than silent deletion.
- **Multilingual AI & OCR (With Rule-Based Fallbacks)**:
  - **AI Society Assistant** (English, Gujarati, Hindi) using permission-scoped backend queries.
  - **AI Complaint Classifier** with deterministic emergency safety escalation rules.
  - **AI Bill Scanner** using Tesseract OCR + file-hash/invoice duplicate detection.
  - **Statistical Budget Forecasting & Expense Anomaly Insights**.
- **Real-Time & Scheduled Automation**: Authenticated Socket.IO rooms for chat/alerts and `node-cron` jobs for overdue invoices and pass expirations.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts, Lucide Icons, Socket.IO Client, i18next |
| **Backend** | Node.js, Express.js, TypeScript, Mongoose ODM, Socket.IO, JWT + Refresh Token Rotation, bcryptjs, Multer, Node Cron, Nodemailer, PDFKit, ExcelJS, Swagger/OpenAPI |
| **Database** | MongoDB (`smart_flat_management`) |
| **AI & OCR** | Tesseract.js OCR, Optional Gemini / OpenAI APIs, Optional Python FastAPI microservice (`ai-service/`), built-in deterministic fallbacks |
| **Payments** | Razorpay Test Mode (signature & webhook verification) + Offline Cash / UPI / Bank Transfer recording |
| **Testing** | Vitest, Supertest, MongoDB Memory Server, React Testing Library, Playwright |

---

## Project Structure

```text
smart-flat-management/
├── client/                  # React + Vite + TypeScript frontend
├── server/                  # Express + TypeScript + Mongoose + Socket.IO backend
│   ├── src/config/          # Env validation, logger, MongoDB connection
│   ├── src/models/          # Mongoose schemas & compound indexes
│   ├── src/middleware/      # JWT auth, society/wing/flat isolation, Multer uploads
│   ├── src/routes/          # REST API endpoints (/api/*)
│   ├── src/services/        # AI, Razorpay, PDF receipts, Excel/CSV exports, notifications
│   ├── src/sockets/         # Authenticated Socket.IO rooms
│   ├── src/jobs/            # Scheduled cron tasks
│   └── src/seeds/           # Idempotent demo dataset seeder
├── ai-service/              # Optional Python FastAPI AI microservice
├── docs/                    # Postman collection & API assets
├── scripts/                 # Environment secret & .env setup script
├── tests/e2e/               # Playwright end-to-end tests
├── docker-compose.yml       # Docker deployment stack
└── LICENSE                  # MIT License
```

---

## Quick Start (Windows / Local Development)

### Prerequisites
- **Node.js** v20+ LTS (`v22.15.0` tested)
- **MongoDB Community Server** (running on `mongodb://127.0.0.1:27017`) & **MongoDB Compass**
- **Git**

### 1. Clone & Install Dependencies
```powershell
git clone https://github.com/princegoti13/smart_flat_management.git
cd smart_flat_management
npm run install:all
```

### 2. Generate Environment Files & Secrets
```powershell
npm run setup
```
This creates `.env`, `server/.env`, and `client/.env` with secure random JWT secrets and a generated demo password (`MAIN_PRESIDENT_PASSWORD` inside `server/.env`).

### 3. Seed Demo Data (Optional for Testing)
Make sure MongoDB is running, then run:
```powershell
npm run seed
```
This idempotently seeds **1 demo society** (`Green Valley Residency`), **4 wings (A–D)**, **20 floors**, **80 flats**, **12 months** of historical maintenance/income/expenses, and **20 service workers**.

### 4. Start Development Servers
```powershell
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000/api`
- **Swagger API Docs**: `http://localhost:5000/api/docs`

### 5. Optional Python AI Service
```powershell
pip install -r ai-service/requirements.txt
npm run dev:ai
```

---

## Demo Login Accounts

Password for all demo accounts is stored in `MAIN_PRESIDENT_PASSWORD` inside `server/.env` after running `npm run setup`.

| Role | Email |
| --- | --- |
| **Main President** | `president@greenvalley.demo` |
| **Wing A–D Presidents** | `winga@greenvalley.demo` ... `wingd@greenvalley.demo` |
| **Flat Member (Owner A-101)** | `member.a101@greenvalley.demo` |
| **Flat Member (Tenant A-104)** | `tenant.a104@greenvalley.demo` |

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run install:all` | Install dependencies for root, `server/`, and `client/` |
| `npm run setup` | Generate `.env` files and secure random secrets |
| `npm run seed` | Populate demo society data in MongoDB (idempotent) |
| `npm run dev` | Run backend and frontend concurrently |
| `npm run build` | Compile production builds for server and client |
| `npm run typecheck` | Run TypeScript checks across server and client |
| `npm run lint` | Run ESLint across server and client |
| `npm run test` | Run backend and frontend Vitest suites |
| `npm run test:e2e` | Run Playwright end-to-end tests |

---

## Security & Privacy Highlights

- Passwords hashed with `bcryptjs`; JWT access tokens paired with rotating refresh sessions (`refresh_sessions`).
- Strict server-side isolation checking `societyId`, `wingId`, and `flatId` on every request and Socket.IO room.
- Helmet security headers, strict CORS, `express-mongo-sanitize`, Zod validation, rate limiting, and authenticated-only file downloads (`/api/documents/file/:filename`).
- Never commit `.env` files—`.gitignore` excludes all `.env` files, `node_modules/`, `dist/`, and uploaded user files.

---

## Docker Support

```powershell
docker compose up --build
```

---

## Troubleshooting

- **MongoDB connection refused**: Start the Windows MongoDB service (`Start-Service MongoDB`) or verify `MONGODB_URI` in `server/.env`.
- **Port 5000 already in use**: Change `PORT` in `server/.env` and update `VITE_API_URL` / `VITE_SOCKET_URL` in `client/.env`.
- **Missing Razorpay / SMTP / OpenAI / Gemini keys**: External integrations are optional; the app disables them gracefully while keeping offline payment verification, in-app notifications, Tesseract OCR, and rule-based AI active.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.

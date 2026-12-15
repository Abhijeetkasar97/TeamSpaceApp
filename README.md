# TeamSpace — Full-Stack Team Collaboration & Project Management Platform

**TeamSpace** is a modern, production-ready full-stack team collaboration and project management platform built with React, Vite, Redux Toolkit, Tailwind CSS, Node.js, Express, MongoDB, Mongoose, and Socket.IO.

---

## Key Features

- **Authentication & RBAC:** JWT access + refresh token rotation, password hashing with bcrypt, forgot/reset password via Nodemailer, profile & avatar management, and role-based access control (`Super Admin`, `Admin`, `Team Manager`, `Project Manager`, `Team Member`).
- **Team Management & Invitations:** Create/edit/archive teams, invite members via email and in-app notifications, accept/reject invitations, assign team roles, team activity history, and team-specific dashboards.
- **Project Management:** Create/edit/archive projects, assign project managers and members, track status (`Planning`, `Active`, `On Hold`, `Completed`, `Cancelled`), priorities, start/end dates, milestones, and auto-calculated completion progress.
- **Task Management & Real-Time Kanban Board:** Drag-and-drop Kanban board (`To Do`, `In Progress`, `In Review`, `Completed`) + list view, subtasks, comments, file attachments, dependencies, labels, deadlines, and live Socket.IO synchronization across users.
- **Real-Time Communication:** Socket.IO direct messages, group chats, team channels, and project rooms with typing indicators, online/offline presence, read receipts, unread counts, and MongoDB persistence.
- **Dashboard & Analytics:** Real-time KPI summary cards and interactive Recharts visualizations (task distribution, priority breakdown, project progress, team productivity, upcoming deadlines, recent activities).
- **Calendar Management:** Monthly, weekly, and daily calendar views unifying custom events, project deadlines, task deadlines, and milestones.
- **Notifications:** Real-time Socket.IO alerts, unread filter, mark all as read, deadline reminder checks, and customizable notification preferences.
- **File Management:** Upload, preview, share, download, and delete project/task/team files with Cloudinary integration (and automatic local storage fallback in development).
- **Extensible AI Assistant:** AI task description generator, project planning assistant, subtask breakdown, meeting notes summarizer, live project status summaries, productivity insights, and deadline risk identification (supports Gemini / OpenAI with deterministic workspace fallback).
- **Modern SaaS UI:** Light and dark themes, responsive collapsible sidebar, loading skeletons, empty/error states, confirmation dialogs, and toast notifications.

---

## Project Structure

```text
TeamSpaceApp/
├── frontend/
│   ├── src/
│   │   ├── components/       # Navbar, Sidebar, ProtectedRoute, reusable UI primitives
│   │   ├── layouts/          # AppLayout (with Socket.IO sync) & AuthLayout
│   │   ├── pages/            # Dashboard, Teams, Projects, TaskBoard, Chat, Calendar, Workspace, Analytics, AI, etc.
│   │   ├── redux/            # Redux Toolkit store and slices
│   │   ├── services/         # Axios client (auto token refresh) & Socket.IO client
│   │   └── test/             # Vitest + React Testing Library specs
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/           # env, MongoDB connection, Cloudinary, Swagger OpenAPI
│   │   ├── controllers/      # Route controllers for all modules
│   │   ├── middleware/       # Auth, RBAC, membership checks, Zod validation, Multer, error handling
│   │   ├── models/           # 15 Mongoose schemas with indexes & validation
│   │   ├── routes/           # Modular Express routers
│   │   ├── services/         # Email, Upload, Notifications, ActivityLog, AI providers
│   │   ├── sockets/          # Authenticated Socket.IO server & room authorization
│   │   ├── utils/            # ApiError, ApiResponse, JWT, Pagination
│   │   └── validators/       # Zod request schemas
│   ├── tests/                # Supertest + Vitest integration tests
│   ├── .env.example
│   └── package.json
├── netlify.toml
├── render.yaml
└── package.json
```

---

## Local Setup & Installation

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy the example environment files and fill in your values:

- `backend/.env` (from `backend/.env.example`)
- `frontend/.env` (from `frontend/.env.example`)

#### Database Setup (MongoDB Atlas or Local)
1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/atlas), add a database user, and whitelist your IP (or `0.0.0.0/0` for Render).
2. Set `MONGO_URI` in `backend/.env`.
3. For quick local testing without a local `mongod` server, set `USE_IN_MEMORY_DB=true` in `backend/.env` (`NODE_ENV=development` also falls back to an in-memory MongoDB automatically if no local MongoDB daemon is running).

### 3. Run Development Servers

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`
- Swagger API Docs: `http://localhost:5000/api/docs`

---

## Testing, Linting, and Building

```bash
# Run all backend Supertest API tests and frontend Vitest tests
npm test

# Lint frontend code
npm run lint

# Build frontend for production
npm run build
```

---

## Deployment

### Backend on Render (`render.yaml`)
1. Connect this repository to Render as a Web Service using `render.yaml` (`rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`).
2. Configure environment variables (`MONGO_URI`, `CLIENT_URL` pointing to your Netlify URL, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and optional Cloudinary/SMTP/AI keys).
3. Health check path: `/api/health`.

### Frontend on Netlify (`netlify.toml`)
1. Connect this repository to Netlify (`netlify.toml` sets `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and SPA redirects).
2. Add environment variables in Netlify:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`

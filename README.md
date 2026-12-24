# Workbridge

Workbridge is a capstone and portfolio workspace for direct client–freelancer projects. Clients and freelancers can coordinate projects, milestone deliverables, reviews, and time entries. **Escrow is simulated for demonstration; no real money is charged or transferred.**

## Technology

- Node.js 22.12 or newer
- Frontend runtime: React 19, React DOM 19, GSAP, `@gsap/react`, and Motion
- Frontend tooling: Vite 8, `@vitejs/plugin-react`, Vite DevTools, and ESLint
- Backend: Express 5, `mysql2`, `bcryptjs`, `jsonwebtoken`, and Multer
- Database: MySQL or MariaDB with InnoDB
- Uploads: local disk under `server/uploads/`

Versions and dependency ranges are recorded in `client/package.json` and `server/package.json`.

## Features

**Clients** can register and sign in, browse freelancer profiles, post and manage one-time or hourly jobs, review proposals and attached resumes, shortlist or reject applicants, hire a freelancer into a project, and optionally create an unfunded initial milestone. They receive in-app notifications for proposals and submitted milestones. They can also manage assigned projects, scope and fund milestones in the simulated escrow ledger, review deliverables, approve or request revisions, and manage their profile and account.

**Freelancers** can register and sign in, browse and search open jobs, submit and manage proposals with an optional PDF, DOC, or DOCX resume, share profile skills, portfolio, hourly rate, and availability, and receive notifications for new jobs and hires. They can view assigned projects and milestones, submit deliverables, log and manage project time, and manage their account.

Both roles can view project details and accessible milestone/review information. Avatar files are private and served only to the owner, project participants, and clients viewing freelancer profiles.

## Local setup

1. Install Node.js 22.12 or newer and MySQL/MariaDB (XAMPP is suitable for local development).
2. Clone this repository and install the dependencies:

   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

3. Create the `workbridge` database. For a fresh database, import `server/schema.sql` using phpMyAdmin or the MySQL client.

   For an existing Workbridge database created before profile and job-board fields, apply the migrations in order from the repository root. Apply each migration once:

   ```bash
   mysql -u root -p workbridge < server/migrations/001_add_profile_fields.sql
   mysql -u root -p workbridge < server/migrations/002_add_jobs_and_proposals.sql
   mysql -u root -p workbridge < server/migrations/003_add_resume_payment_notifications.sql
   ```

   Skip migrations for a fresh database initialized from the current `server/schema.sql`, because it already includes those fields and tables.

4. Copy `server/.env.example` to `server/.env` and set the local database credentials and a unique `JWT_SECRET`. The backend reads this file using Node's native environment-file support. Production startup requires `JWT_SECRET`; local development warns and uses an insecure development-only fallback if it is missing.

5. In one terminal, run the backend:

   ```bash
   cd server
   node server.js
   ```

6. In another terminal, run the Vite frontend:

   ```bash
   cd client
   npm run dev
   ```

   Vite proxies `/api` to `http://localhost:3000`. Leave `VITE_API_BASE_URL` empty locally to use this proxy. Set `CLIENT_ORIGIN` to one or more comma-separated exact origins when accessing the API directly from a browser instead of through that proxy.

7. With MySQL/MariaDB and the backend running, run the self-cleaning API smoke test from the repository root:

   ```bash
   node server/scripts/smoke-test.mjs
   ```

   The script creates uniquely named temporary accounts and removes its test projects, accounts, and uploaded files in cleanup.

## API overview

- **Authentication and profile:** `POST /api/register`, `POST /api/login`, `GET /api/me`, `PATCH /api/me`, `PATCH /api/me/password`, `DELETE /api/me`
- **Avatars:** `POST /api/me/avatar`, `DELETE /api/me/avatar`, `GET /api/users/:id/avatar`
- **Freelancers and profiles:** `GET /api/freelancers`, `GET /api/freelancers/:id`
- **Job board:** `POST /api/jobs` (optional `paymentType: 'One-time' | 'Hourly'`, `estimatedHours`), `GET /api/jobs/mine`, `GET /api/jobs` (freelancer search with `q`, `category`, `minBudget`, `maxBudget`, and `sort=newest|budget_high|budget_low|deadline`), `GET/PATCH/DELETE /api/jobs/:id`
- **Proposals, resumes, and hiring:** `POST /api/jobs/:id/proposals` (optional PDF/DOC/DOCX `resume` upload), `GET /api/proposals/mine`, `DELETE /api/proposals/:id`, `GET /api/jobs/:id/proposals`, `GET /api/proposals/:id/resume` (owning client only), `PATCH /api/proposals/:id`, `POST /api/proposals/:id/accept`
- **Notifications:** `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications/:id`
- **Projects:** `GET /api/projects`, `POST /api/projects`, `GET/PATCH/DELETE /api/projects/:id`
- **Milestones and simulated escrow:** `POST /api/projects/:id/milestones`, `PATCH/DELETE /api/milestones/:id`, `POST /api/milestones/:id/fund`
- **Deliverables and reviews:** `POST /api/milestones/:id/submissions`, `GET /api/milestones/:id/submissions`, `GET /api/submissions/:id/download`, `GET/POST /api/milestones/:id/reviews`
- **Time entries:** `POST /api/projects/:id/time-entries`, `PATCH/DELETE /api/time-entries/:id`
- **Health:** `GET /api/health`

Routes enforce JWT authentication, role checks, and resource ownership where applicable. Resume downloads are restricted to the client who owns the proposal's job. Hiring atomically accepts one proposal, rejects competing pending or shortlisted proposals, marks the job hired, and creates its project; an optional initial milestone is pending and unfunded. Hourly jobs can use estimated hours to calculate that initial milestone amount. Login and registration are rate limited. Uploaded deliverables are limited to 10 MB, resumes to 5 MB, and avatars to 2 MB.

## Deployment

Set `VITE_API_BASE_URL` to the live API origin at frontend build time when the frontend and API use separate domains. Production hosting and environment provisioning remain pending. No hosted production URL or payment processor is configured; escrow remains simulated.

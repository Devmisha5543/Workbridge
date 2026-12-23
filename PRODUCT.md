# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Co-primary (`freelancer`):** Independent freelancers coordinating directly with repeat clients — tracking assigned projects, submitting milestone deliverables, logging project hours, and following milestone review and escrow release status.
- **Co-primary (`client`):** Repeat clients working directly with known freelancers — creating projects, assigning freelancers, scoping and funding milestones, downloading deliverables, and approving submissions or requesting revisions.

## Product Purpose

Workbridge is an academic/portfolio/capstone web application demonstrating full-stack milestone-based project management and simulated escrow workflows between freelancers and clients.

Success means demonstrating the complete, role-gated lifecycle cleanly end to end: registration and login, direct client–freelancer project assignment, milestone creation and simulated escrow funding, deliverable file uploads/downloads, time entry logging, milestone review with revision loops, and atomic simulated escrow release on approval.

## Positioning

Unlike open freelance marketplaces (e.g., Upwork) that center on discovery, job boards, proposals, and chat, Workbridge narrows to the direct working relationship between an independent freelancer and a repeat client. Its core mechanism is a structured, state-enforced milestone ledger: funded simulated escrow → uploaded deliverable → client review → released escrow (or mandatory revision feedback), paired with project-level time tracking.

Because it is a capstone/portfolio project, escrow is explicitly simulated rather than backed by a live payment processor.

## Operating Context

- Full-stack web application with a Vite + React 19 frontend (`client/`) proxying `/api` requests to an Express 5 + MySQL backend (`server/server.js`) with local disk uploads (`server/uploads/`).
- Every workflow is gated by JWT authentication, role (`client` or `freelancer`), and project ownership checks enforced server-side.
- English language only; monetary amounts formatted in USD (`$`).

## Capabilities and Constraints

### Confirmed Capabilities (`server/server.js`, `server/schema.sql`)

- **Authentication & roles:** Register (`client` or `freelancer`), log in with `bcryptjs` password hashing (6-character minimum, 72-byte max) and JWT auth, and fetch current user via `/api/me`.
- **Projects:** Clients list registered freelancers and create assigned projects (`title`, `description`, statuses: `In Progress`, `Completed`, `Cancelled`). Both participants list and view details for their own projects.
- **Milestones:** Clients create milestones per project (`title`, `description`, `amount > 0`, optional `due_date`) progressing through `Pending`, `Funded`, `Submitted`, `Approved`, and `Revision Requested`.
- **Simulated escrow (`escrow_payment`):** One-to-one ledger record per milestone (`Pending`, `Funded`, `Released`, `Refunded`). Before a milestone is funded no `escrow_payment` row exists yet, so `escrow_status` is `null` in the project detail response (the UI should render this clearly as unfunded / pending funding). Clients fund milestones; approving a `Submitted` milestone atomically releases its `Funded` escrow record.
- **Work submissions:** Freelancers attach deliverable files (`pdf`, `doc`, `docx`, `txt`, `png`, `jpg`, `jpeg`, `zip`; max 10 MB) with optional notes. Authorized project participants can list and safely download files.
- **Time tracking:** Freelancers log time entries per project (`hours > 0`, `description`, `work_date`).
- **Reviews:** Clients review `Submitted` milestones with `Approved` (releasing escrow) or `Revision Requested` (feedback text required).

### Durable Scope Constraints

- Stay within the current backend API scope: simulated escrow only, no real payment gateway (e.g., Stripe) or payouts.
- No marketplace discovery, job board, bidding/proposals, invoicing, notifications, password reset, or in-app messaging/chat.
- Do not imply or fake backend mutations that have no API route (e.g., editing/deleting projects or milestones, triggering escrow refunds via API, or account profile editing).

### Terminology

Preserve the exact roles, entities, and lifecycle status labels used by the schema and API: `client`, `freelancer`, `project`, `milestone`, `escrow` (labeled as simulated), `work submission`, `time entry`, `review`, `Pending`, `Funded`, `Submitted`, `Approved`, `Revision Requested`, `Released`, `Refunded`, `In Progress`, `Completed`, `Cancelled`.

## Brand Commitments

- **Name:** Workbridge (from `README.md`).
- **Language & currency:** English only; USD (`$`).
- **Truthfulness rules:** Explicitly label escrow as simulated. Do not fabricate testimonials, user counts, usage metrics, partner logos, press mentions, or live payment/compliance claims.
- **Existing design file:** `DESIGN.md` exists in the repository root and was not modified during `init`.

## Evidence on Hand

- `server/schema.sql` — 9 MySQL InnoDB tables defining the domain model.
- `server/server.js` — 16 Express REST endpoints implementing auth, projects, milestones, simulated escrow funding/release, file uploads/downloads, time entries, and reviews.
- `client/` — Default Vite + React 19 starter scaffold; no product UI screens built yet.
- **Absences (do not fabricate):** No documented seed/demo accounts, no testimonials or customer quotes, no analytics or adoption numbers, no live deployment URL, no payment processor integration, and no legal/terms/privacy documents.

## Product Principles

1. **Truthful lifecycle state:** Make the exact state of every project, milestone, and simulated escrow record unmistakable so freelancers and clients always know who owes the next action.
2. **Label simulation honestly:** Clearly mark escrow funding, balances, and releases as simulated so portfolio evaluators and users never confuse demonstration state with real money movement.
3. **Focus on the direct repeat workflow:** Prioritize fast access to active projects, next actions by role, deliverables, and time logs over marketplace clutter.
4. **Respect server-enforced rules and roles:** Expose actions appropriate to the active role (`freelancer` vs. `client`) and surface constraints clearly up front (10 MB upload cap, allowed file types, required feedback for revisions, funded escrow required before release).
5. **No fabricated proof:** Keep all UI copy grounded in verified product functionality without invented customers, metrics, or unbuilt features.

## Accessibility & Inclusion

- Target **WCAG 2.1 AA** baseline: full keyboard navigation across forms, tables, and actions; visible focus indicators; semantic HTML with associated labels and error messages; and AA-compliant text and UI contrast.

# AUST Robotics Club Management System

> **AUSTRC Management System** — the central web platform for AUST Robotics Club, unifying event operations and club administration in one secure, modular application.

---

## Overview

A single React frontend and a single Express backend, organised into three independently maintainable areas that sit on top of one governed Neon PostgreSQL database.

| Area | Responsibility |
| --- | --- |
| **Event Management** | The complete participant journey — events, segments, dynamic registration, QR services, attendance, results, certificates. |
| **Administration** | Internal club operations — recruitment forms, application review, executive panels, member history, teams, tasks, bulk email. |
| **Shared Features** | Cross-module functionality — authentication, RBAC, database access, files, email, documents, and shared UI primitives. |

Event Management and Administration never depend on each other directly; both build on Shared Features.

---

## Tech stack

**Frontend** — React 19, Vite 8, React Router 6, Tailwind CSS v4, Lucide React
**Backend** — Node.js, Express 4, ES Modules
**Database** — Neon PostgreSQL (via `pg`)

> This project uses **PostgreSQL only**. Do not introduce MySQL syntax.

---

## Getting started

### Prerequisites

- Node.js 24
- A Neon PostgreSQL connection string

### Installation

```bash
git clone https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System.git
cd AUST-Robotics-Club-Management-System
npm ci
```

### Environment

Copy the example file and fill in your own values:

```bash
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Use `/api` through the Vite proxy |
| `PORT` | Backend port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `CLIENT_URL` | Frontend origin allowed by CORS, e.g. `http://localhost:5173` |
| `DATABASE_URL` | Use an isolated Neon branch or disposable local PostgreSQL database |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Temporary provisioning values. Use a verified address and a unique password of 12–256 characters. |
| `STORAGE_DIR` | Private persistent file directory. The development default is `.club-storage`. |
| `SMTP_URL`, `MAIL_FROM` | Provide both for delivery. Leave both empty to inspect queued campaign and event messages in Settings. |
| `VERIFY_EMAIL` | Leave false for isolated development without SMTP. Production always requires email verification for signup. |
| `CERT_FONT` | Optional path to a font supporting recipient names. |

`.env` is gitignored and must never be committed.

### Running

On a blank database only, apply `database/schema/current_schema.sql` once. Run `npm run db:check` to verify connectivity, column definitions and foreign keys. Run `npm run provision` once to grant administrator access. **This resets the password if that local account already exists.** Remove both ADMIN variables afterwards. Never use production data for local testing. Workers automatically process outstanding campaigns and certificates when the server starts.

Start the frontend and backend in separate terminals. Open http://localhost:5173 and sign in with the provisioned account. See the [workflow checklist](docs/INTEGRATION.md) for role setup and automated tests.

```bash
npm run dev          # frontend  -> http://localhost:5173
npm run server:dev   # backend   -> http://localhost:5000
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |
| `npm run server` | Start the Express backend |
| `npm run server:dev` | Start the backend with nodemon |

> **Windows note:** if PowerShell blocks `npm` with an execution-policy error, run commands through `cmd /c "npm run dev"` or invoke Node directly.

---

## Project structure

```text
AUST-Robotics-Club-Management-System/
│
├── src/                          # Root frontend: composition only
│   ├── main.jsx                  # Entry point + providers
│   ├── App.jsx
│   ├── routes/AppRoutes.jsx      # Composes module routes
│   ├── layouts/                  # MainLayout (app shell), AuthLayout
│   ├── pages/                    # Landing, Dashboard
│   ├── components/               # Public navbar/footer
│   └── styles/design-tokens.css  # Design tokens (Tailwind @theme)
│
├── server/                       # Root backend: bootstrap only
│   ├── server.js                 # Startup
│   ├── app.js                    # Express app, CORS, JSON, routes
│   ├── routes.js                 # Route aggregation
│   └── config/env.js
│
├── event-management/
│   ├── frontend/                 # pages, components, hooks, routes, services, utils
│   └── backend/                  # controllers, routes, services, repositories, validators, models
│
├── administration/
│   ├── frontend/
│   └── backend/
│
├── shared-features/
│   ├── frontend/                 # components, auth, hooks, services, utils
│   └── backend/                  # auth, middleware, database, email, files, permissions, utils
│
├── database/                     # Schema contract, rules, ownership, migrations
├── docs/design/                  # Design, motion and component standards
└── AGENTS.md                     # Contributor + AI agent contract
```

### Where code belongs

| Type of work | Location |
| --- | --- |
| Event feature | `event-management/frontend` · `event-management/backend` |
| Administration feature | `administration/frontend` · `administration/backend` |
| Reusable across modules | `shared-features/` |
| App-wide composition only | `src/` · `server/` |

---

## Database

One central Neon PostgreSQL database with an approved **56-table** architecture:

| Group | Prefix | Tables |
| --- | --- | --- |
| Shared / Core | `core_*`, `infra_*` | 14 |
| Event Management | `evt_*` | 20 |
| Administration | `adm_*` | 22 |

**Dependency rules**

```text
Allowed:    evt_* → core_*/infra_*      adm_* → core_*/infra_*
Forbidden:  evt_* ↔ adm_*               core_*/infra_* → evt_*/adm_*
```

**Identity model** — these are three distinct concepts and must never be merged:

- `core_users` — a system account
- `core_members` — an official AUSTRC club member
- `evt_participants` — an event participant

### Before any database work

Read, in order:

1. [`database/README.md`](database/README.md)
2. [`database/DATABASE_SCHEMA.md`](database/DATABASE_SCHEMA.md)
3. [`database/DATABASE_RULES.md`](database/DATABASE_RULES.md)
4. [`database/TABLE_OWNERSHIP.md`](database/TABLE_OWNERSHIP.md)
5. [`database/CHANGELOG.md`](database/CHANGELOG.md)
6. [`database/schema/current_schema.sql`](database/schema/current_schema.sql)

> **Never create a table because a feature needs storage.** Search the existing schema first. New or breaking schema changes require a written proposal and human approval, then a migration under `database/migrations/{shared,event,administration}/`.

---

## Design system

The UI follows a single approved visual language — a premium dark robotics control-system interface.

| Token | Value |
| --- | --- |
| Deep AUSTRC Green | `#006838` |
| Bright AUSTRC Green | `#39B54A` |

Design tokens live in [`src/styles/design-tokens.css`](src/styles/design-tokens.css) and are declared inside Tailwind's `@theme`, so each token is both a CSS variable and a generated utility (e.g. `--color-brand-500` → `bg-brand-500`).

Before building UI, read:

1. [`docs/design/DESIGN_SYSTEM.md`](docs/design/DESIGN_SYSTEM.md)
2. [`docs/design/MOTION_SYSTEM.md`](docs/design/MOTION_SYSTEM.md)
3. [`docs/design/COMPONENT_STANDARDS.md`](docs/design/COMPONENT_STANDARDS.md)

Rules of thumb: reuse shared primitives before creating new ones, consume tokens instead of hardcoded colors, use one icon family (Lucide), respect `prefers-reduced-motion`, and implement loading / empty / error states.

---

## Integrated workflows

Read the [PR review, 21-package acceptance map, setup instructions and release checks](docs/INTEGRATION.md). Configure the database, administrator, SMTP sender and persistent file storage before rollout. The server runs the certificate and delivery workers.

## Security guidelines

- Use parameterized SQL — never concatenate user input into queries.
- Enforce authentication, permissions and resource ownership on the **backend**.
- Never trust a client-supplied role or user ID.
- Never commit `.env`, credentials, tokens or password hashes.
- Normalize account emails consistently (trim → lowercase → validate).
- Preserve history — do not overwrite panel memberships, results, task submissions or status history.

---

## Contributing

1. Read [`AGENTS.md`](AGENTS.md) — the primary contract for contributors and AI agents.
2. Identify the owning module before writing code.
3. Reuse Shared Features instead of duplicating logic.
4. Never introduce an Event ↔ Administration dependency.
5. Run `npm run lint` and `npm run build` before opening a PR.
6. Update database documentation whenever an approved schema change ships.

---

## License

Internal project of AUST Robotics Club. All rights reserved.

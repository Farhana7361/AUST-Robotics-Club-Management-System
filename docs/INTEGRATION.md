# Club workflow integration and release checks

## Review decisions

The three handover documents define 9 Event packages and 12 Administration packages. The package counts below measure scope touched by each submission. A partly implemented package counts as touched. Do not sum the counts across PRs. The Event stack #11 includes #10 and #9. All 11 heads compiled with the baseline frontend dependencies. Lint failed on #8, #9, #10 and #11. These checks alone cannot establish that an API is safe to expose.

Each head was rejected for a direct merge as submitted. The combined branch incorporates selected code from #2 and #9 through #11 with attribution below. All other workflows use separate implementations on the existing Express, React and PostgreSQL architecture. No production data migrations are needed.

| PR and reviewed commit | Packages touched | Review finding and disposition |
| --- | --- | --- |
| #2 4c9d131 | A4–6 (3) | Substantial panel, position, team, membership and certificate screens and APIs. Routes expose writes without a guard and issuance is manual. Retained panel code behind authorization and added a generation worker. |
| #3 03df994 | E1 (1) | Event insert, lookup and list helpers. Creates a second pool alongside db.js and has no mounted event API. Kept one shared pool. |
| #4 c74203e | E1 (1) | Adds a simulated list to the foundation. Replaced with a database-backed list. |
| #5 6f3e981 | E2–3 (2) | Mock fields, timer and no registration API. Also removes the environment example. Replaced. |
| #6 77efbb8 | A10–11 (2) | Submission and review UI, file and API work. Fallback identities and a competing task router prevent a safe merge. Reimplemented around verified assignments. |
| #8 4e43cb6 | A1–3 (3) | Broad builder, response and review work. Owner and reviewer can fall back to another user. Introduces a separate Prisma path. Reimplemented with authenticated ownership and pg. |
| #9 43972b6 | E1–3 (3) | Strong field editor, validation and snapshots. Registration trusts supplied identity and omits segment enrollment and capacity. Retained builder and validation through #11. |
| #10 f360681 | E1–3, E5 (4 cumulative) | Adds event editing, sessions, staff and attendance. Segment lookup is read-only and the operator fallback trusts input. Retained scheduling and staff work with route guards. |
| #11 d425b54 | E1–3, E5, E8–9 (6 cumulative) | Eligibility and records plus certificate lookup. No private full journey or generated download. Integrated selected components, replaced the portal and added document generation. |
| #12 6ed8c3a | A8–9 (2) | Substantial hierarchy, multi-assignment, transitions and tests. Production auth explicitly refuses requests and the router overlaps #6. Implemented a single permission-checked task workflow. |
| #13 b103097 | E4, E7 (2) | QR and notification handlers are unmounted. No atomic single-use flow connected to registration. Replaced with a row-locked scanner and transactional message queue. |

The largest missing end-to-end paths were E6 result revision and publication, A7 email campaigns, A12 threaded comments, and E9 participant ownership across the journey. Shared authentication, files, document generation and delivery were explicitly postponed in the distribution document but are needed by the two functional briefs.

## Where to verify the 21 packages

| Package | UI and behavior |
| --- | --- |
| E1 | Events → Event details → Operations. Edit dates, registration window, status, capacity and ordered segments. Archive instead of deleting history. |
| E2 | My events → Register and Operations → Registration decisions. Authenticated identity, capacity and segment checks, approval, rejection, cancellation and completion. |
| E3 | Event details → Registration form. Edit field types, order, validation and options. Review stored answer snapshots under Submissions. |
| E4 | Operations → Event services and QR station. Approval issues a pass. Reissue rotates it. Revocation and expiry block use. Single-use and repeatable services share the pass. |
| E5 | Event details → Sessions, Staff, Attendance. Operators need an active EVENT_STAFF assignment on that event. QR and manual attendance share the roster. |
| E6 | Operations → Results & revisions. Record score, marks, time, text and rank. Changes require reasons and participants see published results only. |
| E7 | Operations → Recent notifications. Registration, decision, result and PDF messages enter the common delivery queue. |
| E8 | Event details → Certificates. Check eligibility, snapshots and document availability. |
| E9 | My events. Inspect past registrations, QR, segments, attendance, published placements and download links. |
| A1 | Forms & applications. Create a form, edit its window, change field order and disable old questions to preserve answers. |
| A2 | Apply, select multiple answers, attach files, inspect history or withdraw before review. |
| A3 | Application review. Review, select or reject with remarks. The applicant sees the decision timeline. |
| A4 | Executive panels. Manage terms, positions and teams. |
| A5 | Club administration → Link account, then Member history. Assign official members to a term without replacing earlier roles. |
| A6 | Panel certificates. End-of-term worker creates one certificate per non-void membership and keeps name, position, term and team snapshots. |
| A7 | Email campaigns. Choose active members or filter by form and decision. Optionally narrow by email and inspect delivery per recipient. |
| A8 | Team tasks. Leaders create and edit work, set deadlines, add or remove assignees. Retain completed tasks for history. |
| A9 | Progress & history. TODO, IN_PROGRESS, BLOCKED and DONE with actor, timestamp and reason. Leaders confirm completion. |
| A10 | Each assignee submits text, a web link or files. New versions follow revision requests. |
| A11 | Review a submitted version, approve it or request changes with remarks. Prior versions stay visible. |
| A12 | Discussion supports chronological comments and parent references. |

## Deployment and operations

1. Use Node 24 and npm ci. Copy .env.example to .env outside version control. Supply the pooled Neon DATABASE_URL. Keep VITE_API_BASE_URL at /api for same-origin service. Set CLIENT_URL to the actual HTTPS origin and NODE_ENV to production at runtime. Build with npm run build and start with npm start. Development uses npm run dev and npm run server in separate terminals.
2. Run npm run provision once with ADMIN_EMAIL and ADMIN_PASSWORD supplied by the deployment secret manager. This creates or resets the named local account and grants the global club.manage permission. It also seeds EVENT_STAFF. Only use a verified administrator address. Remove provisioning variables afterwards. No credentials or roles are seeded by server startup.
3. Run one long-lived server. Sessions and signup challenges live in memory and expire on restart. HTTPS is required for production cookies and camera scans. Configure the reverse proxy and request limits for your deployment. Production signup requires SMTP_URL and MAIL_FROM. Development can enable the same check with VERIFY_EMAIL=true. Do not connect a development instance to a live database.
4. Set STORAGE_DIR to a private, backed-up persistent directory outside the public and source directories. The default is for local development. Uploads are limited to 5 MB per file. Supply CERT_FONT as a local font path for names outside the built-in font coverage. Confirm fonts and certificate layout using actual club names before launch.
5. Link verified official accounts to members. Configure Director and Assistant Director positions with task assignment enabled. Give them larger hierarchy numbers than junior positions, which need positive ranks and assignment disabled. Active dates, term and team must match. Assign event operators separately on the event staff screen.
6. Review pending queues before starting workers on an existing database. The server checks certificate and campaign work every 30 seconds. Completion qualifies for participation when attendance exists or there are no sessions. Published ranks 1–3 qualify for placement certificates. Term end or archive triggers panel issuance. Verify these policy defaults with club leadership. Revise or revoke previously issued awards manually after corrections. SMTP delivery can retry up to three times. A server interruption after SMTP acceptance can cause a duplicate delivery.

## Verification and limits

Initialize a new disposable local PostgreSQL database with database/schema/current_schema.sql. Set CLUB_TEST_DATABASE to its localhost URL and run npm test. The suite inserts fixtures and must only run against a fresh throwaway database. Without the variable the test skips. Run npm run lint and npm run build as separate checks.

The integration suite exercises registration validation, capacity, approval, staff assignment, concurrent single-use scans, attendance, results, certificate privacy, multi-select answers, reviews, campaigns, panel history, tasks, file access, retry handling and email verification. A test sender captures messages without contacting real recipients. Browser smoke checks covered 17 desktop routes and six mobile widths. They did not exercise every button or a physical camera.

Live Neon checks used read-only queries. The 56 tables matched the baseline by column order, name, PostgreSQL type and nullability. This does not verify all indexes, triggers, live writes or the deployed server's network path. Before launch test the deployment on an isolated Neon branch, verify real SMTP delivery with a controlled recipient, review access assignments, test camera permissions and persistence across restarts. Load testing, file malware scanning, cleanup of orphaned files, distributed sessions and end-to-end real provider verification remain outside the tested baseline.

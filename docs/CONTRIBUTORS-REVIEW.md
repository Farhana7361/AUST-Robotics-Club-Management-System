# AUSTRC contributor review and handover

Reviewed 11 open PRs by 7 GitHub authors against club main at fdb9b9d after #14. GitHub reported conflicts for all eleven. Integration #14 copied selected work into one commit. It did not merge the original branch histories or close those PRs.

| GitHub author | PR | Scope delivered | Original files unchanged in main / changed in PR | Decision |
|---|---|---|---|---|
| Farhana7361 | #2 | Panel setup, team and position management, member history, panel certificate records | 35/39 | Retain the panel implementation. Protect its routes and automate issuance. |
| neoFlare19 | #3 | Shared pool and event queries | 0/4 | Use the existing pool to avoid competing connections. |
| neoFlare19 | #4 | Event list UI on top of #3 | 0/1 | Replace simulated fetch with database-backed screens. |
| riadekram410 | #5 | Participant form prototype | 0/10 | Replace mock questions and simulated submit with field and registration APIs. |
| ssirajussalikin119 | #6 | Submission versions, attachments and review | 0/21 | Keep the workflow in a unified task API. Replace identity fallback and incompatible routing. |
| imran-saleh110 | #8 | Form editor, applications, response review and upload work | 0/69 | Retain the requested behavior through pg with authenticated ownership. Separate Prisma and owner fallback not adopted. |
| aurnabsleeps | #9 | Event builder, options, validation and answer snapshots | 8/28 | Retain builder and validators. Integrate capacity, authenticated identity and enrollment. |
| aurnabsleeps | #10 | Sessions, event setup, staff assignment and attendance | 7/15 | Retain scheduling and staffing features, restrict operations to authorized accounts. |
| aurnabsleeps | #11 | Certificate eligibility, records and portal lookup | 7/12 | Retain eligibility and certificate management. Replace the portal and implement private PDF delivery. |
| rohan9932 | #12 | Task assignment hierarchy, status history and tests | 1/78 | Replace the development identity and competing task stack. The one shared Button match alone does not establish authorship. |
| eshanintesar | #13 | QR, service configuration and notification handlers | 0/13 | Replace unmounted routes with integrated service and delivery flows and serialized single-use scans. |

Counts compare paths and exact file contents with merged main. The comparison isolates the extra changes in #4 relative to #3, #10 relative to #9 and #11 relative to #10. File counts are not completion percentages. Modified code, adopted concepts and tests can be useful even with zero exact matches. No claim is made about work outside these PRs. Credit for an entire package cannot be inferred from the number of files.

## Remaining work addressed by this update

- E2 and E3 add authenticated registration drafts that restore form answers and segment choices without consuming capacity or triggering messages.
- E4 distinguishes invalid, expired, revoked and already-used passes, including cross-event checks.
- E6 to E9 add result withdrawal with revision history and winner certificate revocation. A completed event finalizes approved registrations in batches. The worker then evaluates and generates eligible certificates.
- A1 to A3 add private drafts, validation on final submission, draft exclusion from campaigns and reviews, form archiving and removal of questions without deleting submitted answers.
- A7 shows sent, failed and total counts alongside recipient delivery.
- A8 to A12 add reversible task archiving, deadline counts and preservation of version and discussion history.

All 21 packages have code paths mapped in INTEGRATION.md. Further release checks are required. Confirm the club's hierarchy and certificate eligibility rules, configure private storage and SMTP, provision authorized users and verify live deployment. Sessions and pending email codes currently require a single server. Validate corrected awards manually after withdrawal. This update does not configure production or migrate the schema.

## Test evidence

Production build, lint and six Node test results passed on an isolated local PostgreSQL database using the repository schema. The six results include the parent suite and five workflow subtests. A Chromium session also saved, refreshed, resumed and submitted both types of draft. No real recipients were contacted. The tests did not operate a physical camera or verify a production deployment.

## Original contributor history

The history merges preserve the original author names, dates and commit IDs for reused work. Only the portions identified below are credited as integrated. The merge results retain the application files from cfe9219. Earlier snapshots include experiments that were replaced during integration.

### rohan9932 — Shared button layout

The inline flex layout and spacing in shared-features/frontend/components/Button.jsx appear in 82dfaf3 (#7, also present in #12) and 43972b6 (#9). Rohan Rahim submitted the earlier matching change. The integrated task workflow is separate. [Original commit](https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System/commit/82dfaf3116e5a1f61e16d3850e065a30686bfa04)

### aurnabsleeps — Event management

The registration form builder, options, validation and answer snapshots come from #9. Event editing, sessions, staffing and attendance draw on #10. Certificate eligibility and record management draw on #11. The integrated routes add authorization and participant ownership. [Original commit](https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System/commit/d425b545894f172aace1083a65dba0e4dcc3674f)

### Farhana7361 — Panel administration and validation

Panel terms, positions, teams, memberships, member history and certificate records draw on #2. The calendar and partial update checks, membership validation, key validation and regression tests draw on acaf729 in #16. The integrated authentication and routing remain in place. [Original commit](https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System/commit/acaf7297f86d746834c9a40d6b2cbe00df09c0a7)

### imran-saleh110 — Administration form validation

After the initial review, the club integrated Imran Saleh's [form metadata validator](https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System/commit/0634edc) and [14 validation tests](https://github.com/webdevaustrc-2025/AUST-Robotics-Club-Management-System/commit/4e43cb6) from PR #8. The authenticated create and edit routes use his validation logic with adaptations for custom categories, current publication states, non-Latin names and stricter date checks. The original branch history preserves his authorship. Its separate Prisma, upload and public submission implementations are excluded from the running application.

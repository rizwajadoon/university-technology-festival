# Task 3 Page 3 — Local API Notes (not for deployment yet)

Stack prepared locally only: React frontend, Node/Express backend, MongoDB. No deployment performed.

## Scoring
- Judge criteria: Design 35%, Execution 20%, Impact 45%; whole scores 0-100, all three required to submit.
- POST /api/task3/judge/events/:id/entries/:entryId/evaluation/draft — private draft/revision draft.
- POST /api/task3/judge/events/:id/entries/:entryId/evaluation/submit — submit/revise; each submitted version preserved with author and festival time.
- GET /api/task3/judge/evaluations — own evaluations and versions only.

## Publication and results
- POST /api/task3/organizer/events/:id/publish — event owner only; final attendance, at least one qualified team, 3 submitted evaluations per eligible team.
- GET /api/task3/organizer/events/:id/results — publication readiness.
- GET /api/task3/results — public published competitions and versions.
- GET /api/task3/results/:eventId/:version — public ranking version.
- GET /api/task3/events/:id/results — member view with criterion averages, rank, score, appeal deadline.

## Appeals
- POST /api/task3/events/:id/appeals — recorded captain, one criterion once per competition, written grounds, within 18 festival hours of first publication excluding closing instant.
- GET /api/task3/admin/appeals — admin list incl. superseded flag.
- POST /api/task3/admin/appeals/:id/rule — accept with different certified whole score, or reject; reason required; ruled once.

## Finance and audit
- GET /api/task3/my-financial — participant fee/discount/charge/verified/balance/refund/installments/still due.
- GET /api/task3/admin/entry-history?entryId=... or ?reference=... — admin same history.
- GET /api/task3/admin/financial-report?organizerId=...&eventId=... — joint filters, entry counts, verified receipts, refunds paid, outstanding, net cash.
- GET /api/task3/admin/audit?eventId=...&action=...&actorId=... — allocations, payments, cancellations, rulings with before/after.

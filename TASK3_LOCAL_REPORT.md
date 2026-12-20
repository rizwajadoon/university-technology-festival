# CSC336 P35 Task 3 - Local Implementation Report

Date: 2026-12-19 PKT. Branch: task3-final-local (local only).

## Safety
- No GitHub push. No deployment (no Vercel/Render/live change).
- Production website/data/Atlas not modified. README.md unchanged.
- Backend ran only on local MongoDB task3_demo_20261219 at 127.0.0.1:27017.

## Implemented
- Public 3-day programme by day/venue, remaining places, registration availability, awaiting allocation.
- Participant confirmed sessions in time order; waiting/unscheduled separate.
- One invoice per confirmed entry before programme release; 20% early fee if original confirmation strictly before registration midpoint; integer rounding halves up.
- Admin venues unique code/name/positive seats; workshop seats=places, competition 4 seats/team; invalid reduction rejected.
- Organizer scheduling owned events: one venue/day, half-hour 09:00-18:00 PKT, positive duration, move allowed, no unschedule, back-to-back allowed.
- Venue/participant/judge overlap checks; conflict details without other roster; rejected move keeps original.
- Judge assignment by organizer/admin (none existed before).
- Simulated full-outstanding payment by entrant/captain; zero settles immediately; roster statement access after withdrawal.
- Notifications: first allocation, each move, promotion, settlement, judge assignment.
- Optimistic versioning + existing distributed lock for organizer race.
- Waiting promotion: smallest capacity, ascending code, divisions C A B, queue order, allowance 4, skipped retain place; member conflict blocks confirmation not queue.

## Files created
backend/services/task3.js; backend/models/task3Models.js (Venue, Session, Invoice, JudgeAssignment); backend/task3Routes.js; frontend/src/task3.jsx; tests/task3.test.js (57 tests); TASK3_LOCAL_REPORT.md

## Files modified
backend/server.js; backend/services/task2.js; frontend/src/App.jsx; frontend/src/styles.css; package.json

## APIs
GET /api/task3/program?day=&venue= ; GET /api/task3/venues ; GET /api/task3/events/:id/allocation
GET /api/task3/my-schedule ; GET /api/task3/invoices ; GET /api/task3/invoices/:id ; POST /api/task3/invoices/:id/pay
POST/PUT/PATCH/DELETE /api/task3/venues[/:id] (admin) ; GET /api/task3/admin/dashboard
GET /api/task3/organizer/dashboard ; GET /api/task3/judges
POST /api/task3/events/:id/schedule/preview ; PUT/POST/DELETE /api/task3/events/:id/schedule
POST /api/task3/events/:id/judges ; DELETE /api/task3/events/:id/judges/:judgeId

## UI
/program public; /my-schedule, /invoices participant; /organizer/schedule; /admin/venues

## Local run
Mongo: node backend/start-mongo.mjs
Backend: MONGO_URI=mongodb://127.0.0.1:27017/task3_demo_20261219 PORT=5000 node backend/server.js (local JWT/seed env)
Frontend: npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
URLs: http://127.0.0.1:5173/program and http://127.0.0.1:5000/api/task3/program
Accounts (different local-only passwords, shared separately): admin@festival.test, organizer@festival.test, organizer2@festival.test, judge@festival.test, participant@festival.test, sara@festival.test
Demo data: LAB-A 120 seats, HALL-1 200 seats, Day1 09:00-10:30 LAB-A session with judge, confirmed entry invoice settled by simulated payment.

## Evidence
PASS npm test exit 0: Task2 PASS 1-41, distributed lock, Task3 57 pass 0 fail.
PASS frontend vite build (not deployed).
PASS local API smoke: logins, programme, venues, judge, schedule v1, stale 409, filter, registration Confirmed, invoice, simulated pay settled, my-schedule.
PASS programme page visually verified.
NOT VERIFIED discovery/rules/review/persist on fresh DB (run once on used DB; discovery assumes shared organizer password, conflicting with different-password rule).
NOT VERIFIED simultaneous HTTP organizer race (service-level + lock + stale smoke only).
NOT VERIFIED signed-in role pages visually (API/build verified).

## Limitations
Whole-collection persistence inside lock; Task2 capacity edits not guarded vs scheduled venue seats; no judge dashboard; Mongoose duplicate-index warning for code; original confirmation = original registration submission time.

## Invoice discount correction verification (2026-12-19, uncommitted working tree)
- PASS confirmation strictly before midpoint: 20% discount.
- PASS confirmation exactly at midpoint: no discount.
- PASS confirmation after midpoint: no discount.
- PASS waiting promoted before midpoint: discount from actual promotion confirmation time.
- PASS waiting promoted exactly at/after midpoint: no discount despite early submission.
- PASS half-up integer rounding: floor((base*80+50)/100), e.g. 106->85, 103->82, 999->799.
- PASS exactly one invoice per confirmed entry after promotion, duplicate sync and duplicate ensure requests.
- PASS existing confirmed entry preserves original confirmation/discount.
- Totals: Task2 regression PASS 1-41; distributed lock 6 checks passed; Task3 61 pass 0 fail; frontend build exit 0.
- This correction is in the local working tree only: not committed, not pushed, not deployed, production not modified.
- PASS signed-in local visual checks: participant My Schedule/Invoices, organizer Scheduling (after fixing async useEffect cleanup error), admin Venues.

## Task 3 Page 2 (local only, uncommitted)

- Payments: one pending submission per entry; festival-wide unique reference after trim/case-fold, reserved after rejection; admin verify/reject with reason; settled invoice accepts no further payment; pending payment cannot verify after cancellation; admin view distinguishes verified-before-cancellation from awaiting decision.
- Attendance: opens only after registration closes by festival clock; freezes venue/session/roster; every confirmed member marked present/absent; only fully settled entries can be present; final attendance immutable.
- Withdrawal refunds: voluntary 90 percent of verified payment, half-up; organizer withdrawal full verified amount; outstanding balance and pending submission voided; original roster keeps statement access.
- Judges: scheduled competition requires exactly 3 distinct judges; judge sees only assigned competitions, session, eligible/excluded teams and personal progress; assignments lock after first submitted evaluation; workshop has no competitive scores; qualification needs captain present and at least 75 percent of submitted roster present, required headcount rounded up, captain counted once; excluded teams show reason and no rank; private drafts and submitted scores only for eligible teams after final attendance.
- Cancellation: admin cancels published event until attendance opens; releases venue/judges, active entries withdrawn, pending invitations ended, session removed from active schedules, public cancellation record preserved, eligible waiting claims elsewhere settled without admitting cancelled event, cannot reopen; every verified payment fully refundable including previously withdrawn entries, replacing earlier entitlement and deducting already refunded; unpaid balances and pending payments voided; every affected original member notified with refund details, deduplicated on retry.
- Refund installments: distinct transaction IDs, never above unpaid entitlement (1000 entitlement, 900 refunded, 100 unpaid verified in tests); identical retry returns recorded outcome; transaction reuse for a different operation rejected; repeated operations do not repeat financial/allocation/notification effects.
- Models added: PaymentSubmission, AttendanceRecord, Evaluation, RefundInstallment, OperationRecord, FinancialHistory, Cancellation.
- APIs added: GET /api/task3/admin/payments; POST /api/task3/admin/payments/:id/verify; POST /api/task3/admin/payments/:id/reject; GET /api/task3/admin/page2; POST /api/task3/admin/events/:id/cancel; POST /api/task3/admin/invoices/:id/refunds; GET /api/task3/my-statement; GET /api/task3/events/:id/attendance; POST /api/task3/events/:id/attendance/open|save|final; POST /api/task3/events/:id/judges/set; GET /api/task3/judge/competitions; POST /api/task3/judge/events/:id/entries/:entryId/evaluation/draft|submit. Existing POST /api/task3/invoices/:id/pay now submits amount plus unique reference for pending verification.
- UI: /admin/payments, /organizer/attendance, /judge/competitions, participant invoices/statement with payment, withdrawal, refund history and notifications, in existing dark theme with event pictures.
- Evidence 2026-12-19: npm test exit 0 - Task 2 regression PASS 41, distributed lock 6 checks passed, Task 3 Page 1 tests 61 pass 0 fail, Task 3 Page 2 tests 18 pass 0 fail; frontend build exit 0; local API smoke PASS (programme 200, 4 role logins, admin payments/page2, participant statement, judge competitions); visual PASS participant invoices, organizer attendance, admin payments, judge assigned competitions on local frontend.
- Limitations: whole-collection persistence inside distributed lock rather than per-document atomic updates; simultaneous HTTP race not separately load-tested beyond lock/idempotency/service tests; local demo has one seeded judge so exactly-3 visual completion is NOT VERIFIED in browser (covered by service tests); festival clock blocks live attendance opening in demo; evaluation score is Page 2 foundation only, no Page 3 scoring assumed.
- Page 1 invoice correction and Page 2 remain uncommitted on task3-final-local. No commit, no GitHub push, no deployment, no production website/database/config change, README unchanged.
- Verified-amount fix: verified total recomputes from successfully verified submissions only; pending/rejected excluded; legacy settled invoice without paidAmount backfills verified/paid from amount due minus outstanding (Rs 1,200); refunds do not reduce original verified amount. Evidence: Task 2 PASS 41, lock 6, Page 1 61/0, Page 2 20/0, build exit 0, participant invoices visual Verified Rs 1,200 settled.

## Page 2 gap closure (2026-12-19, local only)

- Separate automated tests gap1-gap12 added in tests/task3Page2.test.js: private draft save/update and privacy; submit only after final attendance; eligible teams only; captain plus 75 percent ceiling for roster sizes 2,3,4,5,6,8; excluded reason with no rank; workshop scoring rejected by backend; cancellation notifications incl. previously withdrawn with no duplicates; verified-before-cancellation vs pending distinction and pending cannot verify after; waiting claims elsewhere by existing priority with no cancelled promotion; cancelled event never reopens; refund/payment balance, idempotency and transaction reuse; allocation venue conflict and stale version race.
- Backend fix: setJudges now rejects non-published (cancelled) events with 409.
- Evidence: Task2 PASS 41; distributed lock 6 checks passed; Task3 Page1 61 pass 0 fail; Task3 Page2 32 pass 0 fail; frontend build PASS (225.78 kB). Backend restarted locally, programme API 200. Visual PASS participant invoices (Verified Rs 1,200 settled), admin payments, organizer attendance, judge assigned competitions.
- Limitations: whole-collection persistence inside distributed lock; true simultaneous HTTP load race not separately load-tested beyond lock/idempotency/service tests; demo seed has one judge so exactly-3 visual completion limited; festival clock blocks live attendance opening in demo; evaluation score is Page2 foundation only.
- Page1 correction, Page2, verified-amount fix and gap closure are uncommitted on task3-final-local. No commit, no GitHub push, no deploy, no production modification, README unchanged. Page3 not started; waiting approval.

## Page 3 (2026-12-19/20, local only)

- Criteria scoring Design35 Execution20 Impact45, whole 0-100, private drafts, revision versions preserved, publication lock.
- Ranking: criterion average of 3 judges, unrounded total, then unrounded Design, then earlier original submission; consecutive ranks; 2-decimal half-up display.
- Owner-only publication, public/member result versions, captain appeal 18 festival hours, admin ruling with certified score and new ranking version, rejection intact, superseded review against current.
- Participant/admin financial history, joint organizer+event report with net cash, audit trace.
- Evidence: Task2 PASS 41; lock 6; Page1 61/0; Page2 32/0; Page3 14/0; frontend build PASS; backend results API 200; visual PASS public, participant, organizer, judge, admin.
- Local docs: TASK3_PAGE3_LOCAL_API.md. No commit, push, deploy, submission or production change. README unchanged.

## Final E2E verification 2026-12-20 (local only)
- UI flow PASS: Judge1 draft/submit/revise, Judge2/Judge3 submit, Organizer2 publish, public/member results, Sara Impact appeal, Admin accept certified 95, ranking v2 Beta 85.00 rank1 Alpha 84.97 rank2.
- Finance PASS: pending payment verified, UTF006 cancellation entitlement Rs800, refund installment Rs300 unpaid Rs500, entry history by E2E-REF-A, organizer/event report net cash Rs3200, audit trace.
- Concurrency HTTP PASS: duplicate publish 409/409, duplicate appeal 409/409, duplicate ruling 200/409, roles appeals 403, non-owner publish 403, judge 200 participant 403 anon 401.
- Pictures PASS: Home Events Programme Admin Payments Public Results; unique fitted event images with alt text; remaining role pages use same eventImg mapping.
- Persistence limitation: whole-collection delete/insert has no Mongo transaction; validation-before-delete added, but crash between delete and insert can lose data. Multiple local backend processes must not run.
- Tests: Task2 PASS 41, distributed lock 6, Page1 61/0, Page2 32/0, Page3 15/0. No commit/push/deploy/production.


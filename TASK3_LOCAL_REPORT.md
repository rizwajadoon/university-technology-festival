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

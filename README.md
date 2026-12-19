# University Technology Festival - P35 Task 2
Three-day university technology festival at COMSATS University Islamabad, Dhamdhour Campus. React+Vite frontend in root, Node/Express backend in backend/, MongoDB via MONGO_URI with in-memory seed fallback.
## Run
Backend: cd backend; npm install; npm run dev (port 5000)
Frontend: npm install; npm run dev (port 5173)
Build: npm run build
## Demo accounts (seed only)
participant@festival.test / [provided privately]
organizer@festival.test / [provided privately]
admin@festival.test / [provided privately]
judge@festival.test / [provided privately]
## Rules
Assigned festival policy/rules have not arrived yet. All publish/program rules live in backend/config/festivalRules.js so they can be applied later in one place.
## Views
/ Home, /events, /events/:code, /sign-in, /register, /participant, /profile, /organizer, /organizer/events, /admin, /admin/users
Local MongoDB: run npm run mongo in backend (MongoDB 7.0.14, data in backend/.mongo-data, ignored by git), then start backend. Backend reads MONGO_URI from backend/.env (see .env.example). Festival rules: P35, 3 days, Asia/Karachi stored clock, Workshop/Competition, capacity 1-28, fee PKR 0-6500, same-fee published Workshops max 2 overlapping windows.

Structure: frontend/ contains React/Vite app and public/assets/images; backend/ contains Express/MongoDB API. Run MongoDB with npm run mongo, backend with npm run backend, frontend with npm run frontend.

## Live URL

https://university-technology-festival-lime.vercel.app/

## Test Accounts

### Admin
- Username: admin@festival.test
- Password: Admin123!

### Organizer 1
- Username: organizer@festival.test
- Password: Organizer123!

### Organizer 2
- Username: organizer2@festival.test
- Password: Organizer123!

### Participant
- Username: participant@festival.test
- Password: Participant123!

### Judge
- Username: judge@festival.test
- Password: Judge123!


## Task 2 registration, teams and waiting lists

- Participant: /participant, /participant/registrations, /participant/teams, /participant/invitations, /participant/notifications, /participant/history
- Organizer: /organizer/registrations; Admin: /admin/registrations
- Workshops individual; competitions teams of 2-4, captain invites by email, roster locks on entry.
- Max 4 confirmed entries per participant; waiting uses no allowance; priority C then A then B then precise submission time.
- API /api/task2/*; tests: npm test (41 checks).

Concurrency: mutating API requests acquire a cross-instance MongoDB distributed lock (festival_locks, atomic compare-and-swap with owner token, expiry, renewal, and version) before refreshing state, and hold it until the response finishes. This serializes snapshot persistence across serverless instances. It is not a multi-document transaction: a crash mid-persist can still leave a partially written snapshot, so transactional atomicity is not claimed.

# University Technology Festival — CSC336 P35

> **Live Site:** https://university-technology-festival-lime.vercel.app/
>
> **API Base:** https://university-technology-festival-lime.vercel.app/api
>
> **GitHub Repository:** https://github.com/rizwajadoon/university-technology-festival
>
> **Assessment Access:** See the [Assessment Access](#assessment-access) table below for Admin, Organizer 1, Organizer 2, Participant, Judge 1, Judge 2 and Judge 3 usernames and passwords.

Three-day university technology festival at COMSATS University Islamabad, Dhamdhour Campus (12–14 February 2027). React  frontend, Node/Express backend in `backend/`, MongoDB Atlas database.

## Live deployment

- Live site: https://university-technology-festival-lime.vercel.app/
- API base: https://university-technology-festival-lime.vercel.app/api
- GitHub repository: https://github.com/rizwajadoon/university-technology-festival
- Database: MongoDB Atlas
- Production branch: `main`

## Latest updates

- Event pictures are shown on Home, Events, Event Details, Participant Dashboard, Organizer Dashboard, Manage Events and Admin registration cards, including UTF001-UTF009.
- Organizers can add an event picture when creating or editing an event by choosing a preset local picture, entering an HTTPS picture URL, or uploading a JPG, PNG or WebP picture up to 500 KB. A preview is shown before saving, and the saved picture is used on event cards and details.
- Participant and Organizer dashboard navigation is organized so required links such as Teams, Invitations and Notifications appear once instead of being duplicated.
- Authentication normalizes email addresses by trimming whitespace and converting them to lowercase, preventing duplicate accounts that differ only by letter case or spaces.
- Organizer owned-event loading is reliable after refresh and sign-in.
- Production deploys from the latest `main` branch. The current commit is shown in the repository history and in the Vercel deployment details.

## Implemented features

### Task 1 — Festival, events, roles and clock

- Festival home, event listing and event detail pages with direct links.
- Roles: Participant, Organizer, Admin and Judge, with role-based views and API permissions.
- Organizer event management and Admin oversight.
- Backend-authoritative festival clock governing registration opening/closing.
- Responsive dark navy/teal design with mobile navigation.

### Task 2 — Registration, waiting lists, teams and notifications

- Participants enter workshops individually and competitions as teams; each entry occupies one place.
- Event capacity, occupancy, vacancies, queue size and registration status are shown for every published event.
- Maximum 4 confirmed entries per participant festival-wide; waiting entries do not consume allowance.
- Waiting-list priority by division C, then A, then B, then precise submission time; blocked entries keep their position while eligible later entries may be promoted.
- Competition teams of 2–4 accepted members; the creator is captain and counts toward the maximum. Only the captain invites registered participants by email, revokes outstanding invitations and submits the team. Only the recipient accepts or declines an invitation.
- One team per participant per competition; different teams in different competitions are allowed.
- Roster and captaincy lock on confirmation/waiting and unlock on withdrawal; members may leave an unlocked roster and the captain must transfer leadership before leaving.
- Withdrawal by the entrant, recorded team captain or event owner (owner reason required), followed by settlement of eligible waiting claims across open events — smallest entry capacity first, then ascending event code.
- Entry history with entry ID, event code, original roster/captain, submission time, actual confirmation time and Confirmed/Waiting/Withdrawn/Expired status.
- Persistent notifications for entry decisions, promotion, withdrawal, waiting expiry and invitation events, with mark-read/read-all persisted across sessions.
- Organizers see only their own events: capacity, occupancy, vacancies, ordered queue, rosters, entry status and blocking members.
- At each registration closing, outstanding invitations and waiting entries expire, waiting teams unlock, and confirmations stand.
- Concurrency: mutating API requests acquire a cross-instance MongoDB distributed lock (`festival_locks`, atomic compare-and-swap with owner token, expiry, renewal and version) before refreshing state and hold it until the response finishes. This serializes snapshot persistence across serverless instances; it is not a multi-document transaction, so transactional atomicity is not claimed.

Participant views: `/participant`, `/participant/registrations`, `/participant/teams`, `/participant/invitations`, `/participant/notifications`, `/participant/history`. Organizer: `/organizer/registrations`, `/organizer/notifications`. Admin: `/admin/registrations`. API: `/api/task2/*`. Tests: `npm test` (Task 2 checks plus distributed-lock checks).

## Assessment Access

Use the following project-created assessment accounts to check each role on the live site. Each account has a distinct password.

| Role | Username | Password |
| --- | --- | --- |
| Admin | `admin@festival.test` | `UTF-Admin-7K9Q-2026!` |
| Organizer 1 | `organizer@festival.test` | `UTF-Org1-4M8R-2026!` |
| Organizer 2 | `organizer2@festival.test` | `UTF-Org2-9T3W-2026!` |
| Participant | `participant@festival.test` | `UTF-Part-6H2N-2026!` |
| Judge 1 | `judge@festival.test` | `UTF-Judge1-5P7X-2026!` |
| Judge 2 | `judge2@festival.test` | `UTF-Judge2-8D4K-2026!` |
| Judge 3 | `judge3@festival.test` | `UTF-Judge3-3F9M-2026!` |

These are demo assessment accounts for CSC336 checking only. Do not reuse these passwords for personal or production accounts.

## Run locally

Backend:

```bash
cd backend
npm install
npm run dev
```

Frontend (from the repository root):

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

## Environment variables

Use placeholders for infrastructure secrets locally and in the hosting provider. Never commit `.env` files, database connection strings, JWT secrets, or personal credentials. The assessment passwords above are project-created demo credentials included only for CSC336 checking.

```env
MONGO_URI=<mongodb-atlas-connection-string>
JWT_SECRET=<random-secret>
SEED_ADMIN_PASSWORD=<seed-password>
SEED_ORGANIZER_PASSWORD=<seed-password>
SEED_PARTICIPANT_PASSWORD=<seed-password>
SEED_JUDGE_PASSWORD=<seed-password>
PORT=5000
```

## CSC336 Task 3 - Final Delivery

- **Live site:** https://university-technology-festival-lime.vercel.app/
- **API base:** https://university-technology-festival-lime.vercel.app/api (for example `GET /api/health`, `GET /api/events`, `GET /api/task3/program`, `GET /api/task3/results`)
- **Repository:** https://github.com/rizwajadoon/university-technology-festival

Task 3 completes the festival operations layer on top of Task 1 (public site, events, registration) and Task 2 (workshops, competitions, teams, entries):

- **Page 1 - Programme & scheduling:** venues, sessions, schedule preview with conflict detection, public programme at `/program`.
- **Page 2 - Judging & results:** judge accounts and assignments, evaluations/scoring, rankings and public results at `/results`.
- **Page 3 - Finance & audit:** invoices, payment recording, finance summaries, notifications and audit trail for admin/organizer roles.
- Role dashboards for Admin, Organizer, Participant and Judge, with JWT authentication and role-based authorization on the API.
- Direct links and refresh work for `/events`, `/program`, `/results`, `/sign-in`, `/register`, `/participant`, `/organizer`, `/admin` and `/judge` routes on the deployed site.

### Run locally

```bash
npm install
# create backend/.env from .env.example (placeholders only in Git)
npm run dev        # frontend (Vite) - see package.json scripts
# in a second terminal:
cd backend && node server.js   # Express API on port 5000
npm test           # full test suite
npm run build      # production frontend build
```

Environment variables (names only; never commit real infrastructure values): `MONGO_URI`, `JWT_SECRET`, `PORT`, `SEED_ADMIN_PASSWORD`, `SEED_ORGANIZER_PASSWORD`, `SEED_ORGANIZER2_PASSWORD`, `SEED_PARTICIPANT_PASSWORD`, `SEED_JUDGE_PASSWORD`, `SEED_JUDGE2_PASSWORD`, `SEED_JUDGE3_PASSWORD`, `ASSESSMENT_PASSWORD_SYNC` (set to `true` only while synchronizing assessment account passwords from the seed variables). If a seed password is not set, the server generates a random one for that process and logs a warning instead of crashing.

### API operations

Base URL: `/api`. Protected operations require `Authorization: Bearer <JWT>` from `POST /api/auth/login`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/dashboard` | Role dashboard data |
| `GET` | `/api/admin/events` | Events catalogue and management |
| `PUT` | `/api/admin/festival` | Festival operation |
| `GET` | `/api/admin/users` | Admin lists/creates organizer or judge accounts |
| `POST` | `/api/admin/users` | Admin lists/creates organizer or judge accounts |
| `POST` | `/api/admin/users/:id/password` | Admin resets a user password |
| `POST` | `/api/auth/change-password` | Change your own password |
| `POST` | `/api/auth/login` | Sign in and receive a JWT |
| `GET` | `/api/auth/me` | Festival operation |
| `POST` | `/api/auth/register` | Register a participant |
| `GET` | `/api/events` | Events catalogue and management |
| `GET` | `/api/events/:key` | Events catalogue and management |
| `GET` | `/api/festival` | Festival operation |
| `GET` | `/api/health` | Service and database health |
| `GET` | `/api/organizer/dashboard` | Role dashboard data |
| `GET` | `/api/organizer/events` | Events catalogue and management |
| `POST` | `/api/organizer/events` | Events catalogue and management |
| `PUT` | `/api/organizer/events/:id` | Events catalogue and management |
| `POST` | `/api/organizer/events/:id/publish` | Events catalogue and management |
| `POST` | `/api/organizer/events/:id/unpublish` | Events catalogue and management |
| `GET` | `/api/participant/dashboard` | Role dashboard data |
| `PUT` | `/api/profile` | Participant profile |
| `GET` | `/api/task2/admin/overview` | Festival operation |
| `GET` | `/api/task2/dashboard` | Role dashboard data |
| `GET` | `/api/task2/entries/:id` | Competition entries/submissions |
| `POST` | `/api/task2/entries/:id/withdraw` | Competition entries/submissions |
| `GET` | `/api/task2/entries/mine` | Competition entries/submissions |
| `GET` | `/api/task2/events` | Events catalogue and management |
| `GET` | `/api/task2/events/:code` | Events catalogue and management |
| `GET` | `/api/task2/invitations` | Festival operation |
| `POST` | `/api/task2/invitations/:id/accept` | Festival operation |
| `POST` | `/api/task2/invitations/:id/decline` | Festival operation |
| `POST` | `/api/task2/invitations/:id/revoke` | Festival operation |
| `GET` | `/api/task2/notifications` | Notifications |
| `POST` | `/api/task2/notifications/:id/read` | Notifications |
| `POST` | `/api/task2/notifications/read-all` | Notifications |
| `GET` | `/api/task2/organizer/events/:id` | Events catalogue and management |
| `GET` | `/api/task2/organizer/overview` | Festival operation |
| `POST` | `/api/task2/teams` | Teams and invitations |
| `GET` | `/api/task2/teams/:id` | Teams and invitations |
| `POST` | `/api/task2/teams/:id/entries` | Teams and invitations |
| `POST` | `/api/task2/teams/:id/invitations` | Teams and invitations |
| `POST` | `/api/task2/teams/:id/leave` | Teams and invitations |
| `POST` | `/api/task2/teams/:id/transfer-captain` | Teams and invitations |
| `GET` | `/api/task2/teams/mine` | Teams and invitations |
| `POST` | `/api/task2/workshops/:eventId/entries` | Competition entries/submissions |
| `GET` | `/api/task3/admin/appeals` | Festival operation |
| `POST` | `/api/task3/admin/appeals/:id/rule` | Festival operation |
| `GET` | `/api/task3/admin/audit` | Audit trail |
| `GET` | `/api/task3/admin/dashboard` | Role dashboard data |
| `GET` | `/api/task3/admin/entry-history` | Competition entries/submissions |
| `POST` | `/api/task3/admin/events/:id/cancel` | Events catalogue and management |
| `GET` | `/api/task3/admin/financial-report` | Festival operation |
| `POST` | `/api/task3/admin/invoices/:id/refunds` | Invoices and payment recording |
| `GET` | `/api/task3/admin/page2` | Festival operation |
| `GET` | `/api/task3/admin/payments` | Festival operation |
| `POST` | `/api/task3/admin/payments/:id/reject` | Festival operation |
| `POST` | `/api/task3/admin/payments/:id/verify` | Festival operation |
| `GET` | `/api/task3/events/:id/allocation` | Events catalogue and management |
| `POST` | `/api/task3/events/:id/appeals` | Events catalogue and management |
| `GET` | `/api/task3/events/:id/attendance` | Attendance |
| `POST` | `/api/task3/events/:id/attendance/final` | Attendance |
| `POST` | `/api/task3/events/:id/attendance/open` | Attendance |
| `POST` | `/api/task3/events/:id/attendance/save` | Attendance |
| `POST` | `/api/task3/events/:id/judges` | Judge assignment/evaluation workflow |
| `DELETE` | `/api/task3/events/:id/judges/:judgeId` | Judge assignment/evaluation workflow |
| `POST` | `/api/task3/events/:id/judges/set` | Judge assignment/evaluation workflow |
| `GET` | `/api/task3/events/:id/results` | Public/role results and rankings |
| `DELETE` | `/api/task3/events/:id/schedule` | Session scheduling and conflict preview |
| `POST` | `/api/task3/events/:id/schedule` | Session scheduling and conflict preview |
| `PUT` | `/api/task3/events/:id/schedule` | Session scheduling and conflict preview |
| `POST` | `/api/task3/events/:id/schedule/preview` | Session scheduling and conflict preview |
| `GET` | `/api/task3/invoices` | Invoices and payment recording |
| `GET` | `/api/task3/invoices/:id` | Invoices and payment recording |
| `POST` | `/api/task3/invoices/:id/pay` | Invoices and payment recording |
| `GET` | `/api/task3/judge/competitions` | Judge assignment/evaluation workflow |
| `GET` | `/api/task3/judge/evaluations` | Judge assignment/evaluation workflow |
| `POST` | `/api/task3/judge/events/:id/entries/:entryId/evaluation/draft` | Judge assignment/evaluation workflow |
| `POST` | `/api/task3/judge/events/:id/entries/:entryId/evaluation/submit` | Judge assignment/evaluation workflow |
| `GET` | `/api/task3/judges` | Judge assignment/evaluation workflow |
| `GET` | `/api/task3/my-financial` | Festival operation |
| `GET` | `/api/task3/my-schedule` | Session scheduling and conflict preview |
| `GET` | `/api/task3/my-statement` | Festival operation |
| `GET` | `/api/task3/organizer/dashboard` | Role dashboard data |
| `POST` | `/api/task3/organizer/events/:id/publish` | Events catalogue and management |
| `GET` | `/api/task3/organizer/events/:id/results` | Public/role results and rankings |
| `GET` | `/api/task3/program` | Public programme (venues, sessions, events) |
| `GET` | `/api/task3/results` | Public/role results and rankings |
| `GET` | `/api/task3/results/:eventId/:version` | Public/role results and rankings |
| `GET` | `/api/task3/venues` | Venue management |
| `POST` | `/api/task3/venues` | Venue management |
| `DELETE` | `/api/task3/venues/:id` | Venue management |
| `PATCH` | `/api/task3/venues/:id` | Venue management |
| `PUT` | `/api/task3/venues/:id` | Venue management |

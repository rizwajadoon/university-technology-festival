# University Technology Festival — CSC336 P35

Three-day university technology festival at COMSATS University Islamabad, Dhamdhour Campus (12–14 February 2027). React  frontend, Node/Express backend in `backend/`, MongoDB Atlas database.

## Live deployment

- Live URL: https://university-technology-festival-lime.vercel.app/
- Database: MongoDB Atlas
- Deployed version: latest `main` branch

## Latest updates

- Event pictures are shown on Home, Events, Event Details, Participant Dashboard, Organizer Dashboard, Manage Events and Admin registration cards, including UTF001-UTF009.
- Organizers can add an event picture when creating or editing an event by choosing a preset local picture, entering an HTTPS picture URL, or uploading a JPG, PNG or WebP picture up to 500 KB. A preview is shown before saving, and the saved picture is used on event cards and details.
- Participant and Organizer dashboard navigation was cleaned up so required links such as Teams, Invitations and Notifications appear once instead of being duplicated.
- Authentication email handling normalizes email addresses with trim and lowercase, so duplicate accounts cannot be created by changing letter case or adding spaces.
- Organizer owned-events loading was fixed so organizers reliably see their own events after refresh and sign-in.
- The deployed version is the latest `main` branch; no fixed commit ID is listed here because it changes with each README update.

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

Use placeholders locally and in the hosting provider; never commit real secrets or `.env` files.

```env
MONGO_URI=<mongodb-atlas-connection-string>
JWT_SECRET=<random-secret>
SEED_ADMIN_PASSWORD=<seed-password>
SEED_ORGANIZER_PASSWORD=<seed-password>
SEED_PARTICIPANT_PASSWORD=<seed-password>
SEED_JUDGE_PASSWORD=<seed-password>
PORT=5000
```

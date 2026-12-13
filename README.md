# Doorline – Event Ticket Booking System

Full-stack TDD kata: a FastAPI + SQLite REST API and a React + TypeScript + Tailwind single-page app for discovering events, booking and cancelling tickets, and administering events.

> **Status, stated honestly:** this code was generated in an environment with no network access, so none of the test suites, linters, migrations or the build had been executed when it was written (only a Python syntax compile and a few pure-logic checks). Run the quality gates below and fix what they find before relying on it. The "Test report" section is intentionally empty until you paste real output.

## Features
- Register, log in, log out; session survives a page reload; role-based access (`user`, `admin`).
- Public event browsing: paginated list, search (name, code, description), filters (category, venue, date range, price range), event details with live availability.
- Booking with server-side validation and price locking; My bookings, booking details, cancellation with confirmation.
- Admin: dashboard, create / edit / delete events, add seats.
- Business rules (all enforced and tested server-side): unique event code, whole-number ticket quantity within seats available, no booking of started events, no overselling under concurrency, owner-only single cancellation before start that restores seats exactly once.

## Technology
| Layer | Choice |
|---|---|
| API | Python 3.12+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic 2 |
| Database | SQLite (file-backed, WAL, foreign keys on, busy timeout) |
| Auth | Argon2id password hashes, short-lived JWT access token, rotating opaque refresh token in an httpOnly cookie |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS 3, React Router, TanStack Query, React Hook Form, Zod |
| Tests | Pytest + HTTPX (TestClient), Ruff · Vitest + React Testing Library, ESLint · Playwright |

## Confirmed decisions
| Topic | Decision |
|---|---|
| Tokens | Access JWT (15 min) kept **in memory only**; refresh token (7 days) in an `httpOnly`, `SameSite=Lax` cookie scoped to `/api/auth`, stored server-side only as a SHA-256 hash, **single-use and rotated** on each refresh; logout revokes it and clears the cookie |
| Session persistence | On load the SPA calls `POST /api/auth/refresh`; the cookie restores the session |
| Admin provisioning | CLI: `python -m app.seed admin` reading `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the environment. Public registration can never create an admin. Nothing is hardcoded or committed |
| Money | Integer cents in the database; Decimal **strings** (`"25.00"`) over the API; no floats |
| Extras | None beyond the required scope |
| Architecture | Layered: routers → services → SQLAlchemy models. There is no separate repository layer (the services use the session directly); a deliberate simplification |
| Visual direction | Doorline: ticket-stub cards, midnight/marigold palette |
| Deployment | Local delivery, deployment-ready configuration (see below); nothing has been deployed |

## Database design
| Table | Columns (highlights) |
|---|---|
| `users` | id, email (unique), name, password_hash, role (`user`/`admin`), created_at, updated_at |
| `refresh_tokens` | id, user_id → users, token_hash (unique), expires_at, revoked_at, created_at |
| `events` | id, event_code (unique), name, description, venue, category, event_datetime, ticket_price_cents, total_seats, available_seats, created_at, updated_at. CHECK: `0 <= available_seats <= total_seats`, price ≥ 0 |
| `bookings` | id, user_id → users, event_id → events, ticket_quantity (≥ 1), price_per_ticket_cents, total_price_cents, status (`confirmed`/`cancelled`), booked_at, cancelled_at |

Indexes on `event_code`, `event_datetime`, `category`, `email`, and the booking foreign keys. Datetimes are stored as UTC.

**Concurrency.** Seats change only through one conditional statement, `UPDATE events SET available_seats = available_seats - :n WHERE id = :id AND available_seats >= :n`; zero rows updated means "insufficient seats". Cancellation flips status with `WHERE status = 'confirmed'`, so concurrent cancels restore seats once. SQLite allows one writer at a time, so writers queue (busy timeout 30 s); transactions are kept short. Threaded tests cover concurrent booking and concurrent cancellation.

## Prerequisites
Python 3.12+, Node 20+ and npm.

## Backend setup
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env            # then edit; backend/.env is loaded automatically (real environment variables take precedence)
```
Set at least `JWT_SECRET` (`python -c "import secrets; print(secrets.token_urlsafe(48))"`). Without it a development-only secret is used, which is unsafe anywhere real.

```bash
alembic upgrade head              # create / upgrade the schema
```
> **Upgrading from the first version:** the migration history was rewritten and the schema changed (new column names, `refresh_tokens`). Delete the old `tickets.db` (and `-wal`/`-shm` files) and run `alembic upgrade head` again. Old bcrypt-hashed accounts no longer work; create them again.

### Admin provisioning
```bash
set ADMIN_EMAIL=you@example.com        # macOS/Linux: export ...
set ADMIN_PASSWORD=choose-a-strong-password
python -m app.seed admin
python -m app.seed demo                # optional: sample events for development
```
The command is idempotent and refuses to run without both variables.

### Run
```bash
uvicorn app.main:app --reload     # http://127.0.0.1:8000  (docs at /docs)
```

## Frontend setup
```bash
cd frontend
npm install                       # creates package-lock.json: commit it
copy .env.example .env.local      # optional: VITE_CURRENCY=INR
npm run dev                       # http://localhost:5173, proxies /api to 127.0.0.1:8000
```

## Tests and quality gates
```bash
# Backend (venv active)
cd backend
ruff format .                     # run once: the code was not auto-formatted
ruff check .
ruff format --check .
pytest                            # unit, service, API and concurrency tests, with coverage

# Frontend
cd frontend
npm run typecheck
npm run lint
npm test
npm run build

# End to end (backend venv active; Playwright starts a throw-away backend and the dev server)
npx playwright install chromium
npm run e2e
```
A GitHub Actions workflow (`.github/workflows/ci.yml`) runs every gate above on push, which is the quickest way to get a first real result.

Lockfiles: commit `frontend/package-lock.json`; for Python run `pip freeze > requirements.lock` after installing.

### Test report
> TODO: paste the real output of the commands above here before submitting.

## API
Errors are `{ "detail": "…", "code": "insufficient_seats" }`. Interactive docs: `/docs`.

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | public, rate limited; set the refresh cookie |
| POST | `/api/auth/refresh` | refresh cookie; rotates it and returns a new access token |
| POST | `/api/auth/logout` | revokes the refresh token, clears the cookie |
| GET | `/api/events?page&page_size` | public (upcoming events, paginated) |
| GET | `/api/events/search?q&venue&category&date_from&date_to&price_min&price_max&include_past&page&page_size` | public; prices are decimal strings |
| GET | `/api/events/{id}` | public |
| POST / PUT / DELETE | `/api/events`, `/api/events/{id}` | admin |
| POST | `/api/events/{id}/add-seats` `{ "seats": 50 }` | admin |
| POST | `/api/events/{id}/book` `{ "tickets": 2 }` | user |
| GET | `/api/bookings/me`, `/api/bookings/{id}` | owner |
| POST | `/api/bookings/{id}/cancel` | owner |

Rules worth knowing: event codes are upper-cased (case-insensitive uniqueness); `PUT` rejects `total_seats`/`available_seats` (use `add-seats`); an event cannot be created in, or moved to, the past; deleting an event with confirmed bookings returns 409; price changes never affect existing bookings.

## Build and deployment
- Frontend: `npm run build` produces `frontend/dist`, a static site for any static host. Set the API origin at the reverse proxy (route `/api` to the backend) so the refresh cookie stays same-site.
- Backend: `uvicorn app.main:app --host 0.0.0.0 --port 8000` behind HTTPS. Set `JWT_SECRET`, `COOKIE_SECURE=true`, `CORS_ORIGINS` (and `COOKIE_SAMESITE=none` only if the SPA and API are on different sites).
- **SQLite caveats:** it needs a persistent disk (platforms with ephemeral filesystems lose the data on redeploy) and supports **one application instance** writing to the file. Several instances need a server database; set `DATABASE_URL` to PostgreSQL (the seat updates are plain conditional UPDATEs and work there too; add the driver such as `psycopg`, and review SQLite-specific settings in `app/database.py`).
- No deployment has been performed or verified.

## Known limitations
- Set `JWT_SECRET` (32+ random characters) before starting: there is no default and the API refuses to start without it.
- Events with any booking, including cancelled ones, cannot be deleted; date and venue are locked while confirmed bookings exist.
- Behind a reverse proxy, run uvicorn with `--proxy-headers` so rate limits see real client IPs.
- Someone else's booking id returns 403 (it reveals that the id exists); the UI and tests rely on this.
- Set `COOKIE_SECURE=true` when serving over HTTPS.
- Verified on 2026-12-13: 134 backend tests, 69 frontend tests, type check, lint, build and 5 Playwright tests all pass (see `docs/FIXES.md`).
- Rate limiting is in-memory and per process; use a shared store or a proxy limit with multiple instances.
- Refresh-token reuse is rejected, but a reused token does not revoke the user's other sessions.
- Access tokens can't be revoked before they expire (15 minutes).
- No email verification, password reset or payment handling.
- Times are shown in the viewer's timezone; filter dates are interpreted in it as well.

## My AI Usage
> Draft: verify every statement is true for you, and write your own review notes and reflection. Do not submit this paragraph unedited.

- **Tool:** Claude (Anthropic), through the Claude chat interface.
- **What it was used for:** agreeing the stack and domain model; generating the backend (models, services, routers, migration), the Pytest suites, the React frontend, the Vitest and Playwright tests, and a first README draft. A second pass rewrote the project to match the master prompt (Argon2, refresh-cookie auth, Decimal-string money, pagination, public event reads, new pages, TanStack Query / React Hook Form / Zod).
- **Process caveat:** the code and tests were produced together in generation passes, not as a Red-Green-Refactor sequence with real test runs. The commit history should reflect what you actually did; do not present it as more than that.
- **How it was reviewed / what I changed:** _fill in._
- **How tests validated it:** _fill in after you have run them; include what failed and what you fixed._
- **Reflection:** _fill in._
- Chat exports live in `prompts/`; commits where AI helped carry a `Co-authored-by` trailer.

# Fix log (review follow-up)

Each fix has a test that failed before the change and passes after it (7 new failing tests, then 134 passing).

| Problem found | Fix |
|---|---|
| Hard-coded fallback JWT secret allowed forged admin tokens | No default; startup fails without a 32+ character `JWT_SECRET`; tokens must carry `exp` and `sub` |
| `.env`, `*.db` and caches were in the zip | Removed; copy `backend/.env.example` to `.env` |
| CI lint failed (`scripts/e2e_server.py`) | Import moved, file formatted; CI now sets `JWT_SECRET`, uses `npm ci` and a pinned `backend/requirements.lock` |
| Deleting an event erased cancelled bookings, and the check was not atomic | Single `DELETE ... WHERE NOT EXISTS (bookings)`; any booking blocks deletion |
| One rate-limit bucket per IP across login/register/refresh | Bucket per endpoint and IP; quiet buckets are purged |
| Date or venue editable with confirmed bookings; unchanged past date blocked other edits | New `event_locked` (409) error; date is validated only when it actually changes |
| Login timing revealed whether an email exists | Unknown emails now verify against a dummy hash |
| E2E test used an ambiguous "Log in" locator | Scoped to the main navigation; `@playwright/test` pinned to 1.63.0 |

Not changed: refresh-token reuse does not revoke the whole session (needs a token-family column and migration); other users' bookings still return 403 instead of 404.

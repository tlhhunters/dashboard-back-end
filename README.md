# H HUNTERS — Backend API

Node.js + Express 5 + MongoDB (Mongoose) + TypeScript + Zod.
It serves the **public website** (published content and forms) and the **admin dashboard** (drafts, publishing, inbox, media, team).

## Run

```bash
npm install
cp .env.example .env      # fill DB_URI, JWT_SECRET, ADMIN_*
npm run seed              # content from ../hunters/src + owner account
npm run dev               # http://localhost:4000/api
```

| Script | |
|---|---|
| `npm run dev` | watch mode (tsx) |
| `npm run build` / `npm start` | compile to `dist/` and run |
| `npm run typecheck` | TypeScript check |
| `npm run seed:website` | loads site content into the DB; existing sections are kept. `-- --force` overwrites them (dashboard edits are lost) |
| `npm run seed:admin` | creates the owner from `ADMIN_*`, or resets their password |

## Structure

```
src/
  server.ts            boot: connect DB → listen → graceful shutdown
  app.ts               express app: helmet, cors, compression, logging, rate limit, routes, errors
  routes.ts            mounts every module under /api
  config/              env (validated with zod), db connection
  common/
    errors/            ApiError (throw anywhere → consistent JSON)
    middleware/        authenticate + requireRole, error handler, rate limiters
    utils/             logger (pino), pagination, CSV, helpers
  modules/<feature>/   <name>.model · .schema (zod) · .service (logic) · .controller (HTTP) · .routes
    auth  users  content  bookings  messages  media  stats  public
scripts/               seed-website, seed-admin
uploads/media          public images (/uploads/media/...)
uploads/cv             private CVs (download only through the API)
```

**Content model.** Each website section (services, news, texts…) is one `Section` document with `draft` and `published`. The dashboard edits `draft`. `POST /content/publish` copies every changed draft to `published` and records a `Release`, which can be restored later. The website only ever sees `published`.

**Roles.** `owner` > `editor` > `viewer`. Viewers can only read. Editors can edit and publish. Owners can also manage the team and delete records.

## API

Every error looks like `{ "error": { "code", "message", "details?" } }`.

### Public (website, no auth)
| Method | Path | |
|---|---|---|
| GET | `/api/public/content` | all published sections |
| GET | `/api/public/content/:key` | one section (`services`, `news`, `texts`…) |
| GET | `/api/public/slots/:date?consultantId=` | booking slots, with taken ones marked |
| POST | `/api/public/bookings` | same body as the site's `BookingRequest` → `{ reference }` |
| POST | `/api/public/forms/:form` | `contact`, `partner-applications`, `job-applications` (multipart, field `cv`), `newsletter` |

### Dashboard (`Authorization: Bearer <token>`)
| Method | Path | Role |
|---|---|---|
| POST | `/api/auth/login` | — |
| GET | `/api/auth/me` · PATCH `/api/auth/password` | any |
| GET | `/api/content` (draft + published + changed) | any |
| PUT | `/api/content/sections/:key` `{ value }` | editor |
| POST | `/api/content/publish` `{ note?, sections? }` · `/discard` `{ key? }` · `/import` | editor |
| GET | `/api/content/releases` · POST `/releases/:id/restore` | any / editor |
| GET | `/api/bookings?status&q&from&to&page&limit` · `/:id` · `/export.csv` | any |
| PATCH / DELETE | `/api/bookings/:id` | editor / owner |
| GET | `/api/messages?kind&status&archived&q&page` · `/:id` · `/:id/cv` · `/export.csv` | any |
| PATCH / DELETE | `/api/messages/:id` | editor / owner |
| GET / POST | `/api/media` (multipart `files`, max 20 × 10 MB) | any / editor |
| PATCH / DELETE | `/api/media/:id` (blocked while the image is used; `?force=true`) | editor |
| GET | `/api/stats/overview` | any |
| GET / POST / PATCH / DELETE | `/api/users` | owner |
| GET | `/api/health` | — |

## Security notes
- Passwords are hashed with bcrypt. JWTs are signed with HS256, and tokens issued before a password change are rejected.
- Rate limits: login 10 per 15 min, forms 20 per hour, API 300 per minute.
- Uploads get random file names and must match an allowlist of MIME type + extension. SVG is blocked. CVs are never served publicly.
- CSV exports neutralise spreadsheet formulas.
- `.env` is git-ignored. Never commit `DB_URI` or `JWT_SECRET`.

## Emails

The server emails the team and the client (`src/modules/email`):

| Event | Team | Client |
|---|---|---|
| New booking | details, reply-to client | “we received it” + reference |
| Booking confirmed / cancelled (dashboard) | — | confirmation with `.ics` invite / cancellation |
| Contact, partnership, job (CV attached), newsletter | ✓ | acknowledgement (AR + EN) |

- `EMAIL_PROVIDER=smtp`: sends for real (set `SMTP_*`, `EMAIL_FROM`, `PUBLIC_SITE_URL`). `file`: saves `.eml` previews to `emails-outbox/` and sends nothing. `none`: off.
- Recipients and on/off switches come from the published dashboard settings (Settings › Emails, Forms recipient, Booking notification email).
- Every attempt is logged (`GET /api/email/log`). `POST /api/email/test` (owner) checks the SMTP login and sends a test email.
- Until SMTP is configured, responses carry `notified: false`, and the website keeps sending its FormSubmit notification so nothing is missed.

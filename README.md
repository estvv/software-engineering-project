# SeatTogether

Semester project for ISE4133 Software Engineering (Inha University, Fall 2026), team 15 (EPITECH): **Esteve BASCUNANA** (12264733), **Adam LARKEM** (12264692).

SeatTogether helps Inha students find a free table in the student cafeteria during the lunch rush. A student sees a live map of the room, marks the table they sit at, and frees it when leaving. A student eating alone can show that they are open to company, and a student about to leave can tell the people still looking for a table. Cafeteria staff have a live view of the room and can free a table that someone forgot.

**Version:** `v1.0.0` (final version, 2026-12-08). See [CHANGELOG.md](CHANGELOG.md).

| Feature | What the user does | Result |
|---|---|---|
| S1 Live map | Opens the page | 8 tables of the real cafeteria, each "free" or "occupied" (color and text), free tables and seats counted, refreshed every 5 s |
| S2 Check-in / check-out | Selects a free table → "I'm sitting here"; later "I'm leaving" | The table is occupied on every map; a taken table cannot be claimed (R1); a forgotten check-in ends after 60 min (R2) |
| S3 Open to company | Ticks "Show that I'm open to company" | The table shows "open to company", without any name |
| S4 Leaving soon | Ticks "I'm leaving in a few minutes" | The table shows "leaving soon" for 10 min (R3); when the room is full the map lists it |
| S5 Staff view | Opens `/staff` with the staff key | Counts, check-in times, and "Free table" for a table left without check-out |

---

## Quick start (Docker, recommended)

Requires **Docker** with **Compose v2** (Docker Desktop on Windows and macOS, or Docker Engine on Linux). Nothing else: no Node.js, no PostgreSQL.

```bash
git clone https://github.com/estvv/software-engineering-project.git seattogether
cd seattogether
cp .env.example .env          # optional: edit POSTGRES_PASSWORD and STAFF_KEY
docker compose up --build -d  # first build takes 1-3 minutes
```

Then open:

- **Student map:** <http://localhost:3000>
- **Staff view:** <http://localhost:3000/staff>, key = the `STAFF_KEY` value in `.env` (`change-me-staff` in the example file)

Check that it runs: `docker compose ps` shows `app` and `db` as `healthy`, and <http://localhost:3000/api/health> answers `{"status":"ok","store":"postgres"}`.

### Sample data

The map starts empty (every table free). To see a lunch rush, run:

```bash
bash scripts/sample_data.sh     # T1, T3, T4, T6, T7 occupied; T6 open to company; T3 leaving soon
```

The layout (8 tables, 24 seats, from the team's [sketch](docs/evidence/2026-12-06_cafeteria_sketch.png)) is in [`data/layout.json`](data/layout.json). Sample check-ins end by themselves after 60 minutes, or free them in the staff view.

### Try the main flow

1. Open <http://localhost:3000>, select a free (green) table, press **I'm sitting here**. The table turns red and "Your table" appears under the buttons.
2. Open the same address in a **private window** or another browser (another "student"): the table is occupied there within 5 s. Trying to check in at it gives "Table already occupied".
3. Back in the first window, tick **I'm leaving in a few minutes**: the table turns blue, "leaving soon", on both maps.
4. Press **I'm leaving T…**: the table is free again.
5. Open <http://localhost:3000/staff>, enter the staff key: counts and check-in times. "Free table" then "Confirm" frees a table without its token.

### Stop, reset, logs

```bash
docker compose logs -f app      # JSON logs (no token, no student data)
docker compose down             # stop; check-ins are kept in the "pgdata" volume
docker compose down -v          # stop and delete the stored check-ins
```

### Settings (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_PASSWORD` | `change-me` in the example, **required** | Password of the bundled PostgreSQL. Compose refuses to start without it |
| `STAFF_KEY` | `change-me-staff` in the example | Key for `/staff`. Empty = staff view turned off. For a real deployment: `openssl rand -hex 16` |
| `APP_PORT` | `3000` | Port on your machine |
| `APP_IMAGE` | `seattogether:local` | Set to `ghcr.io/estvv/software-engineering-project:v1.0.0` to use the image built by CI instead of building it (`docker compose pull app`) |

### Troubleshooting

| Problem | Fix |
|---|---|
| `set POSTGRES_PASSWORD, see .env.example` | You skipped `cp .env.example .env` |
| `port is already allocated` | Another program uses port 3000: set `APP_PORT=3001` in `.env` and open <http://localhost:3001> |
| Staff view: "turned off on this server" | `STAFF_KEY` is empty in `.env`: set it, then `docker compose up -d` |
| Staff view: "Wrong staff key." | Use the exact `STAFF_KEY` value from `.env` |
| You changed `POSTGRES_PASSWORD` after a first run | The volume keeps the old password: `docker compose down -v`, then `up` again |

---

## Run without Docker (development)

Requires **Node.js 22** (the version used in CI and in the image).

```bash
npm ci
npm run dev                     # http://localhost:3000
```

Without `DATABASE_URL`, check-ins are kept **in memory** and lost on restart (a warning is logged). The staff view needs `STAFF_KEY`:

```bash
STAFF_KEY=dev-key npm run dev
```

To use PostgreSQL, set `DATABASE_URL=postgres://user:password@host:5432/db`; the `checkins` table is created (or upgraded) on first use.

## Tests

```bash
npm test                        # 125 unit, API and UI tests (Vitest; the 11 PostgreSQL store tests need TEST_DATABASE_URL)
npm run test:coverage           # same, with a coverage report in coverage/
npm run lint
npx tsc --noEmit                # on a fresh clone, run `npm run build` or `npx next typegen` first
npm run build
bash scripts/compose_smoke.sh   # system check on Docker: 15 checks (check-in, restart, S4, staff key, logs)
```

The PostgreSQL store tests are skipped unless `TEST_DATABASE_URL` is set:

```bash
docker run -d --rm --name st-pg -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:17-alpine
TEST_DATABASE_URL=postgres://postgres:dev@localhost:5432/postgres npm test
```

### CI/CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request:

1. **Lint, test, build:** `npm ci`, `npm audit --omit=dev`, `npm run lint`, tests with coverage on a real PostgreSQL, `npm run build`.
2. **Docker:** builds the image and runs `scripts/compose_smoke.sh` against it.
3. **Delivery:** on `main` or a `v*` tag, publishes the image to `ghcr.io/estvv/software-engineering-project` (`latest` or the version, plus `sha-<commit>`).

## How it is built

One Next.js application (App Router, TypeScript) with a PostgreSQL database. Four components ([Architecture](docs/Architecture_v1.md)); the UI applies no rule, it only shows what the API returns (decision D1).

| Component | Files |
|---|---|
| C1 UI | `app/page.tsx` (student map), `app/staff/page.tsx` (staff view) |
| C2 Seat Status Service | `lib/seatStatus.ts` (rules R1, R2, R3), routes in `app/api/`, errors in `lib/apiErrors.ts`, staff key in `lib/staffAuth.ts` |
| C3 Table Layout | `data/layout.json`, `lib/layout.ts` |
| C4 Status Store | `lib/statusStore.ts` (PostgreSQL, or memory without `DATABASE_URL`); tokens stored hashed (`lib/token.ts`) |
| Operations | `app/api/health/route.ts`, `lib/log.ts` (JSON logs) |
| Deployment | `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml` |

API: [docs/API_contract.md](docs/API_contract.md). Student API: `GET /api/tables`, `POST /api/tables/{id}/checkin`, `…/checkout`, `…/company`, `…/leaving`. Staff API: `GET /api/staff/tables`, `POST /api/staff/tables/{id}/release`. Health: `GET /api/health`.

## Known limitations

- **No accounts.** A check-in is proven by a random token kept in the browser. One browser holds one table, but a student with two browsers can hold two. A lost token keeps the table occupied until staff free it or 60 minutes pass.
- **Layout from a hand sketch**, not measured in the room. Not tested with real students (P1 dropped) nor on a real phone or with a screen reader.
- **Staff view:** one shared key, no staff accounts, no limit on wrong attempts (logged).
- **Polling every 5 s**, not push. Load test: p99 53 ms at 60 req/s on one laptop ([evidence](docs/evidence/2026-12-06_load_and_accessibility_check.md)).

## Documents

| Document | Content |
|---|---|
| [M1_product_vision.md](docs/M1_product_vision.md) | Vision, scope, assumptions, prototype plan |
| [M2_story_slice.md](docs/M2_story_slice.md) | Persona, stories S1–S5 with acceptance criteria |
| [BACKLOG.md](docs/BACKLOG.md) | Ordered Product Backlog, Definition of Done |
| [Architecture_v1.md](docs/Architecture_v1.md) | Components, decisions, updates up to v1.0.0 |
| [API_contract.md](docs/API_contract.md) | Operations, JSON, errors, traceability |
| [Traceability.md](docs/Traceability.md) | Criteria to tests and evidence, defects |
| [Maintenance.md](docs/Maintenance.md) | Observability, technical debt, runbook, release process |
| [Security_review.md](docs/Security_review.md) | Threats, privacy and accessibility decisions |
| [docs/evidence/](docs/evidence/) | Test runs, screenshots, load test, [final check](docs/evidence/2026-12-08_final_check.md) |
| [docs/report/](docs/report/) | Midterm, Week 13, Week 14 and final reports |
| [AI_USAGE.md](docs/AI_USAGE.md) | AI tool use and team checks |

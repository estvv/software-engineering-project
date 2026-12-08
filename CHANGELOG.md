# Changelog

All notable changes to SeatTogether. Versions are Git tags; each tag is published as a Docker image by CI.

## v1.0.0 — 2026-12-08 (final version, Week 15)

### Added
- **S4, "I'm leaving in a few minutes"**: a student at a table announces that it will be free soon. Every map shows the table as "occupied, leaving soon" (light blue), and when no table is free the message lists it ("Leaving soon: T3"). Rule **R3**: shown for 10 minutes at most, ends with the check-in. `POST /api/tables/{id}/leaving`.
- **S5, staff view** at `/staff`, protected by `STAFF_KEY`: counts of free tables and seats, tables leaving soon and open to company, check-in and end time of each occupied table, and "Free table" (with confirmation) for a table left without check-out or whose token was lost (#33). A release never removes a check-in made after the list was loaded (409 `CHECKIN_CHANGED`). `GET /api/staff/tables`, `POST /api/staff/tables/{id}/release`.
- Student map: "3 of 8 tables free · 8 of 24 seats" above the map, and a color legend.
- `scripts/sample_data.sh`: a lunch rush on the real layout, for a demo or a manual check.
- `compose_smoke.sh`: 15 checks (was 9), including S4, the staff key and the staff release.

### Fixed
- Staff release compared times at microsecond precision (PostgreSQL) against the milliseconds of the API, so a check-in written with microseconds could never be freed. Found while recording the demo; store test added.

### Changed
- Database: column `leaving_at` added with `ADD COLUMN IF NOT EXISTS`; an existing volume is upgraded on first use.
- `.env.example` and `docker-compose.yml`: `STAFF_KEY`.
- Backlog: the former "S4" (zone reports) is now Z1, not planned.

### Checked
- 125 tests with PostgreSQL (was 70), 92.8% of lines; lint, type check, build, `npm audit --omit=dev` 0; `compose_smoke.sh` 15/15. [Final check](docs/evidence/2026-12-08_final_check.md).

## Week 14 changes (2026-12-06), included in v1.0.0

### Added
- **P2, real cafeteria layout** (#24): 8 tables and 24 seats from the team's [sketch](docs/evidence/2026-12-06_cafeteria_sketch.png), replacing the temporary 3 × 4 grid. The two long tables cover two rows on the map; each table shows its number of seats. Layout fields `rowSpan`, `colSpan`, `seats` (optional, added to the API contract).
- Layout check (`lib/layout.test.ts`): no duplicate ID, no overlap, no table outside the grid.

### Fixed
- **TD6:** the "Your table" box no longer pushes the map down; blocks that appear during use are under the map and the buttons.
- **Keyboard:** the focus is no longer lost after "I'm sitting here" or "I'm leaving"; it goes to "Your table" or back to the selected table.
- **Phone:** the map fits a 360 px screen; long labels ("occupied, open to company") wrap inside the table.

### Checked
- Load test (TD7): p99 53 ms at 60 req/s (300 open pages), about 2,000 req/s at saturation, R1 holds under 50 parallel check-ins. [Evidence](docs/evidence/2026-12-06_load_and_accessibility_check.md).
- UI tests for TD6 and a keyboard-only flow (16 UI tests).

### Changed
- P1 (test with real students, #30) dropped for lack of time.

## v1.0.0-rc1 — 2026-11-27 (Milestone 5, release candidate)

### Added
- **S3 "open to company"** (`POST /api/tables/{id}/company`): opt-in toggle in "Your table", off at each new check-in, shown on the map as text and color. Acceptance criteria S3-AC1..3 proposed in [M2](docs/M2_story_slice.md) section 6.
- **"Your table" after a reload** (#34): the page remembers my check-in in this browser, shows its end time and an "I'm leaving" button.
- **PostgreSQL store** (#35): check-ins survive a restart. Memory store kept for tests and `npm run dev`.
- **Docker image and Compose file** (app + PostgreSQL 17), non-root, with a healthcheck.
- **CI/CD** (GitHub Actions): dependency audit, lint, tests with a PostgreSQL service, coverage report, build, Docker system check; image published to GHCR on `main` and on tags.
- **Observability:** `GET /api/health`, JSON event and error logs ([Maintenance.md](docs/Maintenance.md)).
- **Automatic map refresh** every 5 s (#29), with a "Connection lost" warning.
- Automated UI tests for S1-AC1 and S1-AC2.

### Changed
- Check-in tokens are stored as SHA-256 hashes. Check-ins made before this version cannot be checked out and free themselves within 60 minutes.
- R1 is enforced atomically in the database, so two simultaneous check-ins at one table cannot both succeed.
- Only one check-in at a time from the same browser (#32, browser-side only, see [Security_review.md](docs/Security_review.md) D-S1).
- Security headers (no framing, nosniff, no referrer), no `X-Powered-By`.
- Next.js 16.4.1 → 16.4.6 (security advisories).

### Known issues
- The table layout is still a temporary 3 × 4 grid (P2, #24).
- No real student has used the product yet (P1, #30).
- A lost token keeps the table occupied for up to 60 minutes (#33, accepted).
- No load test yet; the map moves down when "Your table" appears (TD6, TD7 in [Maintenance.md](docs/Maintenance.md)).

## midterm-v1 — 2026-10-20

S1 map of free and occupied tables, S2 check-in / check-out with token, rules R1 (reject check-in at an occupied table) and R2 (60-minute expiry). In-memory store, temporary layout.

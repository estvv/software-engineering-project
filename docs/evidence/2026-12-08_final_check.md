# Final check, version v1.0.0 (Week 15)

**Date:** 2026-12-08
**Version:** `main`, tagged `v1.0.0` after CI (feature commit `0bd4b9b` plus the fix in section 4)
**Environment:** Linux laptop, Docker 29.9.3, Compose 5.7.1, image built from the `Dockerfile` (Node 22) + `postgres:17-alpine`, Google Chrome (driven by Playwright, two separate browser profiles for two students). Local Node.js 20 for the test runner.

## 1. Automated checks

| Check | Command | Result |
|---|---|---|
| Unit, API and UI tests, with PostgreSQL | `TEST_DATABASE_URL=… npm run test:coverage` | 125 passed, 1 skipped (a PostgreSQL-only case on the memory store); 92.8% of lines, 93.6% of branches |
| Lint, types, build | `npm run lint`, `npx tsc --noEmit`, `npm run build` | OK |
| Production dependencies | `npm audit --omit=dev` | 0 vulnerabilities |
| System check on Docker | `bash scripts/compose_smoke.sh` | 15/15 (health, frame header, check-in, restart keeps the check-in, S4 leaving soon, check-out, staff 401 without key, staff release, logs without token or staff key) |

## 2. Setup from the README, on a fresh clone

Steps: `git clone`, `cp .env.example .env`, `docker compose up --build -d`, `bash scripts/sample_data.sh`. Only change: `APP_PORT=3100` because port 3000 was in use (the README's troubleshooting row).

| Expected | Actual |
|---|---|
| `/api/health` answers `{"status":"ok","store":"postgres"}` | As expected |
| Sample data: T1, T3, T4, T6, T7 occupied; T6 open to company; T3 leaving soon | As expected |
| Staff API accepts the key of `.env.example` | 200 |
| `docker compose down -v` removes everything | As expected |

## 3. Main flow with two students and staff (browser)

Sample data loaded. Student A and student B are two separate browser profiles on a 390 × 844 phone screen; staff on a 1280 px screen.

| # | Action | Expected | Actual |
|---|---|---|---|
| 1 | A selects T2, "I'm sitting here" | T2 occupied, "yours", "Your table: T2" | `T2 occupied 2 seats YOURS` |
| 2 | B waits one refresh | T2 occupied on B's map within 10 s | Occupied after 5.5 s |
| 3 | B selects T2, "I'm sitting here" (R1) | Refused | "Table already occupied." |
| 4 | A ticks "I'm leaving in a few minutes" (S4-AC1) | T2 "occupied, leaving soon" on B's map | As expected |
| 5 | Staff key "wrong-key" (S5-AC4) | Refused, key asked again | "Wrong staff key." |
| 6 | Staff key from `.env` (S5-AC1) | Counts | 2 / 8 tables free, 6 / 24 seats free, 2 leaving soon, 1 open to company |
| 7 | Staff: "Free table" on T7, then "Confirm: free T7" (S5-AC2) | T7 free | "T7 is free again on every student's map." |
| 8 | B waits one refresh | T7 free on B's map | `T7 free` |
| 9 | A presses "I'm leaving T2" (S2-AC2) | T2 free | "Table T2 is free again. Thank you!" |

Screenshots: student A after step 4, and the staff view after step 7.

![Student A, leaving soon, 390 px](2026-12-08_student_leaving_soon_phone.png)

![Staff view](2026-12-08_staff_view.png)

## 3b. Manual runs by both members

- **Esteve** tested the final version by hand in the browser: the main flow with two browsers (check-in, refresh on the other phone, R1 refusal, open to company, leaving soon, check-out) and the staff view (wrong key, counts, freeing a table).
- **Adam** validated the final version by hand on his own machine, on the same flow and the staff view.

## 4. Defect found while recording the demo

| Defect | Cause | Fix | Check |
|---|---|---|---|
| Staff "Free table" on T7 answered "Someone else sat at this table since the list was loaded", although nobody had | The demo inserted T7 directly in SQL with `now()`, which keeps microseconds; the API sends times in milliseconds, so `checked_in_at = $2` never matched. Check-ins made through the app (millisecond times) were not affected | `releaseIfSame` compares `date_trunc('milliseconds', checked_in_at)` | New PostgreSQL store test "releaseIfSame matches a check-in stored with microseconds": failed before the fix, passes after; demo re-recorded |

## What this does not show

- No real student or staff member used it (P1 dropped); the 10-minute R3 value is not validated with users.
- Not on a real phone, real network or with a screen reader.
- The demo video was recorded on the same stack with the same sample data.

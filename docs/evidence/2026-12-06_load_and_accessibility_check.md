# Cafeteria layout, load test, layout shift and accessibility check (Week 14)

**Date:** 2026-12-06
**Version:** `main` after `v1.0.0-rc1`, with the TD6 and focus fixes below
**Environment:** Linux, Intel Core Ultra 7 155U (14 threads), 30 GB RAM, Docker 29.9.3, Compose 5.7.1, app image built from the `Dockerfile` (Node 22) + `postgres:17-alpine`, `autocannon` 8, Google Chrome (headless). Client and server on the same laptop, so network time is not included.

## 0. Real cafeteria layout (P2, #24)

**Input:** the team's sketch of the cafeteria: 8 tables, crosses for the chairs.

![Sketch of the cafeteria](2026-12-06_cafeteria_sketch.png)

**Change:** `data/layout.json` now has 8 tables on a 3 × 4 grid, numbered column by column (T1 long table on the left wall, T8 long table on the right wall, both over two rows), with the number of seats drawn on the sketch (24 in total). The light green shapes on the sketch have chairs, so they are counted as tables. Fields `rowSpan`, `colSpan` and `seats` are optional and were added to the [API contract](../API_contract.md); C2 did not change.

**Check:** `lib/layout.test.ts` (8 tables, 24 seats, no duplicate, no overlap, inside the grid) and a UI test for a table over two rows. Map on the Compose stack with T1 and T3 checked in and T6 open to company:

![Map of the real cafeteria](2026-12-06_cafeteria_map_desktop.png)

**Limit:** positions and seats are read from a hand sketch, not measured in the room.

## 1. Load test (TD7)

Stack started with `docker compose up --build -d` (PostgreSQL store), T2, T5, T7, T10 checked in as sample data.

**Target:** at the lunch rush, 300 open pages polling every 5 s send 60 requests per second to `GET /api/tables` ([Maintenance.md](../Maintenance.md) TD2). We want 99% of map requests under 500 ms, so that a check-in shows in another browser well within the 10 s of the refresh criterion.

| Run | Command | Requests | Latency p50 / p99 / max | Errors |
|---|---|---|---|---|
| A. Lunch rush (300 pages) | `npx autocannon -c 20 -R 60 -d 30 http://localhost:3457/api/tables` | 1,800 in 30 s (60 req/s) | 10 ms / 53 ms / 82 ms | 0 |
| B. Saturation | `npx autocannon -c 50 -d 20 http://localhost:3457/api/tables` | 41,000 in 20 s (about 2,000 req/s) | 22 ms / 51 ms / 240 ms | 0 |
| C. Everyone checks in at T1 at once (R1 under load) | `npx autocannon -c 50 -d 10 -m POST http://localhost:3457/api/tables/T1/checkin` | 16,242 in 10 s | 27 ms / 57 ms / 109 ms | 1 × 201, 16,241 × 409 |

**Result:** target met. Run A has a p99 of 53 ms, about 10× under the target. Run B shows a margin of about 30× the expected load before the latency grows. Run C: exactly one check-in succeeded, all the others got "Table already occupied" (R1 holds under concurrency, same result as the `statusStore` concurrency test). After the runs: `/api/health` 200, both containers `healthy`, no `"level":"error"` line in the app logs.

**Limits:** one laptop, client and server on the same machine; no real network or phone; only one app container.

## 2. Layout shift (TD6)

**Before:** the "Your table" box appeared above the map after a check-in and pushed the tables down, so a quick second tap could land on another table.

**Change:** `app/page.tsx`. Blocks that appear during use ("Your table", "Connection lost", messages) are now under the map *and* under the action buttons. Only "No free table reported right now" stays above the map (S1-AC2). Putting "Your table" right under the map was not enough: it would have pushed "I'm sitting here" down, and a double tap could hit "I'm leaving T1".

**Check:** UI test "TD6: the map and the action buttons come before the boxes that appear after a check-in" (`app/page.test.tsx`).

## 3. Keyboard-only use

**Method:** UI test "a student can pick a table, check in and leave with the keyboard only" (`@testing-library/user-event`, Tab / Enter / Space only).

**Problem found:** after "I'm sitting here", the button becomes disabled (one check-in at a time) and the keyboard focus was lost: the next Tab went back to the top of the page (T1). The same happened after "I'm leaving T1", whose box disappears.

**Fix:** after an action, the focus goes back to the control that was used; if it is now disabled or gone, it moves to the "Your table" box (after a check-in) or to the selected table on the map (after leaving). The box has a visible focus outline.

**Check:** the test now passes the whole flow (select T1 → check in → focus on "Your table" → Tab → "I'm leaving T1" → focus back on T1). UI test file run 5 times in a row: 16/16 each time.

## 4. Phone screen

**Method:** headless Chrome at 360 × 800 and 390 × 844 CSS pixels (common Android and iPhone widths), against the Compose stack.

**Problems found:** at 390 px the map was wider than the screen (the fourth column touched the edge), and the label of a table "occupied, open to company" overflowed its square.

**Fix:** `app/page.tsx`, `app/page.module.css`. Map columns may shrink below their text width; a table grows taller when its label wraps; slightly smaller status text under 480 px.

**Check:** screenshot at 360 px after the fix, on the real layout: all 8 tables and labels fit:

![Map on a 360 px wide phone screen](2026-12-06_phone_360px.png)

Desktop (1280 px) checked too: unchanged apart from tables no longer being forced square.

## 5. Other checks on this version

`npm test` 69 passed (1 skipped: PostgreSQL store test without `TEST_DATABASE_URL`), `npm run lint`, `npx tsc --noEmit`, `npm run build` OK, `npm audit --omit=dev` 0 vulnerabilities, `bash scripts/compose_smoke.sh` 9/9.

## What this does not show

- Not tested on a real phone or with a screen reader (VoiceOver or TalkBack).
- The load test does not include a real network or Wi-Fi at the cafeteria. It ran on the temporary 12-table layout; the 8-table layout sends a smaller response.

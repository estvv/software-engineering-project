# Requirements-to-test traceability — SeatTogether

**Team:** EPITECH
**Course:** Week 11 (issue #31), updated for Week 13 (M5 release candidate)
**Last updated:** 2026-12-06

This page links each criterion to the tests and evidence that support it, and names what they do not show. A passing test only supports the cases it checks (Sommerville, Ch. 9).

## 1. Criteria to tests

Test files: **U** = `lib/seatStatus.test.ts` (unit, C2), **S** = `lib/statusStore.test.ts` (C4 contract, memory and PostgreSQL), **R** = `app/api/tables/route.test.ts`, `app/api/tables/[id]/checkin-checkout.test.ts`, `app/api/tables/[id]/company.test.ts`, `app/api/tables/[id]/leaving.test.ts`, `app/api/staff/staff.test.ts`, `app/api/health/route.test.ts` (feature, through the API), **K** = `lib/staffAuth.test.ts`, **L** = `lib/layout.test.ts` (C3), **UI** = `app/page.test.tsx` and `app/staff/page.test.tsx` (C1, fake API), **Sys** = `scripts/compose_smoke.sh` (Docker deployment, runs in CI).

| Criterion | Requirement | Automated tests | Manual or system evidence | Status |
|---|---|---|---|---|
| S1-AC1 | Free and occupied tables shown, each with color and text label | U "S1-AC1"; R "shows a checked-in table as occupied"; UI "S1-AC1" | [UI check](evidence/2026-10-17_c1_ui_check.md) step 1, re-run by Esteve | Passed |
| S1-AC2 | "No free table reported right now" above the map | U "S1-AC2"; R "returns noFreeTable"; UI "S1-AC2" | UI check step 5 (AI run only) | Passed |
| P2 | The map follows the real cafeteria (8 tables, 24 seats, long tables over two rows) | L "P2" (2); UI "P2: a long table covers several rows" | [Sketch](evidence/2026-12-06_cafeteria_sketch.png) and [map screenshot](evidence/2026-12-06_cafeteria_map_desktop.png) | Passed. Layout read from a sketch, not measured |
| S2-AC1 | Check-in makes the table occupied | U "S2-AC1"; R "S2-AC1" | UI check step 1, re-run by Esteve; `api_check.sh` steps 1–2 | Passed |
| S2-AC2 | Check-out makes the table free | U "S2-AC2"; R "S2-AC2" | UI check step 4 (AI run only); `api_check.sh` step 5 | Passed |
| R1 | Check-in at an occupied table is rejected | U "R1"; R "R1"; S "R1 under concurrency" (20 parallel claims, PostgreSQL) | UI check step 2 (AI run only); `api_check.sh` step 3 | Passed |
| R2 | A check-in expires after 60 minutes | U three "R2" tests, on both sides of the limit | D1 check in the UI check, with the duration set to 5 s | Passed. The 60 min value is not validated with users |
| Security | Only the check-in token can free a table | U "security"; R "security" | UI check step 3 (AI run only); `api_check.sh` step 4 | Passed |
| Refresh (#29) | A check-in shows in another browser within 10 s | UI "within 10 s", with a fake API | [Refresh check](evidence/2026-11-07_auto_refresh_check.md), AI run only | Passed on localhost, team re-run pending |
| S3-AC1 | Open to company shown on the map | R "S3-AC1" (2); UI "S3-AC1" | [RC check](evidence/2026-11-27_release_candidate_check.md) steps 2–3, AI run only | Passed. Criteria proposed, to be agreed by the team |
| S3-AC2 | It ends with the check-in | R "S3-AC2"; S "a new check-in … starts closed" | RC check step 4 | Passed |
| S3-AC3 | Off by default, token needed, no personal data | R "S3-AC3" (2); UI "S3-AC3"; S "setOpen needs the right token" | — | Passed |
| S4-AC1 | "Leaving soon" shown on every map; listed under "No free table" | U "S4-AC1" (2); R "S4-AC1" (2); UI "S4-AC1" (2) | [Final check](evidence/2026-12-08_final_check.md); demo video | Passed |
| S4-AC2, R3 | Shown 10 minutes at most; ends with the check-in; new check-in starts without it | U "R3" (both sides of 10 min), "S4-AC2" (2); R "S4-AC2"; S "setLeaving keeps open to company, and a new claim clears both" | Sys "the map shows T1 leaving soon" | Passed. 10 min not validated with users |
| S4-AC3 | Token needed | U "S4-AC3"; R "S4-AC3"; S "setLeaving needs the right token" | — | Passed |
| S5-AC1 | Staff view: counts and check-in times, no token | U "S5-AC1", "never returns a token"; R "S5-AC1"; UI staff "shows the counts" | Final check; demo video | Passed |
| S5-AC2 | Staff free a forgotten table | U "S5-AC2"; R "S5-AC2"; UI staff "S5-AC2" (confirmation step) | Sys "staff free a forgotten table" | Passed |
| S5-AC3 | Not if another student sat down since | U "S5-AC3"; R "S5-AC3"; S "releaseIfSame" | — | Passed |
| S5-AC4 | Wrong key 401, no key on the server 503 | K (7); R "S5-AC4" (2); UI staff "S5-AC4" | Sys "staff list without the key returns 401"; "the staff key never appears in the logs" | Passed |
| #34 | After a reload, the page shows my table | UI "#34" (2), "reads a check-in saved by the previous version" | RC check step 3 | Passed |
| #35 | Check-ins survive an app restart | S (PostgreSQL) | Sys "still occupied after the restart", in CI | Passed |
| Health | `/api/health` reports the store, 503 when it is down | R "health" (2) | Sys "/api/health reports the PostgreSQL store" | Passed |
| Security | Stored token cannot free a table; no token in logs; no framing | U "token storage" (2) | Sys header and log checks | Passed |

Not testable: Z1 (zone reports) has no acceptance criteria and is not planned. S3, S4 and S5 have criteria and pass, but no student or staff member has used them: P1 (#30) was dropped for lack of time.

## 2. Coverage by test level

| Level | Current state (2026-12-08, v1.0.0) | Remaining limit |
|---|---|---|
| Unit | C2 rules and token hashing (`lib/seatStatus.test.ts`), C4 contract on both stores | Coverage shows that lines ran, not that the expected results are right |
| Feature (API) | Route tests for every operation, including S3, S4, the staff API and health | Route handlers are called directly, without HTTP |
| UI | 24 tests: refresh, S1 display, P2 layout, #34, #32, S3, S4, count, TD6, keyboard-only flow; staff view (4) | Fake API; jsdom, not a real browser |
| System | `compose_smoke.sh` 15 checks on the Docker image, **in CI on every push**; browser run of the main flow with two students and staff ([final check](evidence/2026-12-08_final_check.md)) | Desktop Chrome only |
| Acceptance | Team-run scenarios only | No real student has used the product. P1 (#30) dropped (2026-12-06) |
| Regression | **Automated:** CI runs all tests with PostgreSQL on every push and pull request | — |
| Performance | `autocannon` on the Compose stack (2026-12-06): p99 53 ms at 60 req/s (300 open pages), about 2,000 req/s at saturation, R1 holds with 50 parallel check-ins ([load check](evidence/2026-12-06_load_and_accessibility_check.md)) | One laptop, no real network |
| Security | Token checks, hashed storage, headers, logs, `npm audit` in CI. [Security_review.md](Security_review.md) | No rate limit (decision D-S2); no abuse testing |

Coverage on 2026-12-08 (`npm run test:coverage` with PostgreSQL): 125 tests, 92.81% of lines, 93.59% of branches (2026-11-27: 70 tests, 92.04%).

## 3. Defect triage

Defects are tracked as GitHub issues in the milestone "M5 Release candidate". Severity is the effect on the main task (find a table, check in, check out). Decisions updated on 2026-11-27 (proposed by Claude Code, to confirm by the team).

| Issue | Defect | Severity | Decision | State |
|---|---|---|---|---|
| #35 | In-memory store loses all check-ins on restart | High | PostgreSQL store | **Fixed** in Week 12, checked in CI |
| #34 | After a reload the page does not show which table is mine | Low | Remember my check-in in the browser | **Fixed** in Week 13 |
| #32 | One student can occupy several tables at once | Medium | Browser-side limit only; server-side would need accounts or IP addresses (D-S1) | **Partly fixed**, remaining risk accepted |
| #33 | A lost token leaves the table occupied for up to 60 minutes | Medium | #34 removes the reload case; since v1.0.0 staff free the table (S5, D-S3) | **Fixed** in v1.0.0 (staff view) |
| TD6 | Map moves down when "Your table" appears | Low | Small UI change | **Fixed** 2026-12-06, UI test "TD6" |
| A11Y-1 | Keyboard focus lost after "I'm sitting here" (found by the keyboard test) | Medium | Give the focus back after each action | **Fixed** 2026-12-06, UI test "keyboard only" |
| A11Y-2 | On a 390 px phone the map overflows the screen and "open to company" overflows its table | Medium | Shrinkable columns, taller tables | **Fixed** 2026-12-06, [screenshot](evidence/2026-12-06_load_and_accessibility_check.md) |

## 4. Next test work

1. P1 (#30), a test with real students, was dropped for lack of time: there is no acceptance evidence from users.
2. Load test: done (2026-12-06), target p99 < 500 ms met.
3. Keyboard-only and phone width: done (2026-12-06). Still to do: a real phone and a screen reader ([Security_review.md](Security_review.md) section 6).
4. Team re-runs of the AI-only checks (refresh, RC check). The v1.0.0 [final check](evidence/2026-12-08_final_check.md) re-runs the refresh, R1, S4 and S5 in a real browser.

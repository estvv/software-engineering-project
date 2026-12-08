# M2 Story Slice — SeatTogether

**Team:** EPITECH
**Product:** SeatTogether
**Members:** Esteve BASCUNANA (12264733), Adam LARKEM (12264692)
**Date:** 2026-09-29
**Status:** Draft. Expected behavior only. No test has been executed and no user feedback has been collected.

This file is the Week 4 story slice. The full M2 (backlog and requirements specification) also includes the ordered Product Backlog in [BACKLOG.md](BACKLOG.md).

---

## 1. Context (from M1)

**M1 input: user and problem**
Inha University students who struggle to find a free table in the cafeteria during the lunch rush, and who sometimes eat alone and might welcome company. Today they scan the room visually, sometimes doing a full lap with a tray in hand.

**Feedback received:** No feedback yet. The M1 prototype test with 8–10 students has not been run.

**Revision or decision to retain the current direction, with a reason**
We retain the M1 direction. No new evidence has been collected since M1, so there is nothing that justifies a change. For this slice we focus on the "find a free table" flow, because the social feature ("open to company") is displayed on the same table map and depends on it.

**User profile (proto-persona)**
An Inha student on a lunch break, holding a tray, with roughly 30–60 minutes to eat. Comfortable with a smartphone, but with limited free hands while carrying food. Wants to sit down quickly.

**Evidence source, or clearly labeled assumption**
- Known (team's own repeated experience as cafeteria users): the cafeteria is crowded at peak time and free tables are hard to spot from a distance.
- Assumed: most students can access their phone when arriving; the problem is frequent for many students (M1 assumption #3, confidence Medium); students will perform check-in (M1 assumption #2, confidence Low).

**Scenario**
It is 12:15 and a student arrives at the cafeteria with a full tray. Instead of walking around the room, they open SeatTogether, see which tables are free, and go straight to one. Once seated, they mark the table as occupied so that other students do not walk to it for nothing.

---

## 2. S1 — First core story

**As a** student arriving at the cafeteria with a tray, **I want** to see which tables are free on a map of the cafeteria, **so that** I can go directly to a free table instead of walking around searching.

**S1-AC1**
Given table T1 is marked free and table T2 is marked occupied,
when the student opens the cafeteria map,
then T1 is displayed as free and T2 as occupied, and each state is shown with both a distinct color and a text label, without the student needing to tap a table.

**S1-AC2**
Given every table is marked occupied,
when the student opens the cafeteria map,
then the app displays the message "No free table reported right now" above the map.

**Priority and rationale; dependency**
Priority 1. This is the value the user sees directly, and it is the first screen of the M1 clickable prototype.
Dependency: S1 needs table statuses, which S2 produces. In the prototype, statuses are simulated by the facilitator.

---

## 3. S2 — Second core story

**As a** student who has just sat down at a table, **I want** to mark my table as occupied by selecting it and confirming once, and free it when I leave, **so that** other students do not walk to a table that is already taken.

**S2-AC1**
Given table T1 is displayed as free,
when the student selects T1 and confirms "I'm sitting here",
then T1 is displayed as occupied on the map.

**S2-AC2**
Given the student is checked in at T1,
when the student selects "I'm leaving",
then T1 is displayed as free on the map.

**Priority and rationale; dependency**
Priority 2. It provides the data that S1 displays, but from the user's point of view it happens after finding a table.
Dependency: S2 selects the table on the map displayed by S1, so S2 needs the S1 map screen. S2's status logic does not depend on S1.

---

## 4. Alternate/invalid case, exclusions, open questions

**One rule still needing agreement**
A table can seat several people. If T1 is already occupied and another student tries to check in at T1, should the app (a) reject the check-in, (b) accept it and keep T1 occupied, or (c) track individual seats instead of whole tables? Not decided. Option (c) would change the M1 scope, which works at table level.

**Other open questions (not decided)**
- After how long is a check-in considered expired if the student never selects "I'm leaving"?
- How quickly must a status change appear for other users? No value has been agreed.

**One capability excluded from this slice, with a reason**
The "open to company" status and community status reporting are excluded from this slice. The slice is limited to two stories on one user task, and the seating map (S1, S2) must exist before the social status can be shown on it. Both features remain in the M1 vision.

---

## 5. Team review

- [ ] Both stories relate to the same stated user task and scenario.
- [ ] Each criterion has a result another person could inspect.
- [ ] Assumptions, agreed draft rules, and open questions are distinguishable.
- [ ] The document describes expected behavior without inventing test results.

**Reviewer; ambiguity found; change made (or reason no change was needed)**
Writer: Esteve BASCUNANA. Reviewer: Adam LARKEM, on the pull request for branch `docs/m2-requirements`.
Ambiguity found and change made: "S2's own behavior does not depend on S1" contradicted S2-AC1 and S2-AC2, which end on the S1 map. Reworded: S2 needs the S1 map screen, but its status logic does not depend on S1. Missing final newline also fixed.

**Saved file/location or commit link; person who reopened and checked it**
Saved in the team repository as `docs/M2_story_slice.md` (branch `docs/m2-requirements`, merged through a pull request). Reopened and checked by: Adam LARKEM, 2026-10-12.

**AI use**
Used. See AI_USAGE.md, entry 2 (2026-09-29): Claude drafted this document from our M1 worksheet and the Week 4 lab guide. The team's checks and changes are recorded there.

---

## 6. S3 — "Open to company" (added 2026-11-27, Week 13)

**Status:** acceptance criteria **proposed by Claude Code, to be agreed by the team**. Implemented so that it is ready for the final demo; whether it is shown at the demo still depends on P1 (midterm report section 7: "only if P1 supports it").

**As a** student eating alone, **I want** to show that I am open to company at my table, **so that** another student can join me without me approaching a stranger.

**S3-AC1**
Given the student is checked in at T1,
when the student turns on "Show that I'm open to company",
then T1 is displayed as "occupied, open to company" on the map, for other students within 10 s.

**S3-AC2**
Given T1 is shown as open to company,
when the student checks out or the check-in expires (R2),
then T1 is no longer shown as open to company, and the next check-in at T1 starts with it off.

**S3-AC3 (privacy, midterm report section 6)**
"Open to company" is off at each new check-in, only the student holding the check-in token can change it, and the map shows no name, photo or other personal data.

**Priority and dependency**
Priority 3. Depends on S1 (the map) and S2 (the check-in and its token). The privacy risk (a public map showing that someone eats alone at a given table) is limited by S3-AC3; it is reviewed in [Security_review.md](Security_review.md).


## 7. S4 — "I'm leaving soon" (added 2026-12-08, final version)

**Status:** agreed by the team for the final version (Week 15). It answers the case S1-AC2 leaves open: at the rush every table is taken, and the student with a tray only sees "No free table reported right now".

**As a** student arriving when every table is taken, **I want** to see which table will be free in a few minutes, **so that** I can wait next to it instead of walking around the room.

**S4-AC1**
Given the student is checked in at T3,
when the student ticks "I'm leaving in a few minutes",
then T3 is displayed as "occupied, leaving soon" on every map within 10 s, and when no table is free the message lists it ("Leaving soon: T3").

**S4-AC2 (rule R3)**
"Leaving soon" shows for at most 10 minutes; after that T3 stays occupied without it. It ends with the check-in (check-out or R2), and the next check-in at T3 starts without it.

**S4-AC3**
Only the student holding the check-in token can set or take back "leaving soon" (403 otherwise).

**Priority and dependency**
Priority 4. Depends on S2 (check-in and its token). Same privacy approach as S3: no name, only a flag on the table.

## 8. S5 — Staff view (added 2026-12-08, final version)

**Status:** agreed by the team for the final version (Week 15). It answers the main open risk of S2: a check-in whose token is lost (other phone, cleared browser) or a student who leaves without "I'm leaving" keeps a table occupied for up to 60 minutes.

**As a** cafeteria staff member, **I want** to see the whole room with check-in times and free a table that is empty but still shown occupied, **so that** the map stays true during the rush.

**S5-AC1**
Given a valid staff key,
when the staff member opens `/staff`,
then they see the number of free tables and seats, the tables leaving soon and open to company, and for each occupied table when the check-in started and when it ends; no token and no student data.

**S5-AC2**
Given T3 is shown occupied in the staff view,
when the staff member presses "Free table" then confirms,
then T3 is free on every student map within 10 s.

**S5-AC3**
Given another student checked in at T3 after the staff list was loaded,
when the staff member frees T3,
then the request is refused ("Someone else sat at this table…") and the new check-in stays.

**S5-AC4**
Without the right key the staff API answers 401 and changes nothing; if the operator did not set `STAFF_KEY`, the staff view is turned off (503).

**Priority and dependency**
Priority 5. Depends on S2. Threats reviewed in [Security_review.md](Security_review.md).

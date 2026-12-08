import { describe, expect, it } from "vitest";
import {
  CHECKIN_DURATION_MS,
  LEAVING_SOON_MS,
  checkIn,
  checkOut,
  getStaffView,
  getTableStatuses,
  setLeavingSoon,
  setOpenToCompany,
  staffRelease,
} from "./seatStatus";
import { createMemoryStore } from "./statusStore";
import { hashToken } from "./token";
import type { LayoutTable } from "./types";

const NOW = new Date("2026-10-20T12:15:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60 * 1000);

const layout: LayoutTable[] = [
  { id: "T1", row: 0, col: 0 },
  { id: "T2", row: 0, col: 1 },
];

describe("C2 getTableStatuses", () => {
  it("S1-AC1: T1 free and T2 occupied are returned with their status", async () => {
    const store = createMemoryStore();
    await store.set("T2", { token: "t2", checkedInAt: minutesAgo(5) });

    const result = await getTableStatuses(layout, store, NOW);

    expect(result.tables).toEqual([
      { id: "T1", row: 0, col: 0, status: "free" },
      { id: "T2", row: 0, col: 1, status: "occupied" },
    ]);
    expect(result.noFreeTable).toBe(false);
  });

  it("S1-AC2: every table occupied gives noFreeTable and still returns the tables", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "t1", checkedInAt: minutesAgo(10) });
    await store.set("T2", { token: "t2", checkedInAt: minutesAgo(20) });

    const result = await getTableStatuses(layout, store, NOW);

    expect(result.noFreeTable).toBe(true);
    expect(result.tables.map((t) => t.status)).toEqual(["occupied", "occupied"]);
  });

  it("R2: a check-in is occupied before 60 minutes and free from 60 minutes", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "t1", checkedInAt: new Date(NOW.getTime() - CHECKIN_DURATION_MS + 1) });
    await store.set("T2", { token: "t2", checkedInAt: new Date(NOW.getTime() - CHECKIN_DURATION_MS) });

    const result = await getTableStatuses(layout, store, NOW);

    expect(result.tables.map((t) => t.status)).toEqual(["occupied", "free"]);
  });

  it("sorts tables by ID in numeric order (T2 before T10)", async () => {
    const result = await getTableStatuses(
      [{ id: "T10", row: 1, col: 0 }, { id: "T2", row: 0, col: 0 }],
      createMemoryStore(),
      NOW,
    );
    expect(result.tables.map((t) => t.id)).toEqual(["T2", "T10"]);
  });
});

describe("C2 checkIn", () => {
  const token = () => "new-token";

  it("S2-AC1: checking in at a free table makes it occupied", async () => {
    const store = createMemoryStore();

    const result = await checkIn(layout, store, "T1", NOW, token);

    expect(result).toEqual({
      ok: true,
      table: { id: "T1", row: 0, col: 0, status: "occupied" },
      checkinToken: "new-token",
      expiresAt: new Date(NOW.getTime() + CHECKIN_DURATION_MS),
    });
    expect((await getTableStatuses(layout, store, NOW)).tables[0].status).toBe("occupied");
  });

  it("R1: checking in at an occupied table is rejected and keeps the first check-in", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "first", checkedInAt: minutesAgo(5) });

    const result = await checkIn(layout, store, "T1", NOW, token);

    expect(result).toEqual({ ok: false, code: "TABLE_OCCUPIED" });
    expect((await store.get("T1"))?.token).toBe("first");
  });

  it("R2: checking in at a table whose check-in expired is accepted", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "old", checkedInAt: minutesAgo(61) });

    const result = await checkIn(layout, store, "T1", NOW, token);

    expect(result.ok).toBe(true);
    expect((await store.get("T1"))?.token).toBe(hashToken("new-token"));
  });

  it("rejects an unknown table", async () => {
    expect(await checkIn(layout, createMemoryStore(), "T99", NOW, token)).toEqual({
      ok: false,
      code: "TABLE_NOT_FOUND",
    });
  });
});

describe("C2 checkOut", () => {
  it("S2-AC2: checking out with the check-in token makes the table free", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(5) });

    const result = await checkOut(layout, store, "T1", "mine", NOW);

    expect(result).toEqual({ ok: true, table: { id: "T1", row: 0, col: 0, status: "free" } });
    expect((await getTableStatuses(layout, store, NOW)).tables[0].status).toBe("free");
  });

  it("security: a wrong token cannot free someone else's table", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(5) });

    const result = await checkOut(layout, store, "T1", "not-mine", NOW);

    expect(result).toEqual({ ok: false, code: "INVALID_TOKEN" });
    expect((await getTableStatuses(layout, store, NOW)).tables[0].status).toBe("occupied");
  });

  it("rejects a check-out at a free table", async () => {
    expect(await checkOut(layout, createMemoryStore(), "T1", "any", NOW)).toEqual({
      ok: false,
      code: "TABLE_NOT_OCCUPIED",
    });
  });

  it("R2: rejects a check-out after the check-in expired, even with the right token", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(60) });

    expect(await checkOut(layout, store, "T1", "mine", NOW)).toEqual({
      ok: false,
      code: "TABLE_NOT_OCCUPIED",
    });
  });

  it("rejects an unknown table", async () => {
    expect(await checkOut(layout, createMemoryStore(), "T99", "any", NOW)).toEqual({
      ok: false,
      code: "TABLE_NOT_FOUND",
    });
  });
});

describe("C2 token storage (security review)", () => {
  it("stores only the hash of the check-in token", async () => {
    const store = createMemoryStore();

    const result = await checkIn(layout, store, "T1", NOW, () => "secret-token");

    expect(result.ok && result.checkinToken).toBe("secret-token");
    const stored = (await store.get("T1"))?.token;
    expect(stored).not.toBe("secret-token");
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
  });

  it("the stored hash itself cannot free the table", async () => {
    const store = createMemoryStore();
    await checkIn(layout, store, "T1", NOW, () => "secret-token");
    const stored = (await store.get("T1"))!.token;

    expect(await checkOut(layout, store, "T1", stored, NOW)).toEqual({ ok: false, code: "INVALID_TOKEN" });
  });
});

describe("C2 setLeavingSoon (S4, rule R3)", () => {
  it("S4-AC1: the student at the table announces it, and the map shows it", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(30) });

    const result = await setLeavingSoon(layout, store, "T1", "mine", true, NOW);

    expect(result).toEqual({ ok: true, table: { id: "T1", row: 0, col: 0, status: "occupied", leavingSoon: true } });
    expect((await getTableStatuses(layout, store, NOW)).tables[0].leavingSoon).toBe(true);
  });

  it("S4-AC1: the student can take it back", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(30), leavingAt: minutesAgo(1) });

    await setLeavingSoon(layout, store, "T1", "mine", false, NOW);

    expect((await getTableStatuses(layout, store, NOW)).tables[0]).toEqual({ id: "T1", row: 0, col: 0, status: "occupied" });
  });

  it("R3: shown before 10 minutes, not from 10 minutes, and the table stays occupied", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "a", checkedInAt: minutesAgo(30), leavingAt: new Date(NOW.getTime() - LEAVING_SOON_MS + 1) });
    await store.set("T2", { token: "b", checkedInAt: minutesAgo(30), leavingAt: new Date(NOW.getTime() - LEAVING_SOON_MS) });

    const { tables } = await getTableStatuses(layout, store, NOW);

    expect(tables.map((t) => [t.status, t.leavingSoon])).toEqual([
      ["occupied", true],
      ["occupied", undefined],
    ]);
  });

  it("S4-AC2: an expired check-in (R2) is free, without leaving soon", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "a", checkedInAt: minutesAgo(60), leavingAt: minutesAgo(1) });

    expect((await getTableStatuses(layout, store, NOW)).tables[0]).toEqual({ id: "T1", row: 0, col: 0, status: "free" });
  });

  it("S4-AC3: another token cannot set it", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(5) });

    expect(await setLeavingSoon(layout, store, "T1", "not-mine", true, NOW)).toEqual({ ok: false, code: "INVALID_TOKEN" });
    expect((await store.get("T1"))?.leavingAt).toBeUndefined();
  });

  it("S4-AC2: a new check-in after an expired one starts without leaving soon", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "old", checkedInAt: minutesAgo(61), leavingAt: minutesAgo(1) });

    await checkIn(layout, store, "T1", NOW, () => "new");

    expect((await getTableStatuses(layout, store, NOW)).tables[0].leavingSoon).toBeUndefined();
  });

  it("keeps open to company when leaving soon is set, and the other way round", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: hashToken("mine"), checkedInAt: minutesAgo(5) });

    await setOpenToCompany(layout, store, "T1", "mine", true, NOW);
    const result = await setLeavingSoon(layout, store, "T1", "mine", true, NOW);

    expect(result.ok && result.table).toMatchObject({ openToCompany: true, leavingSoon: true });
    const again = await setOpenToCompany(layout, store, "T1", "mine", false, NOW);
    expect(again.ok && again.table).toEqual({ id: "T1", row: 0, col: 0, status: "occupied", leavingSoon: true });
  });

  it("rejects a free table and an unknown table", async () => {
    expect(await setLeavingSoon(layout, createMemoryStore(), "T1", "x", true, NOW)).toEqual({ ok: false, code: "TABLE_NOT_OCCUPIED" });
    expect(await setLeavingSoon(layout, createMemoryStore(), "T99", "x", true, NOW)).toEqual({ ok: false, code: "TABLE_NOT_FOUND" });
  });
});

describe("C2 staff view (S5)", () => {
  const seated: LayoutTable[] = [
    { id: "T1", row: 0, col: 0, seats: 4 },
    { id: "T2", row: 0, col: 1, seats: 2 },
    { id: "T3", row: 0, col: 2, seats: 2 },
  ];

  it("S5-AC1: counts, and check-in times only on occupied tables", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "a", checkedInAt: minutesAgo(20), openToCompany: true });
    await store.set("T2", { token: "b", checkedInAt: minutesAgo(50), leavingAt: minutesAgo(2) });
    await store.set("T3", { token: "c", checkedInAt: minutesAgo(70) }); // expired (R2)

    const view = await getStaffView(seated, store, NOW);

    expect(view.summary).toEqual({ tables: 3, free: 1, occupied: 2, leavingSoon: 1, openToCompany: 1, seats: 8, freeSeats: 2 });
    expect(view.tables[0]).toMatchObject({
      id: "T1",
      status: "occupied",
      checkedInAt: minutesAgo(20).toISOString(),
      expiresAt: new Date(minutesAgo(20).getTime() + CHECKIN_DURATION_MS).toISOString(),
    });
    expect(view.tables[2]).toEqual({ id: "T3", row: 0, col: 2, seats: 2, status: "free" });
  });

  it("never returns a token", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "secret-hash", checkedInAt: minutesAgo(5) });

    expect(JSON.stringify(await getStaffView(seated, store, NOW))).not.toContain("secret-hash");
  });

  it("S5-AC2: staff free a forgotten table without its token", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "lost", checkedInAt: minutesAgo(40) });

    const result = await staffRelease(seated, store, "T1", minutesAgo(40), NOW);

    expect(result).toEqual({ ok: true, table: { id: "T1", row: 0, col: 0, seats: 4, status: "free" } });
    expect(await store.get("T1")).toBeUndefined();
  });

  it("S5-AC3: refused if another student sat down since the staff list was loaded", async () => {
    const store = createMemoryStore();
    await store.set("T1", { token: "new-student", checkedInAt: minutesAgo(1) });

    expect(await staffRelease(seated, store, "T1", minutesAgo(40), NOW)).toEqual({ ok: false, code: "CHECKIN_CHANGED" });
    expect((await store.get("T1"))?.token).toBe("new-student");
  });

  it("refuses a free table and an unknown table", async () => {
    expect(await staffRelease(seated, createMemoryStore(), "T1", minutesAgo(5), NOW)).toEqual({ ok: false, code: "TABLE_NOT_OCCUPIED" });
    expect(await staffRelease(seated, createMemoryStore(), "T99", minutesAgo(5), NOW)).toEqual({ ok: false, code: "TABLE_NOT_FOUND" });
  });
});

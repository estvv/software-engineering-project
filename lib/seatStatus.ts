// C2 Seat Status Service: decides each table's status (decision D1).
// C1 never applies these rules itself; it only displays the result.

import type { CheckIn, StatusStore } from "./statusStore";
import { hashToken } from "./token";
import type {
  LayoutTable,
  StaffSummary,
  StaffTable,
  StaffTablesResponse,
  Table,
  TableStatus,
  TablesResponse,
} from "./types";

/** Rule R2: a check-in is valid for 60 minutes. */
export const CHECKIN_DURATION_MS = 60 * 60 * 1000;

/**
 * Rule R3 (S4): "leaving soon" shows for 10 minutes. After that the table is
 * still occupied (the student may still be there) but no longer announced as
 * about to be free, so the map does not keep a promise nobody keeps.
 */
export const LEAVING_SOON_MS = 10 * 60 * 1000;

/** Check-ins made strictly after this moment are still active (rule R2). */
function activeSince(now: Date): Date {
  return new Date(now.getTime() - CHECKIN_DURATION_MS);
}

function statusOf(checkIn: CheckIn | undefined, now: Date): TableStatus {
  return checkIn && checkIn.checkedInAt.getTime() > activeSince(now).getTime() ? "occupied" : "free";
}

/** R3: true while the student's "leaving soon" is less than 10 minutes old. */
function isLeavingSoon(checkIn: CheckIn, now: Date): boolean {
  return checkIn.leavingAt !== undefined && now.getTime() - checkIn.leavingAt.getTime() < LEAVING_SOON_MS;
}

/**
 * API view of one table. "Open to company" (S3) and "leaving soon" (S4) only
 * show on an occupied table.
 */
function toTable(table: LayoutTable, checkIn: CheckIn | undefined, now: Date): Table {
  const status = statusOf(checkIn, now);
  if (status !== "occupied" || !checkIn) return { ...table, status };
  return {
    ...table,
    status,
    ...(checkIn.openToCompany ? { openToCompany: true as const } : {}),
    ...(isLeavingSoon(checkIn, now) ? { leavingSoon: true as const } : {}),
  };
}

/** Statuses of every table, plus the "no free table" indication (S1-AC1, S1-AC2). */
export async function getTableStatuses(
  layout: LayoutTable[],
  store: StatusStore,
  now: Date,
): Promise<TablesResponse> {
  const checkIns = await store.getAll();
  const tables: Table[] = layout
    .map((t) => toTable(t, checkIns.get(t.id), now))
    .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return {
    tables,
    noFreeTable: !tables.some((t) => t.status === "free"),
  };
}

function findTable(layout: LayoutTable[], tableId: string): LayoutTable | undefined {
  return layout.find((t) => t.id === tableId);
}

/** True if the table ID exists in the layout. */
export function tableExists(layout: LayoutTable[], tableId: string): boolean {
  return findTable(layout, tableId) !== undefined;
}

export type CheckInResult =
  | { ok: true; table: Table; checkinToken: string; expiresAt: Date }
  | { ok: false; code: "TABLE_NOT_FOUND" | "TABLE_OCCUPIED" };

/** "I'm sitting here" (S2-AC1). Rejects a table that is already occupied (rule R1). */
export async function checkIn(
  layout: LayoutTable[],
  store: StatusStore,
  tableId: string,
  now: Date,
  newToken: () => string,
): Promise<CheckInResult> {
  const table = findTable(layout, tableId);
  if (!table) return { ok: false, code: "TABLE_NOT_FOUND" };

  // The store replaces an expired check-in (R2) and refuses an active one (R1),
  // in one atomic step. Only the hash of the token is stored.
  const checkinToken = newToken();
  const claimed = await store.claim(
    tableId,
    { token: hashToken(checkinToken), checkedInAt: now },
    activeSince(now),
  );
  if (!claimed) return { ok: false, code: "TABLE_OCCUPIED" };
  return {
    ok: true,
    table: { ...table, status: "occupied" },
    checkinToken,
    expiresAt: new Date(now.getTime() + CHECKIN_DURATION_MS),
  };
}

export type CheckOutResult =
  | { ok: true; table: Table }
  | { ok: false; code: "TABLE_NOT_FOUND" | "TABLE_NOT_OCCUPIED" | "INVALID_TOKEN" };

/**
 * "I'm leaving" (S2-AC2). Only the token returned by the check-in can free the
 * table, so one student cannot free another student's table.
 */
export async function checkOut(
  layout: LayoutTable[],
  store: StatusStore,
  tableId: string,
  token: string,
  now: Date,
): Promise<CheckOutResult> {
  const table = findTable(layout, tableId);
  if (!table) return { ok: false, code: "TABLE_NOT_FOUND" };
  if (await store.release(tableId, hashToken(token), activeSince(now))) {
    return { ok: true, table: { ...table, status: "free" } };
  }

  return { ok: false, code: await whyRefused(store, tableId, now) };
}

/** After a refused token action: the error of the contract (403 or 409). */
async function whyRefused(
  store: StatusStore,
  tableId: string,
  now: Date,
): Promise<"TABLE_NOT_OCCUPIED" | "INVALID_TOKEN"> {
  const current = await store.get(tableId);
  if (statusOf(current, now) === "occupied") return "INVALID_TOKEN";
  if (current) await store.delete(tableId); // drop an expired check-in
  return "TABLE_NOT_OCCUPIED";
}

export type CompanyResult = CheckOutResult;

/**
 * S3 "open to company": the student at the table shows, or stops showing, that
 * they are open to company. Same token check as check-out. Privacy (midterm
 * report section 6): opt-in, off at each new check-in, no name, ends with the check-in.
 */
export async function setOpenToCompany(
  layout: LayoutTable[],
  store: StatusStore,
  tableId: string,
  token: string,
  open: boolean,
  now: Date,
): Promise<CompanyResult> {
  const table = findTable(layout, tableId);
  if (!table) return { ok: false, code: "TABLE_NOT_FOUND" };
  if (await store.setOpen(tableId, hashToken(token), open, activeSince(now))) {
    return { ok: true, table: toTable(table, await store.get(tableId), now) };
  }
  return { ok: false, code: await whyRefused(store, tableId, now) };
}

export type LeavingResult = CheckOutResult;

/**
 * S4 "I'm leaving soon": the student at the table announces that it will be
 * free in a few minutes, or takes it back. Same token check as check-out.
 * Shown on the map for 10 minutes at most (rule R3).
 */
export async function setLeavingSoon(
  layout: LayoutTable[],
  store: StatusStore,
  tableId: string,
  token: string,
  leaving: boolean,
  now: Date,
): Promise<LeavingResult> {
  const table = findTable(layout, tableId);
  if (!table) return { ok: false, code: "TABLE_NOT_FOUND" };
  if (await store.setLeaving(tableId, hashToken(token), leaving ? now : null, activeSince(now))) {
    return { ok: true, table: toTable(table, await store.get(tableId), now) };
  }
  return { ok: false, code: await whyRefused(store, tableId, now) };
}

/** S5: counts for the staff view. Seats count only tables that give a number. */
function summarize(layout: LayoutTable[], tables: Table[]): StaffSummary {
  const seatsOf = (t: LayoutTable) => t.seats ?? 0;
  const free = tables.filter((t) => t.status === "free");
  return {
    tables: tables.length,
    free: free.length,
    occupied: tables.length - free.length,
    leavingSoon: tables.filter((t) => t.leavingSoon).length,
    openToCompany: tables.filter((t) => t.openToCompany).length,
    seats: layout.reduce((n, t) => n + seatsOf(t), 0),
    freeSeats: free.reduce((n, t) => n + seatsOf(t), 0),
  };
}

/**
 * S5 staff view: every table with the start and end of its check-in, and the
 * counts. No token and no student data: staff see the same as the map, plus times.
 */
export async function getStaffView(
  layout: LayoutTable[],
  store: StatusStore,
  now: Date,
): Promise<StaffTablesResponse> {
  const checkIns = await store.getAll();
  const tables: StaffTable[] = layout
    .map((t) => {
      const checkIn = checkIns.get(t.id);
      const table = toTable(t, checkIn, now);
      if (table.status !== "occupied" || !checkIn) return table;
      return {
        ...table,
        checkedInAt: checkIn.checkedInAt.toISOString(),
        expiresAt: new Date(checkIn.checkedInAt.getTime() + CHECKIN_DURATION_MS).toISOString(),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return { tables, summary: summarize(layout, tables) };
}

export type StaffReleaseResult =
  | { ok: true; table: Table }
  | { ok: false; code: "TABLE_NOT_FOUND" | "TABLE_NOT_OCCUPIED" | "CHECKIN_CHANGED" };

/**
 * S5: cafeteria staff free a table whose student left without "I'm leaving"
 * or lost their token. Only the check-in the staff saw (`checkedInAt`) is
 * removed: if another student sat down since, the request is refused.
 */
export async function staffRelease(
  layout: LayoutTable[],
  store: StatusStore,
  tableId: string,
  checkedInAt: Date,
  now: Date,
): Promise<StaffReleaseResult> {
  const table = findTable(layout, tableId);
  if (!table) return { ok: false, code: "TABLE_NOT_FOUND" };
  if (await store.releaseIfSame(tableId, checkedInAt, activeSince(now))) {
    return { ok: true, table: { ...table, status: "free" } };
  }
  const current = await store.get(tableId);
  if (statusOf(current, now) === "occupied") return { ok: false, code: "CHECKIN_CHANGED" };
  return { ok: false, code: "TABLE_NOT_OCCUPIED" };
}

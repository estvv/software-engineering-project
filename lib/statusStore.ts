// C4 Status Store: the current check-in of each table.
// With DATABASE_URL set, check-ins are kept in PostgreSQL and survive a restart
// (issue #35). Without it, they are kept in memory (tests, quick local runs).

import { Pool } from "pg";
import { logEvent } from "./log";

export interface CheckIn {
  /** SHA-256 of the check-in token: C2 hashes it before calling the store. */
  token: string;
  checkedInAt: Date;
  /** S3: the student shows that they are open to company. Off by default. */
  openToCompany?: boolean;
  /** S4: when the student said "I'm leaving soon". C2 decides how long it shows (rule R3). */
  leavingAt?: Date;
}

/**
 * The store keeps no rules of its own: C2 passes `activeSince` (now minus the
 * R2 duration). A check-in is active when it was made strictly after it.
 * `claim` and `release` are atomic, so two students clicking at the same time
 * cannot both get the same table (rule R1).
 */
export interface StatusStore {
  readonly kind: "memory" | "postgres";
  /** Throws if the store cannot be reached (used by /api/health). */
  ping(): Promise<void>;
  get(tableId: string): Promise<CheckIn | undefined>;
  getAll(): Promise<Map<string, CheckIn>>;
  /** Saves the check-in unless the table has an active one. True if saved. */
  claim(tableId: string, checkIn: CheckIn, activeSince: Date): Promise<boolean>;
  /** Deletes the table's active check-in if the token matches. True if deleted. */
  release(tableId: string, token: string, activeSince: Date): Promise<boolean>;
  /**
   * S3: sets "open to company" on the table's active check-in if the token
   * matches. True if changed. A new check-in always starts with it off.
   */
  setOpen(tableId: string, token: string, open: boolean, activeSince: Date): Promise<boolean>;
  /**
   * S4: sets (a date) or clears (null) "leaving soon" on the table's active
   * check-in if the token matches. True if changed. A new check-in starts without it.
   */
  setLeaving(tableId: string, token: string, leavingAt: Date | null, activeSince: Date): Promise<boolean>;
  /**
   * S5 (staff): deletes the table's active check-in, without a token, but only
   * if it is still the one that started at `checkedInAt`, so staff never free
   * a student who sat down after the staff list was loaded. True if deleted.
   */
  releaseIfSame(tableId: string, checkedInAt: Date, activeSince: Date): Promise<boolean>;
  /** Overwrites the check-in, without any rule. Used to prepare tests. */
  set(tableId: string, checkIn: CheckIn): Promise<void>;
  delete(tableId: string): Promise<void>;
}

const isActive = (c: CheckIn | undefined, activeSince: Date): c is CheckIn =>
  c !== undefined && c.checkedInAt.getTime() > activeSince.getTime();

export function createMemoryStore(): StatusStore {
  const checkIns = new Map<string, CheckIn>();
  return {
    kind: "memory",
    ping: async () => {},
    get: async (tableId) => checkIns.get(tableId),
    getAll: async () => new Map(checkIns),
    claim: async (tableId, checkIn, activeSince) => {
      if (isActive(checkIns.get(tableId), activeSince)) return false;
      checkIns.set(tableId, { token: checkIn.token, checkedInAt: checkIn.checkedInAt });
      return true;
    },
    setLeaving: async (tableId, token, leavingAt, activeSince) => {
      const current = checkIns.get(tableId);
      if (!isActive(current, activeSince) || current.token !== token) return false;
      const next: CheckIn = { ...current };
      if (leavingAt) next.leavingAt = leavingAt;
      else delete next.leavingAt;
      checkIns.set(tableId, next);
      return true;
    },
    releaseIfSame: async (tableId, checkedInAt, activeSince) => {
      const current = checkIns.get(tableId);
      if (!isActive(current, activeSince) || current.checkedInAt.getTime() !== checkedInAt.getTime()) return false;
      checkIns.delete(tableId);
      return true;
    },
    release: async (tableId, token, activeSince) => {
      const current = checkIns.get(tableId);
      if (!isActive(current, activeSince) || current.token !== token) return false;
      checkIns.delete(tableId);
      return true;
    },
    setOpen: async (tableId, token, open, activeSince) => {
      const current = checkIns.get(tableId);
      if (!isActive(current, activeSince) || current.token !== token) return false;
      const next: CheckIn = { ...current };
      if (open) next.openToCompany = true;
      else delete next.openToCompany;
      checkIns.set(tableId, next);
      return true;
    },
    set: async (tableId, checkIn) => {
      checkIns.set(tableId, checkIn);
    },
    delete: async (tableId) => {
      checkIns.delete(tableId);
    },
  };
}

// Table names are fixed here, never built from user input.
const SCHEMA_LOCK_ID = 4133;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS checkins (
    table_id      text        PRIMARY KEY,
    token         text        NOT NULL,
    checked_in_at timestamptz NOT NULL
  );
  ALTER TABLE checkins ADD COLUMN IF NOT EXISTS open_to_company boolean NOT NULL DEFAULT false;
  ALTER TABLE checkins ADD COLUMN IF NOT EXISTS leaving_at timestamptz`;

interface CheckInRow {
  table_id: string;
  token: string;
  checked_in_at: Date;
  open_to_company: boolean;
  leaving_at: Date | null;
}

const COLUMNS = "table_id, token, checked_in_at, open_to_company, leaving_at";

const toCheckIn = (row: CheckInRow): CheckIn => ({
  token: row.token,
  checkedInAt: row.checked_in_at,
  ...(row.open_to_company ? { openToCompany: true } : {}),
  ...(row.leaving_at ? { leavingAt: row.leaving_at } : {}),
});

export function createPostgresStore(pool: Pool): StatusStore {
  let schemaReady: Promise<void> | undefined;

  // Creates the table on first use. The advisory lock stops two server
  // processes from running CREATE TABLE at the same moment.
  function ready(): Promise<void> {
    schemaReady ??= (async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock($1)", [SCHEMA_LOCK_ID]);
        await client.query(SCHEMA);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        schemaReady = undefined; // retry on the next request
        throw error;
      } finally {
        client.release();
      }
    })();
    return schemaReady;
  }

  async function query<R extends object>(text: string, values: unknown[] = []) {
    await ready();
    return pool.query<R>(text, values);
  }

  return {
    kind: "postgres",
    ping: async () => {
      await query("SELECT 1");
    },
    get: async (tableId) => {
      const { rows } = await query<CheckInRow>(
        `SELECT ${COLUMNS} FROM checkins WHERE table_id = $1`,
        [tableId],
      );
      return rows[0] ? toCheckIn(rows[0]) : undefined;
    },
    getAll: async () => {
      const { rows } = await query<CheckInRow>(`SELECT ${COLUMNS} FROM checkins`);
      return new Map(rows.map((r) => [r.table_id, toCheckIn(r)]));
    },
    claim: async (tableId, checkIn, activeSince) => {
      // One statement: PostgreSQL locks the row, so a concurrent claim waits,
      // then sees the new check-in as active and does nothing.
      const { rowCount } = await query(
        `INSERT INTO checkins (table_id, token, checked_in_at, open_to_company, leaving_at)
         VALUES ($1, $2, $3, false, NULL)
         ON CONFLICT (table_id) DO UPDATE
           SET token = EXCLUDED.token, checked_in_at = EXCLUDED.checked_in_at,
               open_to_company = false, leaving_at = NULL
           WHERE checkins.checked_in_at <= $4`,
        [tableId, checkIn.token, checkIn.checkedInAt, activeSince],
      );
      return rowCount === 1;
    },
    release: async (tableId, token, activeSince) => {
      const { rowCount } = await query(
        "DELETE FROM checkins WHERE table_id = $1 AND token = $2 AND checked_in_at > $3",
        [tableId, token, activeSince],
      );
      return rowCount === 1;
    },
    setOpen: async (tableId, token, open, activeSince) => {
      const { rowCount } = await query(
        "UPDATE checkins SET open_to_company = $4 WHERE table_id = $1 AND token = $2 AND checked_in_at > $3",
        [tableId, token, activeSince, open],
      );
      return rowCount === 1;
    },
    setLeaving: async (tableId, token, leavingAt, activeSince) => {
      const { rowCount } = await query(
        "UPDATE checkins SET leaving_at = $4 WHERE table_id = $1 AND token = $2 AND checked_in_at > $3",
        [tableId, token, activeSince, leavingAt],
      );
      return rowCount === 1;
    },
    releaseIfSame: async (tableId, checkedInAt, activeSince) => {
      const { rowCount } = await query(
        // The API sends times in milliseconds; PostgreSQL keeps microseconds.
        "DELETE FROM checkins WHERE table_id = $1 AND date_trunc('milliseconds', checked_in_at) = $2 AND checked_in_at > $3",
        [tableId, checkedInAt, activeSince],
      );
      return rowCount === 1;
    },
    set: async (tableId, checkIn) => {
      await query(
        `INSERT INTO checkins (table_id, token, checked_in_at, open_to_company, leaving_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (table_id) DO UPDATE
           SET token = EXCLUDED.token, checked_in_at = EXCLUDED.checked_in_at,
               open_to_company = EXCLUDED.open_to_company, leaving_at = EXCLUDED.leaving_at`,
        [tableId, checkIn.token, checkIn.checkedInAt, checkIn.openToCompany ?? false, checkIn.leavingAt ?? null],
      );
    },
    delete: async (tableId) => {
      await query("DELETE FROM checkins WHERE table_id = $1", [tableId]);
    },
  };
}

// One store for the whole server, created on first use (not at import, so
// `next build` needs no database). Kept on globalThis so that hot reload in
// `next dev` does not open a new pool or empty the memory store.
const globalForStore = globalThis as unknown as { statusStore?: StatusStore };

export function getStatusStore(): StatusStore {
  if (globalForStore.statusStore) return globalForStore.statusStore;
  const url = process.env.DATABASE_URL;
  if (url) {
    globalForStore.statusStore = createPostgresStore(new Pool({ connectionString: url, max: 10 }));
  } else {
    logEvent("store.memory_fallback", {
      warning: "DATABASE_URL is not set: check-ins are kept in memory and lost on restart.",
    });
    globalForStore.statusStore = createMemoryStore();
  }
  return globalForStore.statusStore;
}

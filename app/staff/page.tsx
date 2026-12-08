"use client";

// S5 staff view (C1). Cafeteria staff see the room at a glance and free a
// table whose student left without "I'm leaving" (forgotten check-out, lost
// phone or token). Like the student map, it applies no rule: C2 decides.

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { ErrorBody, StaffTable, StaffTablesResponse } from "@/lib/types";
import styles from "./staff.module.css";

const KEY_STORAGE = "seattogether.staffKey";
const GENERIC_ERROR = "Something went wrong, please retry.";
const REFRESH_MS = 5000;

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(url: string, key: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: { ...init?.headers, Authorization: `Bearer ${key}` },
    });
  } catch {
    throw new ApiError(GENERIC_ERROR, 0);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((body as ErrorBody | null)?.error?.message ?? GENERIC_ERROR, res.status);
  return body as T;
}

// The key is kept for this tab only (sessionStorage): closing the tab locks the view.
const keyListeners = new Set<() => void>();
const subscribeKey = (onChange: () => void) => {
  keyListeners.add(onChange);
  return () => keyListeners.delete(onChange);
};
const keySnapshot = () => {
  try {
    return sessionStorage.getItem(KEY_STORAGE);
  } catch {
    return null;
  }
};
function saveKey(key: string | null) {
  try {
    if (key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Storage blocked: the key is asked again after a reload.
  }
  keyListeners.forEach((notify) => notify());
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));

function statusText(t: StaffTable): string {
  return [t.status, t.leavingSoon && "leaving soon", t.openToCompany && "open to company"].filter(Boolean).join(", ");
}

export default function StaffPage() {
  const key = useSyncExternalStore(subscribeKey, keySnapshot, () => null);
  const [data, setData] = useState<StaffTablesResponse | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [draftKey, setDraftKey] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // State is only set in promise callbacks, after the answer arrives.
  const onLoadError = useCallback((e: unknown) => {
    const error = e as ApiError;
    if (error.status === 401 || error.status === 503) {
      saveKey(null);
      setData(null);
    }
    setNotice({ kind: "error", text: error.message });
  }, []);

  const load = useCallback(
    (withKey: string) => request<StaffTablesResponse>("/api/staff/tables", withKey).then(setData, onLoadError),
    [onLoadError],
  );

  useEffect(() => {
    if (!key) return;
    void load(key);
    const timer = setInterval(() => {
      if (!document.hidden) void load(key);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [key, load]);

  function unlock(e: FormEvent) {
    e.preventDefault();
    const typed = draftKey.trim();
    if (!typed) return;
    setNotice(null);
    setDraftKey("");
    saveKey(typed);
  }

  async function release(t: StaffTable) {
    if (!key || !t.checkedInAt) return;
    setBusy(true);
    setNotice(null);
    try {
      await request(`/api/staff/tables/${t.id}/release`, key, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkedInAt: t.checkedInAt }),
      });
      setNotice({ kind: "ok", text: `${t.id} is free again on every student's map.` });
    } catch (e) {
      setNotice({ kind: "error", text: (e as Error).message });
    }
    setConfirmId(null);
    await load(key);
    setBusy(false);
  }

  const s = data?.summary;

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <div>
          <h1>SeatTogether · Staff</h1>
          <p className={styles.subtitle}>Inha student cafeteria, live</p>
        </div>
        <nav className={styles.nav}>
          <Link href="/">Student map</Link>
          {key && (
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                saveKey(null);
                setData(null);
                setNotice(null);
              }}
            >
              Lock
            </button>
          )}
        </nav>
      </header>

      {!key ? (
        <form className={styles.login} onSubmit={unlock}>
          <label htmlFor="staff-key">Staff key</label>
          <input
            id="staff-key"
            type="password"
            autoComplete="current-password"
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
          />
          <button type="submit" className={styles.primary}>
            Open the staff view
          </button>
          <p className={styles.hint}>The key is set by the operator (STAFF_KEY). It is kept in this tab only.</p>
        </form>
      ) : data === null ? (
        <p>Loading tables…</p>
      ) : (
        <>
          {s && (
            <section className={styles.tiles} aria-label="Summary">
              <div className={styles.tile}>
                <span className={styles.value}>
                  {s.free} / {s.tables}
                </span>
                <span>tables free</span>
              </div>
              <div className={styles.tile}>
                <span className={styles.value}>
                  {s.freeSeats} / {s.seats}
                </span>
                <span>seats free</span>
              </div>
              <div className={styles.tile}>
                <span className={styles.value}>{s.leavingSoon}</span>
                <span>leaving soon</span>
              </div>
              <div className={styles.tile}>
                <span className={styles.value}>{s.openToCompany}</span>
                <span>open to company</span>
              </div>
            </section>
          )}

          <table className={styles.list}>
            <thead>
              <tr>
                <th scope="col">Table</th>
                <th scope="col">Seats</th>
                <th scope="col">Status</th>
                <th scope="col">Checked in</th>
                <th scope="col">Ends (60 min)</th>
                <th scope="col">
                  <span className={styles.visuallyHidden}>Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.tables.map((t) => (
                <tr key={t.id} className={styles[t.leavingSoon ? "leaving" : t.status]}>
                  <th scope="row">{t.id}</th>
                  <td>{t.seats ?? "–"}</td>
                  <td>{statusText(t)}</td>
                  <td>{t.checkedInAt ? `${timeOf(t.checkedInAt)} (${minutesSince(t.checkedInAt)} min)` : "–"}</td>
                  <td>{t.expiresAt ? timeOf(t.expiresAt) : "–"}</td>
                  <td className={styles.action}>
                    {t.status === "occupied" &&
                      (confirmId === t.id ? (
                        <>
                          <button type="button" className={styles.danger} disabled={busy} onClick={() => release(t)}>
                            Confirm: free {t.id}
                          </button>
                          <button type="button" className={styles.link} disabled={busy} onClick={() => setConfirmId(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button type="button" disabled={busy} onClick={() => setConfirmId(t.id)}>
                          Free table
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.hint}>
            Use &quot;Free table&quot; only for a table that is empty but still shown as occupied (forgotten check-out).
            Refreshed every 5 s.
          </p>
        </>
      )}

      {notice && (
        <p className={notice.kind === "error" ? styles.error : styles.ok} role="alert">
          {notice.text}
        </p>
      )}
    </main>
  );
}

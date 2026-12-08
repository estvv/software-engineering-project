// @vitest-environment jsdom
// S5 staff view (C1). The API is replaced by a fake `fetch`; the rules are
// tested in lib/seatStatus.test.ts and app/api/staff/staff.test.ts.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffTablesResponse } from "@/lib/types";
import StaffPage from "./page";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<typeof fetch>();
const KEY_STORAGE = "seattogether.staffKey";
const checkedInAt = new Date(Date.now() - 42 * 60_000).toISOString();

const view: StaffTablesResponse = {
  tables: [
    { id: "T1", row: 1, col: 0, seats: 4, status: "free" },
    {
      id: "T2",
      row: 0,
      col: 1,
      seats: 2,
      status: "occupied",
      leavingSoon: true,
      checkedInAt,
      expiresAt: new Date(Date.now() + 18 * 60_000).toISOString(),
    },
  ],
  summary: { tables: 2, free: 1, occupied: 1, leavingSoon: 1, openToCompany: 0, seats: 6, freeSeats: 4 },
};

describe("C1 staff view (S5)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("asks for the staff key, then sends it as a Bearer token and shows the counts", async () => {
    fetchMock.mockImplementation(async () => json(view));
    render(<StaffPage />);

    fireEvent.change(screen.getByLabelText("Staff key"), { target: { value: "k-4133" } });
    fireEvent.click(screen.getByRole("button", { name: "Open the staff view" }));

    expect((await screen.findByText("tables free")).previousSibling?.textContent).toBe("1 / 2");
    expect(screen.getByText("seats free").previousSibling?.textContent).toBe("4 / 6");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/staff/tables");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer k-4133");
    expect(screen.getByRole("row", { name: /^T2/ }).textContent).toContain("occupied, leaving soon");
    expect(screen.getByRole("row", { name: /^T2/ }).textContent).toContain("(42 min)");
  });

  it("S5-AC4: a wrong key shows the error and asks again", async () => {
    sessionStorage.setItem(KEY_STORAGE, "wrong");
    fetchMock.mockImplementation(async () => json({ error: { code: "UNAUTHORIZED", message: "Wrong staff key." } }, 401));
    render(<StaffPage />);

    expect((await screen.findByRole("alert")).textContent).toBe("Wrong staff key.");
    expect(screen.getByLabelText("Staff key")).toBeTruthy();
    expect(sessionStorage.getItem(KEY_STORAGE)).toBeNull();
  });

  it("S5-AC2: freeing a table asks for a confirmation and sends the check-in time seen", async () => {
    sessionStorage.setItem(KEY_STORAGE, "k-4133");
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ table: { id: "T2", row: 0, col: 1, status: "free" } }) : json(view),
    );
    render(<StaffPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Free table" }));
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm: free T2" }));

    expect((await screen.findByRole("alert")).textContent).toBe("T2 is free again on every student's map.");
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(url).toBe("/api/staff/tables/T2/release");
    expect(JSON.parse(init!.body as string)).toEqual({ checkedInAt });
  });

  it("only occupied tables have a free button", async () => {
    sessionStorage.setItem(KEY_STORAGE, "k-4133");
    fetchMock.mockImplementation(async () => json(view));
    render(<StaffPage />);

    await screen.findByRole("row", { name: /^T1/ });
    expect(screen.getAllByRole("button", { name: "Free table" })).toHaveLength(1);
  });
});

// @vitest-environment jsdom
// C1 tests: the map follows the API without a reload. The API is replaced by a
// fake `fetch`, so these tests say nothing about C2 (see the route tests).

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TableStatus, TablesResponse } from "@/lib/types";
import Home from "./page";

function tables(t1: TableStatus): TablesResponse {
  return {
    tables: [
      { id: "T1", row: 0, col: 0, status: t1 },
      { id: "T2", row: 0, col: 1, status: "free" },
    ],
    noFreeTable: false,
  };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();

/** Lets pending promises settle, then advances the fake clock. */
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const t1Label = () => screen.getByRole("button", { name: /^T1/ }).textContent;

describe("C1 automatic map refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("shows another student's check-in within 10 s, without a reload", async () => {
    fetchMock.mockImplementationOnce(async () => json(tables("free")));
    fetchMock.mockImplementation(async () => json(tables("occupied")));
    render(<Home />);
    await advance(0);
    expect(t1Label()).toContain("free");

    await advance(10_000);
    expect(t1Label()).toContain("occupied");
  });

  it("does not poll while the tab is hidden", async () => {
    fetchMock.mockImplementation(async () => json(tables("free")));
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    render(<Home />);
    await advance(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops polling when the page is left", async () => {
    fetchMock.mockImplementation(async () => json(tables("free")));
    const { unmount } = render(<Home />);
    await advance(0);
    unmount();
    await advance(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the last map and warns when a poll fails, then recovers", async () => {
    fetchMock.mockImplementationOnce(async () => json(tables("free")));
    fetchMock.mockRejectedValueOnce(new TypeError("network down"));
    fetchMock.mockImplementation(async () => json(tables("free")));
    render(<Home />);
    await advance(5_000);
    expect(t1Label()).toContain("free");
    expect(screen.getByText(/map may be out of date/)).toBeTruthy();

    await advance(5_000);
    expect(screen.queryByText(/map may be out of date/)).toBeNull();
  });

  it("ignores a slow poll that finishes after a check-in", async () => {
    let finishPoll: (r: Response) => void = () => {};
    let gets = 0;
    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method === "POST") {
        return json({ table: {}, checkinToken: "tok", expiresAt: new Date().toISOString() }, 201);
      }
      gets += 1;
      if (gets === 1) return json(tables("free"));
      if (gets === 2) return new Promise<Response>((resolve) => (finishPoll = resolve));
      return json(tables("occupied"));
    });
    render(<Home />);
    await advance(5_000); // first load, then a poll that stays pending

    fireEvent.click(screen.getByRole("button", { name: /^T1/ }));
    fireEvent.click(screen.getByRole("button", { name: "I'm sitting here" }));
    await advance(0);
    expect(t1Label()).toContain("occupied");

    finishPoll(json(tables("free")));
    await advance(0);
    expect(t1Label()).toContain("occupied");
  });
});

describe("C1 my check-in (#34, #32)", () => {
  const MINE_KEY = "seattogether.myCheckin";
  const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("#34: after a reload, shows which table is mine and can free it", async () => {
    localStorage.setItem(MINE_KEY, JSON.stringify({ tableId: "T1", token: "tok", expiresAt: inOneHour() }));
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ table: {} }) : json(tables("occupied")),
    );
    render(<Home />);

    expect(await screen.findByText(/Your table:/)).toBeTruthy();
    await screen.findByRole("button", { name: /^T1/ }); // the map loads after the saved check-in shows
    expect(t1Label()).toContain("yours");

    fireEvent.click(screen.getByRole("button", { name: "I'm leaving T1" }));
    await screen.findByText("Table T1 is free again. Thank you!");
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(url).toBe("/api/tables/T1/checkout");
    expect(JSON.parse(init!.body as string)).toEqual({ checkinToken: "tok" });
    expect(localStorage.getItem(MINE_KEY)).toBeNull();
  });

  it("#34: forgets my check-in when the map shows my table free (expired or freed)", async () => {
    localStorage.setItem(MINE_KEY, JSON.stringify({ tableId: "T1", token: "tok", expiresAt: inOneHour() }));
    fetchMock.mockImplementation(async () => json(tables("free")));
    render(<Home />);

    await screen.findByRole("button", { name: /^T1/ });
    await vi.waitFor(() => expect(localStorage.getItem(MINE_KEY)).toBeNull());
    expect(screen.queryByText(/Your table:/)).toBeNull();
  });

  it("#32: blocks a second check-in while I hold one", async () => {
    localStorage.setItem(MINE_KEY, JSON.stringify({ tableId: "T1", token: "tok", expiresAt: inOneHour() }));
    fetchMock.mockImplementation(async () => json(tables("occupied")));
    render(<Home />);
    await screen.findByText(/Your table:/);

    fireEvent.click(await screen.findByRole("button", { name: /^T2/ }));

    expect((screen.getByRole("button", { name: "I'm sitting here" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/already checked in at T1/)).toBeTruthy();
  });

  it("reads a check-in saved by the previous version (token map)", async () => {
    localStorage.setItem("seattogether.checkinTokens", JSON.stringify({ T1: "old" }));
    fetchMock.mockImplementation(async () => json(tables("occupied")));
    render(<Home />);

    expect(await screen.findByText(/Your table:/)).toBeTruthy();
  });
});

describe("C1 map display (S1)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("S1-AC1: each table shows its status as text, not only as a color", async () => {
    fetchMock.mockImplementation(async () => json(tables("occupied")));
    render(<Home />);

    const t1 = await screen.findByRole("button", { name: /^T1/ });
    const t2 = screen.getByRole("button", { name: /^T2/ });
    expect(t1.textContent).toBe("T1occupied");
    expect(t2.textContent).toBe("T2free");
    expect(t1.className).not.toBe(t2.className);
    expect(screen.queryByText("No free table reported right now")).toBeNull();
  });

  it("S1-AC2: shows the message above the map when no table is free", async () => {
    fetchMock.mockImplementation(async () =>
      json({ tables: [{ id: "T1", row: 0, col: 0, status: "occupied" }], noFreeTable: true }),
    );
    render(<Home />);

    const message = await screen.findByText("No free table reported right now");
    const map = screen.getByRole("button", { name: /^T1/ });
    expect(message.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("P2: a long table covers several rows and each table shows its seats", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        tables: [
          { id: "T1", row: 1, col: 0, rowSpan: 2, seats: 4, status: "free" },
          { id: "T2", row: 0, col: 1, seats: 2, status: "free" },
        ],
        noFreeTable: false,
      }),
    );
    render(<Home />);

    const t1 = await screen.findByRole("button", { name: /^T1/ });
    expect(t1.textContent).toBe("T1free4 seats");
    expect(t1.style.gridRow).toBe("2 / span 2");
    expect(screen.getByRole("button", { name: /^T2/ }).style.gridColumn).toBe("2 / span 1");
  });

  it("shows the API error message when the map cannot be loaded", async () => {
    fetchMock.mockImplementation(async () =>
      json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong, please retry." } }, 500),
    );
    render(<Home />);

    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong, please retry.");
  });
});

describe("C1 open to company (S3)", () => {
  const MINE_KEY = "seattogether.myCheckin";

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("S3-AC1: shows a table that is open to company with a text label", async () => {
    fetchMock.mockImplementation(async () =>
      json({ tables: [{ id: "T1", row: 0, col: 0, status: "occupied", openToCompany: true }], noFreeTable: true }),
    );
    render(<Home />);

    expect((await screen.findByRole("button", { name: /^T1/ })).textContent).toBe("T1occupied, open to company");
  });

  it("S3-AC3: the toggle is off by default and sends my token when turned on", async () => {
    localStorage.setItem(
      MINE_KEY,
      JSON.stringify({ tableId: "T1", token: "tok", expiresAt: new Date(Date.now() + 3_600_000).toISOString() }),
    );
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ table: {} }) : json(tables("occupied")),
    );
    render(<Home />);
    await screen.findByRole("button", { name: /^T1/ });
    const toggle = screen.getByRole("checkbox", { name: "Show that I'm open to company" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);

    fireEvent.click(toggle);

    await screen.findByText("Others now see T1 as open to company.");
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(url).toBe("/api/tables/T1/company");
    expect(JSON.parse(init!.body as string)).toEqual({ checkinToken: "tok", open: true });
  });
});

describe("C1 leaving soon (S4) and free-table count", () => {
  const MINE_KEY = "seattogether.myCheckin";

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("S4-AC1: a table leaving soon says so in text, and the full-room message names it", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        tables: [
          { id: "T1", row: 0, col: 0, status: "occupied", leavingSoon: true, openToCompany: true },
          { id: "T2", row: 0, col: 1, status: "occupied" },
        ],
        noFreeTable: true,
      }),
    );
    render(<Home />);

    expect((await screen.findByRole("button", { name: /^T1/ })).textContent).toBe(
      "T1occupied, leaving soon, open to company",
    );
    expect(screen.getByRole("status").textContent).toBe("No free table reported right nowLeaving soon: T1");
  });

  it("counts free tables and free seats", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        tables: [
          { id: "T1", row: 0, col: 0, seats: 4, status: "occupied" },
          { id: "T2", row: 0, col: 1, seats: 2, status: "free" },
          { id: "T3", row: 0, col: 2, seats: 2, status: "free" },
        ],
        noFreeTable: false,
      }),
    );
    render(<Home />);

    expect((await screen.findByText(/tables free/)).textContent).toBe("2 of 3 tables free · 4 of 8 seats");
  });

  it("S4-AC1: the toggle is off by default and sends my token when turned on", async () => {
    localStorage.setItem(
      MINE_KEY,
      JSON.stringify({ tableId: "T1", token: "tok", expiresAt: new Date(Date.now() + 3_600_000).toISOString() }),
    );
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ table: {} }) : json(tables("occupied")),
    );
    render(<Home />);
    await screen.findByRole("button", { name: /^T1/ });
    const toggle = screen.getByRole("checkbox", { name: "I'm leaving in a few minutes" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);

    fireEvent.click(toggle);

    await screen.findByText("Students looking for a table now see T1 as leaving soon.");
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === "POST")!;
    expect(url).toBe("/api/tables/T1/leaving");
    expect(JSON.parse(init!.body as string)).toEqual({ checkinToken: "tok", leaving: true });
  });
});

describe("C1 layout stability and keyboard use (TD6, Week 14 accessibility)", () => {
  const MINE_KEY = "seattogether.myCheckin";
  const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const isBefore = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("TD6: the map and the action buttons come before the boxes that appear after a check-in", async () => {
    localStorage.setItem(MINE_KEY, JSON.stringify({ tableId: "T1", token: "tok", expiresAt: inOneHour() }));
    fetchMock.mockImplementation(async () => json(tables("occupied")));
    render(<Home />);

    const myTable = await screen.findByRole("region", { name: "My table" });
    const map = await screen.findByRole("button", { name: /^T2/ });
    const sitHere = screen.getByRole("button", { name: "I'm sitting here" });
    expect(isBefore(map, myTable)).toBe(true);
    expect(isBefore(sitHere, myTable)).toBe(true);
  });

  it("a student can pick a table, check in and leave with the keyboard only", async () => {
    let t1: TableStatus = "free";
    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method !== "POST") return json(tables(t1));
      if (String(url).endsWith("/checkin")) {
        t1 = "occupied";
        return json({ table: {}, checkinToken: "tok", expiresAt: inOneHour() }, 201);
      }
      t1 = "free";
      return json({ table: {} });
    });
    const user = userEvent.setup();
    render(<Home />);
    await screen.findByRole("button", { name: /^T1/ });

    await user.tab(); // first table on the map
    expect(document.activeElement?.textContent).toBe("T1free");
    await user.keyboard("{Enter}");
    expect(screen.getByText("Selected table: T1")).toBeTruthy();

    await user.tab(); // T2
    await user.tab(); // "I'm sitting here"
    expect(document.activeElement?.textContent).toBe("I'm sitting here");
    await user.keyboard(" ");
    await screen.findByText(/You are checked in at T1/);

    // "I'm sitting here" is now disabled: the focus moves to "Your table",
    // not back to the top of the page.
    const myTable = screen.getByRole("region", { name: "My table" });
    await vi.waitFor(() => expect(document.activeElement).toBe(myTable));
    await user.tab();
    expect(document.activeElement?.textContent).toBe("I'm leaving T1");
    await user.keyboard("{Enter}");
    await screen.findByText("Table T1 is free again. Thank you!");
    expect(screen.queryByRole("region", { name: "My table" })).toBeNull();
    // The box is gone: the focus goes to the selected table on the map.
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe("T1free"));
  });
});

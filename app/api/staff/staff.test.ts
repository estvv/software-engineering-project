// S5 staff view through the API (feature tests, no server).
// Acceptance criteria S5-AC1 to S5-AC4: docs/M2_story_slice.md, section 8.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as mapGET } from "@/app/api/tables/route";
import { POST as checkinPOST } from "@/app/api/tables/[id]/checkin/route";
import { getLayout } from "@/lib/layout";
import { getStatusStore } from "@/lib/statusStore";
import type { ErrorBody, StaffReleaseResponse, StaffTablesResponse, TablesResponse } from "@/lib/types";
import { POST as releasePOST } from "./tables/[id]/release/route";
import { GET as staffGET } from "./tables/route";

const KEY = "test-staff-key-4133";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const auth = (key = KEY) => ({ Authorization: `Bearer ${key}` });
const list = (key?: string) => staffGET(new Request("http://localhost/api/staff/tables", { headers: auth(key) }));
const release = (id: string, body: unknown, key?: string) =>
  releasePOST(
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth(key) },
      body: JSON.stringify(body),
    }),
    ctx(id),
  );
const errorCode = async (res: Response) => ((await res.json()) as ErrorBody).error.code;
const mapStatus = async (id: string) =>
  ((await (await mapGET()).json()) as TablesResponse).tables.find((t) => t.id === id)?.status;

describe("staff API (S5)", () => {
  const saved = process.env.STAFF_KEY;
  beforeEach(async () => {
    process.env.STAFF_KEY = KEY;
    for (const t of getLayout()) await getStatusStore().delete(t.id);
  });
  afterEach(() => {
    process.env.STAFF_KEY = saved;
  });

  it("S5-AC1: lists every table with the counts and the check-in times", async () => {
    await checkinPOST(new Request("http://localhost/api", { method: "POST" }), ctx("T3"));

    const res = await list();
    const body = (await res.json()) as StaffTablesResponse;

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(body.tables).toHaveLength(getLayout().length);
    expect(body.summary).toMatchObject({ tables: getLayout().length, occupied: 1, free: getLayout().length - 1 });
    const t3 = body.tables.find((t) => t.id === "T3")!;
    expect(t3.status).toBe("occupied");
    expect(Date.parse(t3.checkedInAt!)).not.toBeNaN();
    expect(JSON.stringify(body)).not.toMatch(/token/i);
  });

  it("S5-AC2: staff free a table whose student left without checking out", async () => {
    await checkinPOST(new Request("http://localhost/api", { method: "POST" }), ctx("T3"));
    const seen = ((await (await list()).json()) as StaffTablesResponse).tables.find((t) => t.id === "T3")!;

    const res = await release("T3", { checkedInAt: seen.checkedInAt });

    expect(res.status).toBe(200);
    expect(((await res.json()) as StaffReleaseResponse).table.status).toBe("free");
    expect(await mapStatus("T3")).toBe("free");
  });

  it("S5-AC3: refuses if another student sat down since the list was loaded (409)", async () => {
    await checkinPOST(new Request("http://localhost/api", { method: "POST" }), ctx("T3"));

    const res = await release("T3", { checkedInAt: "2026-01-01T12:00:00.000Z" });

    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe("CHECKIN_CHANGED");
    expect(await mapStatus("T3")).toBe("occupied");
  });

  it("S5-AC4: a wrong key gets 401 and changes nothing", async () => {
    await checkinPOST(new Request("http://localhost/api", { method: "POST" }), ctx("T3"));

    expect((await list("wrong")).status).toBe(401);
    const res = await release("T3", { checkedInAt: new Date().toISOString() }, "wrong");
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe("UNAUTHORIZED");
    expect(await mapStatus("T3")).toBe("occupied");
  });

  it("S5-AC4: without STAFF_KEY on the server the staff API is off (503)", async () => {
    delete process.env.STAFF_KEY;
    const res = await list();
    expect(res.status).toBe(503);
    expect(await errorCode(res)).toBe("STAFF_DISABLED");
  });

  it("checks the body and the table: 400, 404, 409 on a free table", async () => {
    expect((await release("T3", { checkedInAt: "not a date" })).status).toBe(400);
    expect((await release("T3", {})).status).toBe(400);
    expect((await release("T99", { checkedInAt: new Date().toISOString() })).status).toBe(404);
    const free = await release("T3", { checkedInAt: new Date().toISOString() });
    expect(free.status).toBe(409);
    expect(await errorCode(free)).toBe("TABLE_NOT_OCCUPIED");
  });
});

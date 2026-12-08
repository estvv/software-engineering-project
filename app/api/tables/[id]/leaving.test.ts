// S4 "I'm leaving soon" through the API (feature tests, no server).
// Acceptance criteria S4-AC1 to S4-AC3: docs/M2_story_slice.md, section 7.

import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/tables/route";
import { getLayout } from "@/lib/layout";
import { getStatusStore } from "@/lib/statusStore";
import type { CheckInResponse, ErrorBody, Table, TablesResponse } from "@/lib/types";
import { POST as checkinPOST } from "./checkin/route";
import { POST as checkoutPOST } from "./checkout/route";
import { POST as leavingPOST } from "./leaving/route";

const T1 = getLayout().find((t) => t.id === "T1")!;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body?: string) =>
  new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body });
const checkin = async (id: string) =>
  ((await (await checkinPOST(post(), ctx(id))).json()) as CheckInResponse).checkinToken;
const leaving = (id: string, body: unknown) => leavingPOST(post(JSON.stringify(body)), ctx(id));

async function tableOnMap(id: string): Promise<Table | undefined> {
  return ((await (await GET()).json()) as TablesResponse).tables.find((t) => t.id === id);
}
const errorCode = async (res: Response) => ((await res.json()) as ErrorBody).error.code;

describe("POST /api/tables/{id}/leaving (S4)", () => {
  beforeEach(async () => {
    for (const t of getLayout()) await getStatusStore().delete(t.id);
  });

  it("S4-AC1: the student at the table announces it, and every map shows it", async () => {
    const token = await checkin("T1");

    const res = await leaving("T1", { checkinToken: token, leaving: true });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ table: { ...T1, status: "occupied", leavingSoon: true } });
    expect((await tableOnMap("T1"))?.leavingSoon).toBe(true);
  });

  it("S4-AC1: the student can take it back", async () => {
    const token = await checkin("T1");
    await leaving("T1", { checkinToken: token, leaving: true });

    await leaving("T1", { checkinToken: token, leaving: false });

    expect(await tableOnMap("T1")).toEqual({ ...T1, status: "occupied" });
  });

  it("S4-AC2: it ends with the check-in, and the table is free", async () => {
    const token = await checkin("T1");
    await leaving("T1", { checkinToken: token, leaving: true });
    await checkoutPOST(post(JSON.stringify({ checkinToken: token })), ctx("T1"));

    expect(await tableOnMap("T1")).toEqual({ ...T1, status: "free" });
  });

  it("S4-AC3: another token cannot set it (403)", async () => {
    await checkin("T1");

    const res = await leaving("T1", { checkinToken: "6f1c2b9e-4a7d-4c1e-9b0a-2d5e8f3a7c10", leaving: true });

    expect(res.status).toBe(403);
    expect(await errorCode(res)).toBe("INVALID_TOKEN");
    expect((await tableOnMap("T1"))?.leavingSoon).toBeUndefined();
  });

  it("a free table returns 409 TABLE_NOT_OCCUPIED", async () => {
    const res = await leaving("T1", { checkinToken: "any", leaving: true });
    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe("TABLE_NOT_OCCUPIED");
  });

  it.each([
    ["missing leaving", { checkinToken: "x" }],
    ["leaving not a boolean", { checkinToken: "x", leaving: "soon" }],
    ["missing token", { leaving: true }],
  ])("%s returns 400 INVALID_BODY", async (_case, body) => {
    await checkin("T1");
    const res = await leaving("T1", body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("INVALID_BODY");
  });

  it("unknown table returns 404 TABLE_NOT_FOUND", async () => {
    const res = await leaving("T99", { checkinToken: "x", leaving: true });
    expect(res.status).toBe(404);
  });
});

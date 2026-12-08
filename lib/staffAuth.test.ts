import { describe, expect, it } from "vitest";
import { checkStaffKey } from "./staffAuth";

const withAuth = (value?: string) =>
  new Request("http://localhost/api/staff/tables", value === undefined ? {} : { headers: { Authorization: value } });

describe("staff key (S5)", () => {
  it("accepts the right key as a Bearer token", () => {
    expect(checkStaffKey(withAuth("Bearer cafeteria-key-123"), "cafeteria-key-123")).toBe("ok");
  });

  it.each([
    ["no header", undefined],
    ["wrong key", "Bearer wrong"],
    ["a prefix of the key", "Bearer cafeteria"],
    ["no Bearer scheme", "cafeteria-key-123"],
    ["empty Bearer", "Bearer "],
  ])("refuses %s", (_case, header) => {
    expect(checkStaffKey(withAuth(header), "cafeteria-key-123")).toBe("UNAUTHORIZED");
  });

  it("is turned off when STAFF_KEY is not set", () => {
    expect(checkStaffKey(withAuth("Bearer anything"), undefined)).toBe("STAFF_DISABLED");
    expect(checkStaffKey(withAuth("Bearer "), "")).toBe("STAFF_DISABLED");
  });
});

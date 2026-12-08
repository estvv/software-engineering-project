// S5 staff view: a shared key for cafeteria staff (no accounts, see
// Security_review.md). The key is set by the operator in STAFF_KEY; without
// it the staff API is turned off. The browser sends it as a Bearer token.

import { createHash, timingSafeEqual } from "node:crypto";

export type StaffCheck = "ok" | "UNAUTHORIZED" | "STAFF_DISABLED";

const digest = (value: string) => createHash("sha256").update(value).digest();

export function checkStaffKey(request: Request, staffKey = process.env.STAFF_KEY): StaffCheck {
  if (!staffKey) return "STAFF_DISABLED";
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  // Compare digests of equal length in constant time, so the answer time
  // tells nothing about how much of the key was right.
  return given !== "" && timingSafeEqual(digest(given), digest(staffKey)) ? "ok" : "UNAUTHORIZED";
}

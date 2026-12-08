// POST /api/staff/tables/{id}/release (docs/API_contract.md, section 3.2):
// S5, staff free a table left without "I'm leaving".

import { errorResponse, noStore } from "@/lib/apiErrors";
import { getLayout } from "@/lib/layout";
import { logError, logEvent } from "@/lib/log";
import { readJsonObject } from "@/lib/requestBody";
import { staffRelease, tableExists } from "@/lib/seatStatus";
import { checkStaffKey } from "@/lib/staffAuth";
import { getStatusStore } from "@/lib/statusStore";
import type { StaffReleaseResponse } from "@/lib/types";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = checkStaffKey(request);
  if (auth !== "ok") {
    if (auth === "UNAUTHORIZED") logEvent("staff.unauthorized");
    return errorResponse(auth);
  }
  try {
    const { id } = await params;
    const layout = getLayout();
    if (!tableExists(layout, id)) return errorResponse("TABLE_NOT_FOUND");
    const body = await readJsonObject(request);
    const checkedInAt = typeof body?.checkedInAt === "string" ? new Date(body.checkedInAt) : null;
    if (!checkedInAt || Number.isNaN(checkedInAt.getTime())) return errorResponse("INVALID_BODY");

    const result = await staffRelease(layout, getStatusStore(), id, checkedInAt, new Date());
    logEvent("staff.release", { table: id, result: result.ok ? "ok" : result.code });
    if (!result.ok) return errorResponse(result.code);

    const response: StaffReleaseResponse = { table: result.table };
    return Response.json(response, { headers: noStore });
  } catch (error) {
    logError("staff.release.failed", error);
    return errorResponse("INTERNAL_ERROR");
  }
}

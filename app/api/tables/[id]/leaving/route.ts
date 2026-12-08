// POST /api/tables/{id}/leaving (docs/API_contract.md, section 2.5): S4 "I'm leaving soon".

import { errorResponse, noStore } from "@/lib/apiErrors";
import { getLayout } from "@/lib/layout";
import { logError, logEvent } from "@/lib/log";
import { readJsonObject } from "@/lib/requestBody";
import { setLeavingSoon, tableExists } from "@/lib/seatStatus";
import { getStatusStore } from "@/lib/statusStore";
import type { LeavingResponse } from "@/lib/types";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    const layout = getLayout();
    // Same order of checks as check-out: 404, then 400, then the domain rules.
    if (!tableExists(layout, id)) return errorResponse("TABLE_NOT_FOUND");
    const body = await readJsonObject(request);
    if (typeof body?.checkinToken !== "string" || typeof body.leaving !== "boolean") {
      return errorResponse("INVALID_BODY");
    }

    const result = await setLeavingSoon(layout, getStatusStore(), id, body.checkinToken, body.leaving, new Date());
    logEvent("leaving", { table: id, leaving: body.leaving, result: result.ok ? "ok" : result.code });
    if (!result.ok) return errorResponse(result.code);

    const response: LeavingResponse = { table: result.table };
    return Response.json(response, { headers: noStore });
  } catch (error) {
    logError("leaving.failed", error);
    return errorResponse("INTERNAL_ERROR");
  }
}

// GET /api/staff/tables (docs/API_contract.md, section 3.1): S5 staff view.

import { errorResponse, noStore } from "@/lib/apiErrors";
import { getLayout } from "@/lib/layout";
import { logError } from "@/lib/log";
import { getStaffView } from "@/lib/seatStatus";
import { checkStaffKey } from "@/lib/staffAuth";
import { getStatusStore } from "@/lib/statusStore";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const auth = checkStaffKey(request);
  if (auth !== "ok") return errorResponse(auth);
  try {
    const body = await getStaffView(getLayout(), getStatusStore(), new Date());
    return Response.json(body, { headers: noStore });
  } catch (error) {
    logError("staff.tables.failed", error);
    return errorResponse("INTERNAL_ERROR");
  }
}

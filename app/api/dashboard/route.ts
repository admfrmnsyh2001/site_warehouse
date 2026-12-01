import { WarehouseError } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { getDashboard } from "@/lib/warehouse";
import { numId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  try {
    const raw = new URL(req.url).searchParams.get("projectId");
    if (!raw) throw new WarehouseError("Proyek belum dipilih");
    return ok({ dashboard: getDashboard(numId(raw, "Proyek")) });
  } catch (error) {
    return fail(error);
  }
}

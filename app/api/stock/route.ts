import { fail, ok } from "@/lib/http";
import { getSite, stockByWarehouse, stockRows } from "@/lib/warehouse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    const site = getSite();
    return ok({ rows: stockRows(), balances: stockByWarehouse(site.warehouseId) });
  } catch (error) {
    return fail(error);
  }
}

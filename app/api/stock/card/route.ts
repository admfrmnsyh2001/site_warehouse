import { WarehouseError } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { stockCard } from "@/lib/warehouse";
import { numId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const warehouseId = params.get("warehouseId");
    const itemId = params.get("itemId");
    if (!warehouseId || !itemId) throw new WarehouseError("Pilih gudang dan barang");
    return ok({ card: stockCard(numId(warehouseId, "Gudang"), numId(itemId, "Barang")) });
  } catch (error) {
    return fail(error);
  }
}

import { WarehouseError } from "@/lib/errors";
import { fail, ok, readJson } from "@/lib/http";
import { createOpname, listOpnames } from "@/lib/warehouse";
import { numId } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  try {
    const raw = new URL(req.url).searchParams.get("projectId");
    if (!raw) throw new WarehouseError("Proyek belum dipilih");
    return ok({ opnames: listOpnames(numId(raw, "Proyek")) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: Request) {
  try {
    return ok(createOpname(await readJson(req)), 201);
  } catch (error) {
    return fail(error);
  }
}

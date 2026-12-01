import { fail, ok, readJson } from "@/lib/http";
import { createItem, listItems } from "@/lib/warehouse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    return ok({ items: listItems() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: Request) {
  try {
    return ok(createItem(await readJson(req)), 201);
  } catch (error) {
    return fail(error);
  }
}

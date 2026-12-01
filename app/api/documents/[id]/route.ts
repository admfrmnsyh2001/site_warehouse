import { WarehouseError } from "@/lib/errors";
import { fail, ok, readJson } from "@/lib/http";
import { getDocument, updateMovement } from "@/lib/warehouse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return ok({ document: getDocument(id) });
  } catch (error) {
    return fail(error);
  }
}

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

async function filePart(form: FormData, key: string) {
  const file = form.get(key);
  if (!(file instanceof File) || file.size === 0) return undefined;
  return { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) };
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const type = req.headers.get("content-type") || "";
    if (!type.includes("multipart/form-data")) {
      return ok(updateMovement(id, await readJson(req)));
    }
    const form = await req.formData();
    let lines: unknown;
    try {
      lines = JSON.parse(field(form, "lines"));
    } catch {
      throw new WarehouseError("Data tidak valid");
    }
    return ok(
      updateMovement(
        id,
        {
          docDate: field(form, "docDate"),
          docTime: field(form, "docTime"),
          party: field(form, "party"),
          lines,
        },
        await filePart(form, "proof"),
        await filePart(form, "extra"),
        field(form, "clearExtra") === "1",
      ),
    );
  } catch (error) {
    return fail(error);
  }
}

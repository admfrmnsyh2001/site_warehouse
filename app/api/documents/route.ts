import { WarehouseError } from "@/lib/errors";
import { fail, ok, readJson } from "@/lib/http";
import { createMovement, listSiteDocuments } from "@/lib/warehouse";
import type { DocType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  try {
    const docType = new URL(req.url).searchParams.get("type");
    if (docType !== "IN" && docType !== "OUT") throw new WarehouseError("Jenis dokumen tidak valid");
    return ok({ documents: listSiteDocuments(docType as DocType) });
  } catch (error) {
    return fail(error);
  }
}

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export async function POST(req: Request) {
  try {
    const type = req.headers.get("content-type") || "";
    if (!type.includes("multipart/form-data")) {
      return ok(createMovement(await readJson(req)), 201);
    }
    const form = await req.formData();
    let lines: unknown;
    try {
      lines = JSON.parse(field(form, "lines"));
    } catch {
      throw new WarehouseError("Data tidak valid");
    }
    const file = form.get("proof");
    const proof = file instanceof File && file.size > 0
      ? { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }
      : undefined;
    const extraFile = form.get("extra");
    const extra = extraFile instanceof File && extraFile.size > 0
      ? { name: extraFile.name, bytes: Buffer.from(await extraFile.arrayBuffer()) }
      : undefined;
    return ok(
      createMovement(
        {
          docType: field(form, "docType"),
          docDate: field(form, "docDate"),
          docTime: field(form, "docTime"),
          refNo: field(form, "refNo"),
          party: field(form, "party"),
          purpose: field(form, "purpose"),
          note: field(form, "note"),
          lines,
        },
        proof,
        extra,
      ),
      201,
    );
  } catch (error) {
    return fail(error);
  }
}

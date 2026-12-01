import { NextResponse } from "next/server";
import { WarehouseError } from "./errors";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(error: unknown) {
  if (error instanceof WarehouseError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(error);
  return NextResponse.json({ error: "Terjadi kesalahan di server." }, { status: 500 });
}

export async function readJson(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new WarehouseError("Data tidak valid");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new WarehouseError("Data tidak valid");
  }
  return body as Record<string, unknown>;
}

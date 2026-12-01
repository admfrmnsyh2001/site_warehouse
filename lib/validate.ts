import { WarehouseError } from "./errors";
import { roundQty } from "./format";

export function text(
  body: Record<string, unknown>,
  key: string,
  label: string,
  opts?: { required?: boolean; max?: number },
) {
  const raw = body[key];
  const value = typeof raw === "string" ? raw.trim() : raw == null ? "" : String(raw).trim();
  if (opts?.required && !value) throw new WarehouseError(`${label} wajib diisi`);
  if (value.length > (opts?.max ?? 180)) throw new WarehouseError(`${label} terlalu panjang`);
  return value;
}

export function codeValue(value: unknown, label: string) {
  const clean = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
  if (!clean) throw new WarehouseError(`${label} wajib diisi`);
  if (clean.length > 40) throw new WarehouseError(`${label} terlalu panjang`);
  if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(clean)) {
    throw new WarehouseError(`${label} hanya boleh huruf, angka, titik, garis, atau garis miring`);
  }
  return clean;
}

export function numId(value: unknown, label: string) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new WarehouseError(`${label} tidak valid`);
  return number;
}

export function timeValue(value: unknown) {
  const raw = typeof value === "string" ? value.trim() : "";
  const match = /^(\d{2}):(\d{2})$/.exec(raw);
  if (!match) throw new WarehouseError("Waktu tidak valid");
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new WarehouseError("Waktu tidak valid");
  return raw;
}

export function dateValue(value: unknown) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new WarehouseError("Tanggal tidak valid");
  return raw;
}

export function flag(value: unknown, fallback = true) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return fallback;
}

export function qtyValue(value: unknown, label = "Jumlah") {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim().replace(",", "."));
  if (!Number.isFinite(number)) throw new WarehouseError(`${label} tidak valid`);
  const rounded = roundQty(number);
  if (rounded <= 0) throw new WarehouseError(`${label} harus lebih dari nol`);
  return rounded;
}

export function physicalQty(value: unknown) {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
  if (!Number.isFinite(number) || number < 0) throw new WarehouseError("Jumlah fisik tidak valid");
  return roundQty(number);
}

export type DraftLine = { itemId: number; qty: number; note: string; unit: string };

export function lineValues(value: unknown): DraftLine[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new WarehouseError("Tambahkan minimal satu barang");
  }
  if (value.length > 300) throw new WarehouseError("Terlalu banyak baris dalam satu dokumen");
  const seen = new Set<string>();
  return value.map((entry) => {
    if (!entry || typeof entry !== "object") throw new WarehouseError("Baris barang tidak valid");
    const row = entry as Record<string, unknown>;
    const itemId = numId(row.itemId, "Barang");
    const unit = typeof row.unit === "string" ? row.unit.trim().slice(0, 40) : "";
    const key = `${itemId}:${unit.toLowerCase()}`;
    if (seen.has(key)) {
      throw new WarehouseError("Ada barang yang diisi dua kali. Gabungkan jumlahnya.");
    }
    seen.add(key);
    const note = typeof row.note === "string" ? row.note.trim().slice(0, 240) : "";
    return { itemId, qty: qtyValue(row.qty), note, unit };
  });
}

export function opnameEdits(value: unknown) {
  if (!Array.isArray(value)) throw new WarehouseError("Data hitungan tidak valid");
  return value.map((entry) => {
    if (!entry || typeof entry !== "object") throw new WarehouseError("Data hitungan tidak valid");
    const row = entry as Record<string, unknown>;
    const note = typeof row.note === "string" ? row.note.trim().slice(0, 240) : "";
    return { itemId: numId(row.itemId, "Barang"), physicalQty: physicalQty(row.physicalQty), note };
  });
}

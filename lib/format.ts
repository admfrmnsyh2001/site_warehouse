import type { DocType } from "./types";

export function roundQty(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function formatQty(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(roundQty(value));
}

export function formatDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value || "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

export function formatMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(year, month - 1, 1),
  );
}

export function jakartaParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const year = read("year");
  const month = read("month");
  const day = read("day");
  return { date: `${year}-${month}-${day}`, monthKey: `${year}-${month}` };
}

export function todayInput() {
  return jakartaParts().date;
}

export function nowTimeInput(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("hour")}:${read("minute")}`;
}

export function isCable(item: { category?: string; unit?: string }) {
  const category = (item.category || "").trim().toLowerCase();
  const unit = (item.unit || "").trim().toLowerCase();
  return category === "kabel" || unit === "m" || unit === "meter" || unit === "roll";
}

export function cableUnit(value: string) {
  return value.trim().toLowerCase() === "roll" ? "Roll" : "m";
}

export function unitLabel(unit: string) {
  const value = unit.trim().toLowerCase();
  if (value === "m" || value === "meter") return "Meter";
  if (value === "roll") return "Roll";
  return unit || "—";
}

export function docLabel(docType: DocType | string) {
  switch (docType) {
    case "IN":
      return "Barang masuk";
    case "OUT":
      return "Barang keluar";
    case "TRANSFER":
      return "Transfer";
    case "OPNAME":
      return "Opname";
    default:
      return docType;
  }
}

export function movementLabel(docType: DocType, direction: "in" | "out") {
  if (docType === "TRANSFER") return direction === "in" ? "Transfer masuk" : "Transfer keluar";
  if (docType === "OPNAME") return "Penyesuaian opname";
  if (docType === "OUT") return "Pengeluaran";
  return "Penerimaan";
}

export function docHref(docType: DocType, id: number) {
  if (docType === "IN") return `/penerimaan?doc=${id}`;
  if (docType === "OUT") return `/pengeluaran?doc=${id}`;
  if (docType === "TRANSFER") return `/transfer?doc=${id}`;
  return `/opname/${id}`;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

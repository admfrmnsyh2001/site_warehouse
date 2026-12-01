import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { WarehouseError } from "./errors";

const MAX_BYTES = 8 * 1024 * 1024;

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

function proofDir() {
  const dir = path.join(process.cwd(), "data", "attachments");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function kindOf(bytes: Buffer) {
  if (bytes.length > MAX_BYTES) throw new WarehouseError("Bukti surat jalan maksimal 8 MB");
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ".jpg";
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return ".png";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-") return ".pdf";
  throw new WarehouseError("Bukti surat jalan harus foto JPG, PNG, WEBP, atau PDF");
}

export function proofLabel(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "bukti";
  const clean = base.replace(/[^\w.\- ()]/g, "").trim().slice(0, 120);
  return clean || "bukti";
}

export function saveProof(name: string, bytes: Buffer, imagesOnly = false) {
  const ext = kindOf(bytes);
  if (imagesOnly && ext === ".pdf") throw new WarehouseError("Foto harus JPG, PNG, atau WEBP");
  const relative = `${randomBytes(16).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(proofDir(), relative), bytes);
  return { label: proofLabel(name), path: relative };
}

export function deleteProof(relative: string) {
  if (!/^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/.test(relative)) return;
  fs.rmSync(path.join(proofDir(), relative), { force: true });
}

export function loadProof(relative: string) {
  if (!/^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/.test(relative)) {
    throw new WarehouseError("Bukti surat jalan tidak ditemukan", 404);
  }
  const file = path.join(proofDir(), relative);
  if (!fs.existsSync(file)) throw new WarehouseError("Bukti surat jalan tidak ditemukan", 404);
  const ext = path.extname(relative);
  return { bytes: fs.readFileSync(file), type: TYPES[ext] ?? "application/octet-stream" };
}

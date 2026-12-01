import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { DocType } from "./types";
import { hashPassword } from "./password";

export type DB = Database.Database;

const globalDb = globalThis as unknown as { siteWarehouseDb?: DB };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  client TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '',
  pic TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(project_id, code)
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  min_stock REAL NOT NULL DEFAULT 0,
  spec TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
  to_warehouse_id INTEGER REFERENCES warehouses(id),
  doc_type TEXT NOT NULL,
  doc_no TEXT NOT NULL UNIQUE,
  doc_date TEXT NOT NULL,
  doc_time TEXT NOT NULL DEFAULT '',
  ref_no TEXT NOT NULL DEFAULT '',
  party TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'posted',
  recorded_by TEXT NOT NULL DEFAULT '',
  attachment_name TEXT NOT NULL DEFAULT '',
  attachment_path TEXT NOT NULL DEFAULT '',
  extra_name TEXT NOT NULL DEFAULT '',
  extra_path TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  qty REAL NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS opname_lines (
  id INTEGER PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  system_qty REAL NOT NULL,
  physical_qty REAL,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE(document_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_warehouses_project ON warehouses(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id, doc_date);
CREATE INDEX IF NOT EXISTS idx_movements_lookup ON movements(warehouse_id, item_id);
CREATE INDEX IF NOT EXISTS idx_movements_document ON movements(document_id);
CREATE INDEX IF NOT EXISTS idx_opname_document ON opname_lines(document_id);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL
);
`;

const PREFIX: Record<DocType, string> = {
  IN: "GR",
  OUT: "GI",
  TRANSFER: "TF",
  OPNAME: "SO",
};

export function nextDocNo(db: DB, type: DocType, docDate: string) {
  const prefix = PREFIX[type];
  const year = docDate.slice(0, 4);
  const row = db
    .prepare("SELECT doc_no FROM documents WHERE doc_no LIKE ? ORDER BY doc_no DESC LIMIT 1")
    .get(`${prefix}-${year}-%`) as { doc_no: string } | undefined;
  const last = row ? Number(row.doc_no.slice(-4)) : 0;
  return `${prefix}-${year}-${String(last + 1).padStart(4, "0")}`;
}

export function getDb() {
  if (!globalDb.siteWarehouseDb) {
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    const db = new Database(path.join(dir, "warehouse.sqlite"));
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    db.exec(SCHEMA);
    ensureProofColumns(db);
    ensureUser(db);
    const count = db.prepare("SELECT COUNT(*) AS c FROM projects").get() as { c: number };
    if (count.c === 0) db.transaction(() => seed(db))();
    globalDb.siteWarehouseDb = db;
  }
  ensureProofColumns(globalDb.siteWarehouseDb);
  ensureUser(globalDb.siteWarehouseDb);
  return globalDb.siteWarehouseDb;
}

function ensureProofColumns(db: DB) {
  const documents = new Set(
    (db.prepare("PRAGMA table_info(documents)").all() as { name: string }[]).map((row) => row.name),
  );
  const documentColumns: [string, string][] = [
    ["attachment_name", "ALTER TABLE documents ADD COLUMN attachment_name TEXT NOT NULL DEFAULT ''"],
    ["attachment_path", "ALTER TABLE documents ADD COLUMN attachment_path TEXT NOT NULL DEFAULT ''"],
    ["doc_time", "ALTER TABLE documents ADD COLUMN doc_time TEXT NOT NULL DEFAULT ''"],
    ["extra_name", "ALTER TABLE documents ADD COLUMN extra_name TEXT NOT NULL DEFAULT ''"],
    ["extra_path", "ALTER TABLE documents ADD COLUMN extra_path TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [name, sql] of documentColumns) {
    if (!documents.has(name)) db.exec(sql);
  }
  const movements = new Set(
    (db.prepare("PRAGMA table_info(movements)").all() as { name: string }[]).map((row) => row.name),
  );
  if (!movements.has("unit")) db.exec("ALTER TABLE movements ADD COLUMN unit TEXT NOT NULL DEFAULT ''");
}

function ensureUser(db: DB) {
  const count = db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number };
  if (count.c > 0) return;
  const username = (process.env.WAREHOUSE_USER || "admin").trim();
  const password = process.env.WAREHOUSE_PASSWORD || "";
  if (!username || !password) return;
  const { salt, hash } = hashPassword(password);
  db.prepare("INSERT INTO users (username, password_hash, password_salt) VALUES (?, ?, ?)").run(username, hash, salt);
}

type SeedLine = [string, number];

type SeedDoc = {
  type: "IN" | "OUT" | "TRANSFER";
  date: string;
  wh: string;
  to?: string;
  party?: string;
  purpose?: string;
  ref?: string;
  by: string;
  lines: SeedLine[];
};

function seed(db: DB) {
  const projectSeed = [["SITE", "Gudang Site", "", ""]];
  const insertProject = db.prepare(
    "INSERT INTO projects (code, name, client, location, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)",
  );
  for (const [code, name, client, location] of projectSeed) {
    insertProject.run(code, name, client, location, "2026-10-01T00:00:00.000Z");
  }

  const projects = new Map(
    (db.prepare("SELECT id, code FROM projects").all() as { id: number; code: string }[]).map((row) => [
      row.code,
      row.id,
    ]),
  );

  const warehouseSeed = [["SITE", "SITE", "Gudang Site", "", ""]];
  const insertWarehouse = db.prepare(
    "INSERT INTO warehouses (project_id, code, name, area, pic, active) VALUES (?, ?, ?, ?, ?, 1)",
  );
  for (const [projectCode, code, name, area, pic] of warehouseSeed) {
    insertWarehouse.run(projects.get(projectCode), code, name, area, pic);
  }

  const warehouses = new Map(
    (
      db.prepare("SELECT id, project_id, code FROM warehouses").all() as {
        id: number;
        project_id: number;
        code: string;
      }[]
    ).map((row) => [row.code, { id: row.id, projectId: row.project_id }]),
  );

  const itemSeed: [string, string, string, string, number, string][] = [
    ["SMN-50", "Semen Portland tipe I 50 kg", "Beton", "Zak", 40, "OPC"],
    ["BSI-D13", "Besi beton ulir D13", "Struktur", "Batang", 30, "Panjang 12 m"],
    ["BSI-D16", "Besi beton ulir D16", "Struktur", "Batang", 20, "Panjang 12 m"],
    ["PSR-BTN", "Pasir beton", "Beton", "m3", 12, ""],
    ["SPL-23", "Batu split 2/3", "Beton", "m3", 8, ""],
    ["PLY-12", "Plywood film face 12 mm", "Bekisting", "Lembar", 40, "122 x 244 cm"],
    ["KWT-BND", "Kawat bendrat", "Struktur", "Kg", 25, ""],
    ["PKU-7", "Paku 7 cm", "Bekisting", "Kg", 10, ""],
    ["CAT-INT", "Cat tembok interior 20 kg", "Finishing", "Pail", 6, "Putih"],
    ["PVC-4", "Pipa PVC AW 4 inci", "MEP", "Batang", 15, "Panjang 4 m"],
    ["KBL-NYY", "Kabel NYY 4 x 16 mm", "MEP", "Meter", 100, ""],
    ["ELB-4", "Elbow PVC 4 inci", "MEP", "Pcs", 20, ""],
    ["WLD-RD", "Kawat las LB-52 3.2 mm", "MEP", "Kg", 10, ""],
    ["SFT-GLV", "Sarung tangan kain", "K3", "Pasang", 40, ""],
    ["HLMT", "Helm proyek", "K3", "Pcs", 10, ""],
    ["BATA-M", "Bata ringan 10 cm", "Sipil", "Pcs", 300, "60 x 20 x 10 cm"],
    ["THN-40", "Thinbed mortar 40 kg", "Sipil", "Zak", 20, ""],
    ["OLI-68", "Oli hidrolik ISO 68", "Alat", "Drum", 1, "200 liter"],
  ];
  const insertItem = db.prepare(
    "INSERT INTO items (code, name, category, unit, min_stock, spec, active) VALUES (?, ?, ?, ?, ?, ?, 1)",
  );
  for (const item of itemSeed) insertItem.run(...item);

  const items = new Map(
    (db.prepare("SELECT id, code FROM items").all() as { id: number; code: string }[]).map((row) => [
      row.code,
      row.id,
    ]),
  );

  const docs: SeedDoc[] = [
    { type: "IN", date: "2026-11-02", wh: "GS-UTAMA", party: "PT Semen Nusantara", ref: "SJ-88421", by: "Andi Wijaya", purpose: "Pasokan beton minggu ke-2", lines: [["SMN-50", 200], ["PSR-BTN", 40], ["SPL-23", 25]] },
    { type: "IN", date: "2026-11-02", wh: "GS-UTAMA", party: "TB Sumber Jaya", ref: "SJ-1029", by: "Andi Wijaya", purpose: "Bekisting dan finishing", lines: [["PKU-7", 30], ["CAT-INT", 10]] },
    { type: "IN", date: "2026-11-02", wh: "GS-UTAMA", party: "CV Safety Pro", ref: "SJ-441", by: "Andi Wijaya", purpose: "APD kru site", lines: [["SFT-GLV", 80], ["HLMT", 50]] },
    { type: "IN", date: "2026-11-02", wh: "GS-UTAMA", party: "PT Oli Mandiri", ref: "SJ-77", by: "Andi Wijaya", purpose: "Oli alat angkat", lines: [["OLI-68", 2]] },
    { type: "IN", date: "2026-11-02", wh: "GS-STRUK", party: "PT Baja Kencana", ref: "SJ-19002", by: "Rudi Hartono", purpose: "Kedatangan struktur tower B", lines: [["BSI-D13", 120], ["BSI-D16", 40], ["KWT-BND", 50], ["PLY-12", 80], ["BATA-M", 1500], ["THN-40", 30]] },
    { type: "IN", date: "2026-11-03", wh: "GS-STRUK", party: "PT Baja Kencana", ref: "SJ-19088", by: "Rudi Hartono", purpose: "Susulan besi dan bata", lines: [["BSI-D13", 30], ["BSI-D16", 20], ["KWT-BND", 30], ["PLY-12", 20], ["BATA-M", 500], ["THN-40", 10]] },
    { type: "IN", date: "2026-11-03", wh: "GS-LAY", party: "PT Mitra MEP", ref: "DO-331", by: "Sari Melati", purpose: "Material shaft basement", lines: [["PVC-4", 40], ["KBL-NYY", 250], ["ELB-4", 50], ["WLD-RD", 20]] },
    { type: "OUT", date: "2026-11-07", wh: "GS-UTAMA", party: "Mandor Joko", ref: "BON-221", by: "Andi Wijaya", purpose: "Pengecoran lantai basement", lines: [["SMN-50", 50], ["PSR-BTN", 18], ["SPL-23", 10], ["PKU-7", 8]] },
    { type: "OUT", date: "2026-11-08", wh: "GS-STRUK", party: "Tim struktur B", ref: "BON-228", by: "Rudi Hartono", purpose: "Pembesian shearwall lantai 2", lines: [["BSI-D13", 40], ["BSI-D16", 28], ["KWT-BND", 18], ["PLY-12", 40]] },
    { type: "OUT", date: "2026-11-09", wh: "GS-LAY", party: "Subkon elektrikal", ref: "BON-230", by: "Sari Melati", purpose: "Penarikan kabel basement", lines: [["KBL-NYY", 80], ["ELB-4", 20], ["WLD-RD", 6], ["PVC-4", 10]] },
    { type: "OUT", date: "2026-11-12", wh: "GS-UTAMA", party: "Subkon finishing", ref: "BON-244", by: "Andi Wijaya", purpose: "Perbaikan dinding lantai 1", lines: [["CAT-INT", 6], ["SFT-GLV", 50], ["HLMT", 10], ["PKU-7", 10], ["SMN-50", 30], ["PSR-BTN", 13], ["SPL-23", 6]] },
    { type: "OUT", date: "2026-11-14", wh: "GS-STRUK", party: "Tim pasangan bata", ref: "BON-251", by: "Rudi Hartono", purpose: "Dinding lantai 2 tower B", lines: [["BSI-D16", 20], ["KWT-BND", 12], ["PLY-12", 30], ["BATA-M", 900], ["THN-40", 28]] },
    { type: "OUT", date: "2026-11-15", wh: "GS-LAY", party: "Subkon pipa", ref: "BON-260", by: "Sari Melati", purpose: "Sambungan shaft", lines: [["ELB-4", 15]] },
    { type: "IN", date: "2026-11-04", wh: "GS-STA", party: "PT Semen Nusantara", ref: "SJ-77120", by: "Dedi Kurnia", purpose: "Stok awal sta 12", lines: [["SMN-50", 400], ["PSR-BTN", 80], ["SPL-23", 70], ["BSI-D16", 40], ["HLMT", 30]] },
    { type: "IN", date: "2026-11-04", wh: "GS-BATCH", party: "PT Semen Nusantara", ref: "SJ-77140", by: "Yoga Pratama", purpose: "Isi silo dan stockpile", lines: [["SMN-50", 500], ["PSR-BTN", 100], ["SPL-23", 90], ["OLI-68", 3]] },
    { type: "OUT", date: "2026-11-10", wh: "GS-STA", party: "Mandor cor sta 12", ref: "BON-118", by: "Dedi Kurnia", purpose: "Pengecoran pile cap", lines: [["SMN-50", 150], ["PSR-BTN", 20], ["SPL-23", 15], ["BSI-D16", 10], ["HLMT", 20]] },
    { type: "OUT", date: "2026-11-13", wh: "GS-BATCH", party: "Operator batching", ref: "BON-130", by: "Yoga Pratama", purpose: "Produksi beton mutu f'c 30", lines: [["SMN-50", 120], ["PSR-BTN", 40], ["SPL-23", 25]] },
    { type: "IN", date: "2026-11-17", wh: "GS-STA", party: "PT Semen Nusantara", ref: "SJ-90111", by: "Dedi Kurnia", purpose: "Tambahan semen", lines: [["SMN-50", 40]] },
    { type: "IN", date: "2026-11-05", wh: "GS-SIPIL", party: "PT Bahan Gresik", ref: "SJ-GS-55", by: "Lina Kusuma", purpose: "Material pondasi", lines: [["SMN-50", 80], ["BATA-M", 600], ["THN-40", 25], ["PLY-12", 40]] },
    { type: "IN", date: "2026-11-05", wh: "GS-ME", party: "PT Pipa Jaya", ref: "DO-19", by: "Bambang Surya", purpose: "Utilitas mekanikal", lines: [["PVC-4", 20], ["KBL-NYY", 80], ["WLD-RD", 15], ["ELB-4", 30]] },
    { type: "OUT", date: "2026-11-16", wh: "GS-SIPIL", party: "Mandor sipil", ref: "BON-77", by: "Lina Kusuma", purpose: "Pengecoran pile cap pabrik", lines: [["SMN-50", 70], ["BATA-M", 100], ["THN-40", 5], ["PLY-12", 5]] },
  ];

  const insertDoc = db.prepare(`INSERT INTO documents (
    project_id, warehouse_id, to_warehouse_id, doc_type, doc_no, doc_date,
    ref_no, party, purpose, note, status, recorded_by, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'posted', ?, ?)`);
  const insertMove = db.prepare(
    "INSERT INTO movements (document_id, warehouse_id, item_id, qty, note) VALUES (?, ?, ?, ?, '')",
  );

  for (const doc of docs) {
    const from = warehouses.get("SITE");
    const to = doc.to ? warehouses.get(doc.to) : undefined;
    if (!from || (doc.to && !to)) throw new Error(`Gudang seed tidak lengkap untuk ${doc.wh}`);
    const info = insertDoc.run(
      from.projectId,
      from.id,
      to?.id ?? null,
      doc.type,
      nextDocNo(db, doc.type, doc.date),
      doc.date,
      doc.ref ?? "",
      doc.party ?? "",
      doc.purpose ?? "",
      doc.by,
      `${doc.date}T01:00:00.000Z`,
    );
    const documentId = Number(info.lastInsertRowid);
    for (const [code, qty] of doc.lines) {
      const itemId = items.get(code);
      if (!itemId) throw new Error(`Barang seed tidak ada: ${code}`);
      insertMove.run(documentId, from.id, itemId, doc.type === "OUT" ? -qty : qty);
    }
  }

  const negative = db
    .prepare(`SELECT w.code AS warehouse, i.code AS item, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN warehouses w ON w.id = m.warehouse_id
      JOIN items i ON i.id = m.item_id
      GROUP BY w.id, i.id
      HAVING SUM(m.qty) < -0.0001`)
    .all();
  if (negative.length > 0) {
    throw new Error(`Seed menghasilkan stok negatif: ${JSON.stringify(negative)}`);
  }
}

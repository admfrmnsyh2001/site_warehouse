import { getDb, nextDocNo, type DB } from "./db";
import { suggestItemCode } from "./item-code";
import { WarehouseError } from "./errors";
import { deleteProof, loadProof, saveProof } from "./proof";
import { formatMonth, formatQty, isCable, jakartaParts, roundQty, cableUnit } from "./format";
import type {
  Balance,
  DashboardData,
  DocType,
  DocumentDetail,
  DocumentListItem,
  Item,
  OpnameDetail,
  OpnameListItem,
  Project,
  StockCard,
  Warehouse,
} from "./types";
import {
  codeValue,
  dateValue,
  flag,
  lineValues,
  numId,
  opnameEdits,
  text,
  timeValue,
} from "./validate";

type ProjectRow = {
  id: number;
  code: string;
  name: string;
  client: string;
  location: string;
  status: string;
  created_at: string;
};

type WarehouseRow = {
  id: number;
  project_id: number;
  code: string;
  name: string;
  area: string;
  pic: string;
  active: number;
};

type ItemRow = {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  min_stock: number;
  spec: string;
  active: number;
};

type DocumentRow = {
  id: number;
  project_id: number;
  warehouse_id: number;
  to_warehouse_id: number | null;
  doc_type: DocType;
  doc_no: string;
  doc_date: string;
  doc_time: string;
  ref_no: string;
  party: string;
  purpose: string;
  note: string;
  status: string;
  recorded_by: string;
  attachment_name: string;
  attachment_path: string;
  extra_name: string;
  extra_path: string;
  warehouse_name: string;
  to_warehouse_name: string;
  item_count: number;
};

function isUnique(error: unknown) {
  if (!(error instanceof Error)) return false;
  const code = "code" in error ? String((error as { code?: string }).code) : "";
  return code.includes("UNIQUE") || error.message.includes("UNIQUE");
}

function withTx<T>(fn: () => T): T {
  return getDb().transaction(fn).immediate();
}

function mapProject(row: ProjectRow): Project {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    client: row.client,
    location: row.location,
    status: row.status === "closed" ? "closed" : "active",
    createdAt: row.created_at,
  };
}

function mapWarehouse(row: WarehouseRow): Warehouse {
  return {
    id: row.id,
    projectId: row.project_id,
    code: row.code,
    name: row.name,
    area: row.area,
    pic: row.pic,
    active: Boolean(row.active),
  };
}

function mapItem(row: ItemRow, stockQty: number | null): Item {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    unit: row.unit,
    minStock: row.min_stock,
    spec: row.spec,
    active: Boolean(row.active),
    stockQty,
    balances: [],
  };
}

function projectInput(body: Record<string, unknown>) {
  return {
    code: codeValue(body.code, "Kode proyek"),
    name: text(body, "name", "Nama proyek", { required: true, max: 160 }),
    client: text(body, "client", "Pemberi kerja", { max: 160 }),
    location: text(body, "location", "Lokasi", { max: 160 }),
    status: body.status === "closed" ? "closed" : "active",
  };
}

function warehouseInput(body: Record<string, unknown>) {
  return {
    code: codeValue(body.code, "Kode gudang"),
    name: text(body, "name", "Nama gudang", { required: true, max: 160 }),
    area: text(body, "area", "Area", { max: 160 }),
    pic: text(body, "pic", "Penanggung jawab", { max: 80 }),
    active: flag(body.active, true),
  };
}

function itemInput(body: Record<string, unknown>, code: string) {
  const rawMin = body.minStock;
  const min = rawMin == null || rawMin === "" ? 0 : Number(String(rawMin).replace(",", "."));
  if (!Number.isFinite(min) || min < 0) throw new WarehouseError("Stok minimum tidak valid");
  return {
    code: codeValue(code, "Kode barang"),
    name: text(body, "name", "Nama barang", { required: true, max: 160 }),
    category: text(body, "category", "Kategori", { required: true, max: 80 }),
    unit: text(body, "unit", "Satuan", { required: true, max: 40 }),
    minStock: roundQty(min),
    spec: text(body, "spec", "Spesifikasi", { max: 160 }),
    active: flag(body.active, true),
  };
}

export function getSite() {
  const row = getDb()
    .prepare(`SELECT w.id AS warehouseId, w.project_id AS projectId
      FROM warehouses w
      JOIN projects p ON p.id = w.project_id
      ORDER BY w.id
      LIMIT 1`)
    .get() as { warehouseId: number; projectId: number } | undefined;
  if (!row) throw new WarehouseError("Data gudang belum siap", 500);
  return row;
}

function requireProject(db: DB, projectId: number) {
  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId) as ProjectRow | undefined;
  if (!row) throw new WarehouseError("Proyek tidak ditemukan", 404);
  return row;
}

function requireOpenProject(db: DB, projectId: number) {
  const project = requireProject(db, projectId);
  if (project.status !== "active") {
    throw new WarehouseError("Proyek sudah ditutup. Pencatatan baru dimatikan.");
  }
  return project;
}

function requireActiveWarehouse(db: DB, warehouseId: number, projectId: number) {
  const row = db.prepare("SELECT * FROM warehouses WHERE id = ?").get(warehouseId) as WarehouseRow | undefined;
  if (!row || row.project_id !== projectId) throw new WarehouseError("Gudang tidak ada di proyek ini");
  if (!row.active) throw new WarehouseError(`${row.name} tidak aktif`);
  return row;
}

function stockMap(db: DB, warehouseId: number) {
  const rows = db
    .prepare(`SELECT m.item_id AS itemId, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      WHERE m.warehouse_id = ?
      GROUP BY m.item_id`)
    .all(warehouseId) as { itemId: number; qty: number }[];
  return new Map(rows.map((row) => [row.itemId, row.qty]));
}

export function listProjects() {
  const rows = getDb()
    .prepare("SELECT * FROM projects ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, name")
    .all() as ProjectRow[];
  return rows.map(mapProject);
}

export function createProject(body: Record<string, unknown>) {
  const input = projectInput(body);
  const db = getDb();
  try {
    const info = db
      .prepare(
        "INSERT INTO projects (code, name, client, location, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(input.code, input.name, input.client, input.location, input.status, new Date().toISOString());
    return { project: mapProject(requireProject(db, Number(info.lastInsertRowid))) };
  } catch (error) {
    if (isUnique(error)) throw new WarehouseError("Kode proyek sudah dipakai");
    throw error;
  }
}

export function updateProject(rawId: unknown, body: Record<string, unknown>) {
  const id = numId(rawId, "Proyek");
  const input = projectInput(body);
  const db = getDb();
  requireProject(db, id);
  try {
    db.prepare("UPDATE projects SET code = ?, name = ?, client = ?, location = ?, status = ? WHERE id = ?").run(
      input.code,
      input.name,
      input.client,
      input.location,
      input.status,
      id,
    );
  } catch (error) {
    if (isUnique(error)) throw new WarehouseError("Kode proyek sudah dipakai");
    throw error;
  }
  return { project: mapProject(requireProject(db, id)) };
}

export function listWarehouses(projectId: number) {
  const db = getDb();
  requireProject(db, projectId);
  const rows = db
    .prepare("SELECT * FROM warehouses WHERE project_id = ? ORDER BY active DESC, code")
    .all(projectId) as WarehouseRow[];
  return rows.map(mapWarehouse);
}

export function createWarehouse(body: Record<string, unknown>) {
  const projectId = numId(body.projectId, "Proyek");
  const input = warehouseInput(body);
  const db = getDb();
  requireProject(db, projectId);
  try {
    const info = db
      .prepare(
        "INSERT INTO warehouses (project_id, code, name, area, pic, active) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(projectId, input.code, input.name, input.area, input.pic, input.active ? 1 : 0);
    const row = db.prepare("SELECT * FROM warehouses WHERE id = ?").get(Number(info.lastInsertRowid)) as WarehouseRow;
    return { warehouse: mapWarehouse(row) };
  } catch (error) {
    if (isUnique(error)) throw new WarehouseError("Kode gudang sudah dipakai di proyek ini");
    throw error;
  }
}

export function updateWarehouse(rawId: unknown, body: Record<string, unknown>) {
  const id = numId(rawId, "Gudang");
  const input = warehouseInput(body);
  const db = getDb();
  const current = db.prepare("SELECT * FROM warehouses WHERE id = ?").get(id) as WarehouseRow | undefined;
  if (!current) throw new WarehouseError("Gudang tidak ditemukan", 404);
  try {
    db.prepare("UPDATE warehouses SET code = ?, name = ?, area = ?, pic = ?, active = ? WHERE id = ?").run(
      input.code,
      input.name,
      input.area,
      input.pic,
      input.active ? 1 : 0,
      id,
    );
  } catch (error) {
    if (isUnique(error)) throw new WarehouseError("Kode gudang sudah dipakai di proyek ini");
    throw error;
  }
  const row = db.prepare("SELECT * FROM warehouses WHERE id = ?").get(id) as WarehouseRow;
  return { warehouse: mapWarehouse(row) };
}

export function listItems(projectId: number | null = null) {
  const db = getDb();
  const siteId = projectId ?? getSite().projectId;
  if (siteId) requireProject(db, siteId);
  projectId = siteId;
  const rows = db.prepare("SELECT * FROM items ORDER BY category, code").all() as ItemRow[];
  const stock = new Map<number, { unit: string; qty: number }[]>();
  if (projectId) {
    const sums = db
      .prepare(`SELECT m.item_id AS item_id, COALESCE(NULLIF(m.unit, ''), i.unit) AS unit, COALESCE(SUM(m.qty), 0) AS qty
        FROM movements m
        JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
        JOIN warehouses w ON w.id = m.warehouse_id
        JOIN items i ON i.id = m.item_id
        WHERE w.project_id = ?
        GROUP BY m.item_id, COALESCE(NULLIF(m.unit, ''), i.unit)`)
      .all(projectId) as { item_id: number; unit: string; qty: number }[];
    for (const row of sums) {
      const list = stock.get(row.item_id) ?? [];
      list.push({ unit: row.unit, qty: row.qty });
      stock.set(row.item_id, list);
    }
  }
  return rows.map((row) => {
    const balances = stock.get(row.id) ?? [];
    const own = balances.find((entry) => entry.unit === row.unit);
    return { ...mapItem(row, projectId ? (own?.qty ?? 0) : null), balances };
  });
}

export function createItem(body: Record<string, unknown>) {
  const db = getDb();
  const requested = typeof body.code === "string" ? body.code.trim() : body.code == null ? "" : String(body.code).trim();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taken = (db.prepare("SELECT code FROM items").all() as { code: string }[]).map((row) => row.code);
    const input = itemInput(body, requested || suggestItemCode(String(body.name ?? ""), taken));
    try {
      const info = db
        .prepare(
          "INSERT INTO items (code, name, category, unit, min_stock, spec, active) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .run(input.code, input.name, input.category, input.unit, input.minStock, input.spec, input.active ? 1 : 0);
      const row = db.prepare("SELECT * FROM items WHERE id = ?").get(Number(info.lastInsertRowid)) as ItemRow;
      return { item: mapItem(row, null) };
    } catch (error) {
      if (isUnique(error) && !requested && attempt < 4) continue;
      if (isUnique(error)) throw new WarehouseError("Kode barang sudah dipakai");
      throw error;
    }
  }
  throw new WarehouseError("Kode barang sudah dipakai");
}

export function updateItem(rawId: unknown, body: Record<string, unknown>) {
  const id = numId(rawId, "Barang");
  const input = itemInput(body, typeof body.code === "string" ? body.code : String(body.code ?? ""));
  const db = getDb();
  const current = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as ItemRow | undefined;
  if (!current) throw new WarehouseError("Barang tidak ditemukan", 404);
  try {
    db.prepare(
      "UPDATE items SET code = ?, name = ?, category = ?, unit = ?, min_stock = ?, spec = ?, active = ? WHERE id = ?",
    ).run(input.code, input.name, input.category, input.unit, input.minStock, input.spec, input.active ? 1 : 0, id);
  } catch (error) {
    if (isUnique(error)) throw new WarehouseError("Kode barang sudah dipakai");
    throw error;
  }
  const row = db.prepare("SELECT * FROM items WHERE id = ?").get(id) as ItemRow;
  return { item: mapItem(row, null) };
}

const DOCUMENT_SQL = `SELECT d.id, d.project_id, d.warehouse_id, d.to_warehouse_id, d.doc_type, d.doc_no,
    d.doc_date, d.doc_time, d.ref_no, d.party, d.purpose, d.note, d.status, d.recorded_by,
    d.attachment_name, d.attachment_path, d.extra_name, d.extra_path,
    w.name AS warehouse_name, COALESCE(tw.name, '') AS to_warehouse_name,
    COALESCE(a.item_count, 0) AS item_count
  FROM documents d
  JOIN warehouses w ON w.id = d.warehouse_id
  LEFT JOIN warehouses tw ON tw.id = d.to_warehouse_id
  LEFT JOIN (
    SELECT document_id, COUNT(DISTINCT item_id) AS item_count
    FROM movements
    GROUP BY document_id
  ) a ON a.document_id = d.id`;

function mapDocument(row: DocumentRow): DocumentListItem {
  return {
    id: row.id,
    docNo: row.doc_no,
    docDate: row.doc_date,
    docTime: row.doc_time,
    docType: row.doc_type,
    refNo: row.ref_no,
    party: row.party,
    purpose: row.purpose,
    note: row.note,
    status: row.status === "draft" ? "draft" : "posted",
    recordedBy: row.recorded_by,
    attachmentName: row.attachment_name,
    hasAttachment: Boolean(row.attachment_path),
    extraName: row.extra_name,
    hasExtra: Boolean(row.extra_path),
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name,
    toWarehouseId: row.to_warehouse_id,
    toWarehouseName: row.to_warehouse_name,
    itemCount: row.item_count,
  };
}

export function listDocuments(projectId: number, docType: DocType) {
  const db = getDb();
  requireProject(db, projectId);
  const rows = db
    .prepare(`${DOCUMENT_SQL} WHERE d.project_id = ? AND d.doc_type = ? ORDER BY d.doc_date DESC, d.id DESC LIMIT 200`)
    .all(projectId, docType) as DocumentRow[];
  return rows.map(mapDocument);
}

export function getDocument(rawId: unknown): DocumentDetail {
  const id = numId(rawId, "Dokumen");
  const db = getDb();
  const row = db.prepare(`${DOCUMENT_SQL} WHERE d.id = ?`).get(id) as DocumentRow | undefined;
  if (!row) throw new WarehouseError("Dokumen tidak ditemukan", 404);
  const lines = db
    .prepare(`SELECT m.item_id AS itemId, i.code AS code, i.name AS name,
        COALESCE(NULLIF(m.unit, ''), i.unit) AS unit,
        m.qty AS qty, m.note AS note, w.name AS warehouseName
      FROM movements m
      JOIN items i ON i.id = m.item_id
      JOIN warehouses w ON w.id = m.warehouse_id
      WHERE m.document_id = ?
      ORDER BY i.code, m.id`)
    .all(id) as DocumentDetail["lines"];
  const visible = row.doc_type === "TRANSFER" ? lines.filter((line) => line.qty > 0) : lines.map((line) => ({
    ...line,
    qty: Math.abs(line.qty),
  }));
  return { ...mapDocument(row), lines: visible };
}

export function listSiteDocuments(docType: DocType) {
  return listDocuments(getSite().projectId, docType);
}

export function stockRows() {
  const site = getSite();
  return getDb()
    .prepare(`SELECT i.id AS itemId, i.code AS code, i.name AS name,
        COALESCE(NULLIF(m.unit, ''), i.unit) AS unit,
        i.category AS category, i.min_stock AS minStock, ROUND(SUM(m.qty), 3) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN items i ON i.id = m.item_id
      WHERE m.warehouse_id = ?
      GROUP BY i.id, COALESCE(NULLIF(m.unit, ''), i.unit)
      ORDER BY i.name, unit`)
    .all(site.warehouseId) as {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    category: string;
    minStock: number;
    qty: number;
  }[];
}

export function createMovement(
  body: Record<string, unknown>,
  proof?: { name: string; bytes: Buffer },
  extra?: { name: string; bytes: Buffer },
) {
  const docType = body.docType;
  if (docType !== "IN" && docType !== "OUT") {
    throw new WarehouseError("Jenis dokumen tidak valid");
  }
  const site = getSite();
  const projectId = site.projectId;
  const warehouseId = site.warehouseId;
  const toWarehouseId = null;
  const docDate = dateValue(body.docDate);
  const docTime = docType === "OUT" ? timeValue(body.docTime) : "";
  const lines = lineValues(body.lines);
  const recordedBy = text(body, "recordedBy", "Petugas", { max: 80 });
  const refNo = text(body, "refNo", "No. referensi", { max: 80 });
  const party = text(body, "party", "Nama yang mengambil", { required: docType === "OUT", max: 160 });
  const purpose = text(body, "purpose", "Keperluan", { max: 200 });
  const note = text(body, "note", "Catatan", { max: 500 });
  if (!proof || proof.bytes.length === 0) {
    throw new WarehouseError(docType === "OUT" ? "Foto yang mengambil wajib diisi" : "Foto surat jalan wajib diisi");
  }
  const stored = saveProof(proof.name, proof.bytes, true);
  const extraStored = docType === "IN" && extra && extra.bytes.length > 0 ? saveProof(extra.name, extra.bytes, true) : null;

  try {
    return withTx(() => {
    const db = getDb();
    requireOpenProject(db, projectId);
    requireActiveWarehouse(db, warehouseId, projectId);
    const itemStmt = db.prepare("SELECT * FROM items WHERE id = ?");
    const items = new Map<number, ItemRow>();
    for (const line of lines) {
      const item = itemStmt.get(line.itemId) as ItemRow | undefined;
      if (!item) throw new WarehouseError("Ada barang yang tidak ditemukan");
      if (!item.active) throw new WarehouseError(`${item.name} sudah nonaktif`);
      items.set(item.id, item);
    }
    const resolved = lines.map((line) => {
      const item = items.get(line.itemId)!;
      const unit = isCable(item) ? cableUnit(line.unit || item.unit) : item.unit;
      return { ...line, unit };
    });
    const seen = new Set<string>();
    for (const line of resolved) {
      const key = `${line.itemId}:${line.unit}`;
      if (seen.has(key)) throw new WarehouseError("Ada barang yang diisi dua kali. Gabungkan jumlahnya.");
      seen.add(key);
    }
    if (docType !== "IN") {
      const stock = stockUnitMap(db, warehouseId);
      for (const line of resolved) {
        const available = stock.get(`${line.itemId}|${line.unit}`) ?? 0;
        if (roundQty(line.qty - available) > 0) {
          const item = items.get(line.itemId)!;
          throw new WarehouseError(`Stok ${item.name} tinggal ${formatQty(available)} ${unitLabelSafe(line.unit)}.`);
        }
      }
    }
    const docNo = nextDocNo(db, docType, docDate);
    const info = db
      .prepare(`INSERT INTO documents (
        project_id, warehouse_id, to_warehouse_id, doc_type, doc_no, doc_date, doc_time,
        ref_no, party, purpose, note, status, recorded_by, attachment_name, attachment_path,
        extra_name, extra_path, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, ?, ?, ?, ?)`)
      .run(
        projectId,
        warehouseId,
        toWarehouseId,
        docType,
        docNo,
        docDate,
        docTime,
        refNo,
        party,
        purpose,
        note,
        recordedBy,
        stored.label,
        stored.path,
        extraStored?.label ?? "",
        extraStored?.path ?? "",
        new Date().toISOString(),
      );
    const documentId = Number(info.lastInsertRowid);
    const insert = db.prepare(
      "INSERT INTO movements (document_id, warehouse_id, item_id, qty, unit, note) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const line of resolved) {
      const qty = docType === "OUT" ? -line.qty : line.qty;
      if (docType === "IN" || docType === "OUT") insert.run(documentId, warehouseId, line.itemId, qty, line.unit, line.note);
    }
    return { document: { id: documentId, docNo } };
    });
  } catch (error) {
    deleteProof(stored.path);
    if (extraStored) deleteProof(extraStored.path);
    throw error;
  }
}

function unitLabelSafe(unit: string) {
  return unit === "m" ? "Meter" : unit;
}

export function updateMovement(
  rawId: unknown,
  body: Record<string, unknown>,
  proof?: { name: string; bytes: Buffer },
  extra?: { name: string; bytes: Buffer },
  clearExtra = false,
) {
  const id = numId(rawId, "Dokumen");
  const db = getDb();
  const site = getSite();
  const current = db
    .prepare("SELECT * FROM documents WHERE id = ? AND project_id = ? AND warehouse_id = ?")
    .get(id, site.projectId, site.warehouseId) as
    | {
        id: number;
        doc_type: string;
        doc_no: string;
        attachment_path: string;
        extra_path: string;
      }
    | undefined;
  if (!current) throw new WarehouseError("Dokumen tidak ditemukan", 404);
  if (current.doc_type !== "IN" && current.doc_type !== "OUT") {
    throw new WarehouseError("Catatan ini tidak bisa diubah");
  }
  const docType = current.doc_type;
  const docDate = dateValue(body.docDate);
  const docTime = docType === "OUT" ? timeValue(body.docTime) : "";
  const party = text(body, "party", "Nama yang mengambil", { required: docType === "OUT", max: 160 });
  const lines = lineValues(body.lines);
  const stored = proof && proof.bytes.length > 0 ? saveProof(proof.name, proof.bytes, true) : null;
  const extraStored = docType === "IN" && extra && extra.bytes.length > 0 ? saveProof(extra.name, extra.bytes, true) : null;

  let saved: { document: { id: number; docNo: string } };
  try {
    saved = withTx(() => {
      const fresh = getDb();
      const oldRows = fresh
        .prepare(`SELECT m.item_id AS itemId, m.qty AS qty, COALESCE(NULLIF(m.unit, ''), i.unit) AS unit, i.name AS name
          FROM movements m JOIN items i ON i.id = m.item_id WHERE m.document_id = ?`)
        .all(id) as { itemId: number; qty: number; unit: string; name: string }[];
      const oldIds = new Set(oldRows.map((row) => row.itemId));
      const itemStmt = fresh.prepare("SELECT * FROM items WHERE id = ?");
      const items = new Map<number, ItemRow>();
      for (const line of lines) {
        const item = itemStmt.get(line.itemId) as ItemRow | undefined;
        if (!item) throw new WarehouseError("Ada barang yang tidak ditemukan");
        if (!item.active && !oldIds.has(item.id)) throw new WarehouseError(`${item.name} sudah nonaktif`);
        items.set(item.id, item);
      }
      const resolved = lines.map((line) => {
        const item = items.get(line.itemId)!;
        const unit = isCable(item) ? cableUnit(line.unit || item.unit) : item.unit;
        return { ...line, unit, name: item.name };
      });
      const seen = new Set<string>();
      for (const line of resolved) {
        const key = `${line.itemId}:${line.unit}`;
        if (seen.has(key)) throw new WarehouseError("Ada barang yang diisi dua kali. Gabungkan jumlahnya.");
        seen.add(key);
      }
      const oldQty = new Map<string, number>();
      for (const row of oldRows) {
        const key = `${row.itemId}|${row.unit}`;
        oldQty.set(key, roundQty((oldQty.get(key) ?? 0) + row.qty));
      }
      const nextQty = new Map<string, number>();
      for (const line of resolved) {
        const key = `${line.itemId}|${line.unit}`;
        const signed = docType === "OUT" ? -line.qty : line.qty;
        nextQty.set(key, roundQty((nextQty.get(key) ?? 0) + signed));
      }
      const names = new Map<string, { name: string; unit: string }>();
      for (const row of oldRows) names.set(`${row.itemId}|${row.unit}`, { name: row.name, unit: row.unit });
      for (const line of resolved) names.set(`${line.itemId}|${line.unit}`, { name: line.name, unit: line.unit });
      const stock = stockUnitMap(fresh, site.warehouseId);
      for (const key of new Set([...oldQty.keys(), ...nextQty.keys()])) {
        const after = roundQty((stock.get(key) ?? 0) - (oldQty.get(key) ?? 0) + (nextQty.get(key) ?? 0));
        if (after < 0) {
          const item = names.get(key);
          throw new WarehouseError(
            `Perubahan ini membuat stok ${item?.name ?? "barang"} jadi ${formatQty(after)} ${unitLabelSafe(item?.unit ?? "")}.`,
          );
        }
      }
      const nextAttachmentName = stored ? stored.label : undefined;
      const nextAttachmentPath = stored ? stored.path : undefined;
      const dropExtra = docType === "IN" && (Boolean(extraStored) || clearExtra);
      fresh
        .prepare(`UPDATE documents SET doc_date = ?, doc_time = ?, party = ?,
          attachment_name = COALESCE(?, attachment_name),
          attachment_path = COALESCE(?, attachment_path),
          extra_name = CASE WHEN ? THEN ? ELSE extra_name END,
          extra_path = CASE WHEN ? THEN ? ELSE extra_path END
          WHERE id = ?`)
        .run(
          docDate,
          docTime,
          party,
          nextAttachmentName ?? null,
          nextAttachmentPath ?? null,
          dropExtra ? 1 : 0,
          extraStored?.label ?? "",
          dropExtra ? 1 : 0,
          extraStored?.path ?? "",
          id,
        );
      fresh.prepare("DELETE FROM movements WHERE document_id = ?").run(id);
      const insert = fresh.prepare(
        "INSERT INTO movements (document_id, warehouse_id, item_id, qty, unit, note) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const line of resolved) {
        const qty = docType === "OUT" ? -line.qty : line.qty;
        insert.run(id, site.warehouseId, line.itemId, qty, line.unit, line.note);
      }
      return { document: { id, docNo: current.doc_no } };
    });
  } catch (error) {
    if (stored) deleteProof(stored.path);
    if (extraStored) deleteProof(extraStored.path);
    throw error;
  }
  if (stored && current.attachment_path && current.attachment_path !== stored.path) deleteProof(current.attachment_path);
  if (extraStored && current.extra_path && current.extra_path !== extraStored.path) deleteProof(current.extra_path);
  if (!extraStored && clearExtra && current.extra_path) deleteProof(current.extra_path);
  return saved;
}

function stockUnitMap(db: DB, warehouseId: number) {
  const rows = db
    .prepare(`SELECT m.item_id AS itemId, COALESCE(NULLIF(m.unit, ''), i.unit) AS unit, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN items i ON i.id = m.item_id
      WHERE m.warehouse_id = ?
      GROUP BY m.item_id, COALESCE(NULLIF(m.unit, ''), i.unit)`)
    .all(warehouseId) as { itemId: number; unit: string; qty: number }[];
  return new Map(rows.map((row) => [`${row.itemId}|${row.unit}`, row.qty]));
}

export function documentProof(rawId: unknown, kind: "proof" | "extra" = "proof") {
  const id = numId(rawId, "Dokumen");
  const row = getDb()
    .prepare("SELECT attachment_name, attachment_path, extra_name, extra_path FROM documents WHERE id = ?")
    .get(id) as
    | { attachment_name: string; attachment_path: string; extra_name: string; extra_path: string }
    | undefined;
  const name = kind === "extra" ? row?.extra_name : row?.attachment_name;
  const stored = kind === "extra" ? row?.extra_path : row?.attachment_path;
  if (!stored) throw new WarehouseError(kind === "extra" ? "Foto tambahan tidak ditemukan" : "Foto tidak ditemukan", 404);
  const file = loadProof(stored);
  return { name: name || "foto", type: file.type, bytes: file.bytes };
}

function mapOpnameList(row: {
  id: number;
  doc_no: string;
  doc_date: string;
  status: string;
  note: string;
  recorded_by: string;
  warehouse_id: number;
  warehouse_name: string;
  total: number;
  counted: number | null;
}): OpnameListItem {
  return {
    id: row.id,
    docNo: row.doc_no,
    docDate: row.doc_date,
    status: row.status === "draft" ? "draft" : "posted",
    note: row.note,
    recordedBy: row.recorded_by,
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name,
    counted: Number(row.counted ?? 0),
    total: Number(row.total ?? 0),
  };
}

export function listOpnames(projectId: number) {
  const db = getDb();
  requireProject(db, projectId);
  const rows = db
    .prepare(`SELECT d.id, d.doc_no, d.doc_date, d.status, d.note, d.recorded_by,
        w.id AS warehouse_id, w.name AS warehouse_name,
        COUNT(l.id) AS total,
        COALESCE(SUM(CASE WHEN l.physical_qty IS NOT NULL THEN 1 ELSE 0 END), 0) AS counted
      FROM documents d
      JOIN warehouses w ON w.id = d.warehouse_id
      LEFT JOIN opname_lines l ON l.document_id = d.id
      WHERE d.project_id = ? AND d.doc_type = 'OPNAME'
      GROUP BY d.id
      ORDER BY d.doc_date DESC, d.id DESC`)
    .all(projectId) as Parameters<typeof mapOpnameList>[0][];
  return rows.map(mapOpnameList);
}

function loadOpname(db: DB, rawId: unknown): OpnameDetail {
  const id = numId(rawId, "Opname");
  const doc = db
    .prepare(`SELECT d.*, w.name AS warehouse_name
      FROM documents d
      JOIN warehouses w ON w.id = d.warehouse_id
      WHERE d.id = ?`)
    .get(id) as
    | {
        id: number;
        project_id: number;
        warehouse_id: number;
        doc_type: string;
        doc_no: string;
        doc_date: string;
        note: string;
        status: string;
        recorded_by: string;
        warehouse_name: string;
      }
    | undefined;
  if (!doc || doc.doc_type !== "OPNAME") throw new WarehouseError("Opname tidak ditemukan", 404);
  const stock = stockMap(db, doc.warehouse_id);
  const lines = db
    .prepare(`SELECT l.item_id, l.system_qty, l.physical_qty, l.note, i.code, i.name, i.unit, i.category
      FROM opname_lines l
      JOIN items i ON i.id = l.item_id
      WHERE l.document_id = ?
      ORDER BY i.code`)
    .all(id) as {
    item_id: number;
    system_qty: number;
    physical_qty: number | null;
    note: string;
    code: string;
    name: string;
    unit: string;
    category: string;
  }[];
  const posted = doc.status === "posted";
  return {
    id: doc.id,
    docNo: doc.doc_no,
    docDate: doc.doc_date,
    status: posted ? "posted" : "draft",
    note: doc.note,
    recordedBy: doc.recorded_by,
    projectId: doc.project_id,
    warehouseId: doc.warehouse_id,
    warehouseName: doc.warehouse_name,
    lines: lines.map((line) => {
      const systemQty = roundQty(posted ? line.system_qty : (stock.get(line.item_id) ?? 0));
      const physicalQty = line.physical_qty == null ? null : roundQty(line.physical_qty);
      return {
        itemId: line.item_id,
        code: line.code,
        name: line.name,
        unit: line.unit,
        category: line.category,
        systemQty,
        physicalQty,
        variance: physicalQty == null ? null : roundQty(physicalQty - systemQty),
        note: line.note,
      };
    }),
  };
}

export function getOpname(rawId: unknown) {
  return loadOpname(getDb(), rawId);
}

function requireDraftOpname(db: DB, id: number) {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as
    | { id: number; project_id: number; warehouse_id: number; doc_type: string; status: string }
    | undefined;
  if (!doc || doc.doc_type !== "OPNAME") throw new WarehouseError("Opname tidak ditemukan", 404);
  if (doc.status !== "draft") throw new WarehouseError("Opname sudah diposting");
  return doc;
}

export function createOpname(body: Record<string, unknown>) {
  const projectId = numId(body.projectId, "Proyek");
  const warehouseId = numId(body.warehouseId, "Gudang");
  const docDate = dateValue(body.docDate);
  const note = text(body, "note", "Catatan", { max: 500 });
  const recordedBy = text(body, "recordedBy", "Petugas", { required: true, max: 80 });
  return withTx(() => {
    const db = getDb();
    requireOpenProject(db, projectId);
    requireActiveWarehouse(db, warehouseId, projectId);
    const docNo = nextDocNo(db, "OPNAME", docDate);
    const info = db
      .prepare(`INSERT INTO documents (
        project_id, warehouse_id, to_warehouse_id, doc_type, doc_no, doc_date,
        ref_no, party, purpose, note, status, recorded_by, created_at
      ) VALUES (?, ?, NULL, 'OPNAME', ?, ?, '', '', '', ?, 'draft', ?, ?)`)
      .run(projectId, warehouseId, docNo, docDate, note, recordedBy, new Date().toISOString());
    const id = Number(info.lastInsertRowid);
    const stocks = db
      .prepare(`SELECT item_id AS itemId, SUM(qty) AS qty
        FROM movements m
        JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
        WHERE m.warehouse_id = ?
        GROUP BY item_id
        HAVING ABS(SUM(qty)) > 0.0001`)
      .all(warehouseId) as { itemId: number; qty: number }[];
    const insert = db.prepare(
      "INSERT INTO opname_lines (document_id, item_id, system_qty, physical_qty, note) VALUES (?, ?, ?, NULL, '')",
    );
    for (const row of stocks) insert.run(id, row.itemId, roundQty(row.qty));
    return { opname: { id, docNo } };
  });
}

export function patchOpname(rawId: unknown, body: Record<string, unknown>) {
  const id = numId(rawId, "Opname");
  return withTx(() => {
    const db = getDb();
    const doc = requireDraftOpname(db, id);
    if ("addItemId" in body) {
      const itemId = numId(body.addItemId, "Barang");
      const item = db.prepare("SELECT * FROM items WHERE id = ?").get(itemId) as ItemRow | undefined;
      if (!item) throw new WarehouseError("Barang tidak ditemukan", 404);
      if (!item.active) throw new WarehouseError(`${item.name} sudah nonaktif`);
      const exists = db
        .prepare("SELECT id FROM opname_lines WHERE document_id = ? AND item_id = ?")
        .get(id, itemId);
      if (exists) throw new WarehouseError("Barang sudah ada di lembar opname");
      const system = roundQty(stockMap(db, doc.warehouse_id).get(itemId) ?? 0);
      db.prepare(
        "INSERT INTO opname_lines (document_id, item_id, system_qty, physical_qty, note) VALUES (?, ?, ?, NULL, '')",
      ).run(id, itemId, system);
    } else if ("removeItemId" in body) {
      const itemId = numId(body.removeItemId, "Barang");
      const info = db.prepare("DELETE FROM opname_lines WHERE document_id = ? AND item_id = ?").run(id, itemId);
      if (info.changes === 0) throw new WarehouseError("Barang tidak ada di lembar opname");
    } else if ("lines" in body) {
      const edits = opnameEdits(body.lines);
      const update = db.prepare(
        "UPDATE opname_lines SET physical_qty = ?, note = ? WHERE document_id = ? AND item_id = ?",
      );
      for (const edit of edits) {
        const info = update.run(edit.physicalQty, edit.note, id, edit.itemId);
        if (info.changes === 0) throw new WarehouseError("Ada barang yang tidak ada di lembar opname");
      }
    } else {
      throw new WarehouseError("Perubahan tidak dikenali");
    }
    return { opname: loadOpname(db, id) };
  });
}

export function postOpname(rawId: unknown, body: Record<string, unknown>) {
  const id = numId(rawId, "Opname");
  const edits = opnameEdits(body.lines);
  return withTx(() => {
    const db = getDb();
    const doc = requireDraftOpname(db, id);
    requireOpenProject(db, doc.project_id);
    const update = db.prepare(
      "UPDATE opname_lines SET physical_qty = ?, note = ? WHERE document_id = ? AND item_id = ?",
    );
    for (const edit of edits) {
      const info = update.run(edit.physicalQty, edit.note, id, edit.itemId);
      if (info.changes === 0) throw new WarehouseError("Ada barang yang tidak ada di lembar opname");
    }
    const lines = db
      .prepare("SELECT item_id, physical_qty, note FROM opname_lines WHERE document_id = ?")
      .all(id) as { item_id: number; physical_qty: number | null; note: string }[];
    if (lines.length === 0) throw new WarehouseError("Lembar opname masih kosong");
    const pending = lines.filter((line) => line.physical_qty == null).length;
    if (pending > 0) throw new WarehouseError(`Masih ada ${pending} barang yang belum dihitung`);
    const stock = stockMap(db, doc.warehouse_id);
    const insert = db.prepare(
      "INSERT INTO movements (document_id, warehouse_id, item_id, qty, note) VALUES (?, ?, ?, ?, ?)",
    );
    const saveSystem = db.prepare(
      "UPDATE opname_lines SET system_qty = ? WHERE document_id = ? AND item_id = ?",
    );
    let adjustments = 0;
    for (const line of lines) {
      const system = roundQty(stock.get(line.item_id) ?? 0);
      const variance = roundQty((line.physical_qty as number) - system);
      saveSystem.run(system, id, line.item_id);
      if (Math.abs(variance) > 0.0005) {
        insert.run(id, doc.warehouse_id, line.item_id, variance, line.note);
        adjustments += 1;
      }
    }
    db.prepare("UPDATE documents SET status = 'posted' WHERE id = ?").run(id);
    return { adjustments, opname: loadOpname(db, id) };
  });
}

export function deleteOpname(rawId: unknown) {
  const id = numId(rawId, "Opname");
  return withTx(() => {
    const db = getDb();
    requireDraftOpname(db, id);
    db.prepare("DELETE FROM movements WHERE document_id = ?").run(id);
    db.prepare("DELETE FROM opname_lines WHERE document_id = ?").run(id);
    db.prepare("DELETE FROM documents WHERE id = ?").run(id);
    return { ok: true };
  });
}

export function stockByWarehouse(warehouseId: number): Balance[] {
  const db = getDb();
  const warehouse = db.prepare("SELECT id FROM warehouses WHERE id = ?").get(warehouseId);
  if (!warehouse) throw new WarehouseError("Gudang tidak ditemukan", 404);
  return db
    .prepare(`SELECT i.id AS itemId, i.code AS code, i.name AS name, i.category AS category,
        COALESCE(NULLIF(m.unit, ''), i.unit) AS unit, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN items i ON i.id = m.item_id
      WHERE m.warehouse_id = ?
      GROUP BY i.id, COALESCE(NULLIF(m.unit, ''), i.unit)
      HAVING SUM(m.qty) > 0.0001
      ORDER BY i.code`)
    .all(warehouseId) as Balance[];
}

export function stockReport(projectId: number) {
  const db = getDb();
  requireProject(db, projectId);
  const warehouseRows = db
    .prepare("SELECT id, code, name, active FROM warehouses WHERE project_id = ? ORDER BY code")
    .all(projectId) as { id: number; code: string; name: string; active: number }[];
  const cells = db
    .prepare(`SELECT w.id AS warehouse_id, i.id AS item_id, i.code AS code, i.name AS name,
        i.category AS category, i.unit AS unit, i.min_stock AS min_stock, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN warehouses w ON w.id = m.warehouse_id
      JOIN items i ON i.id = m.item_id
      WHERE w.project_id = ?
      GROUP BY w.id, i.id
      ORDER BY i.category, i.code`)
    .all(projectId) as {
    warehouse_id: number;
    item_id: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    min_stock: number;
    qty: number;
  }[];
  const used = new Set(warehouseRows.filter((row) => row.active).map((row) => row.id));
  for (const cell of cells) used.add(cell.warehouse_id);
  const rows = new Map<number, {
    itemId: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    minStock: number;
    balances: { warehouseId: number; qty: number }[];
  }>();
  for (const cell of cells) {
    const current = rows.get(cell.item_id) ?? {
      itemId: cell.item_id,
      code: cell.code,
      name: cell.name,
      category: cell.category,
      unit: cell.unit,
      minStock: cell.min_stock,
      balances: [],
    };
    current.balances.push({ warehouseId: cell.warehouse_id, qty: roundQty(cell.qty) });
    rows.set(cell.item_id, current);
  }
  return {
    warehouses: warehouseRows.filter((row) => used.has(row.id)).map(({ id, code, name }) => ({ id, code, name })),
    rows: [...rows.values()],
  };
}

export function stockCard(warehouseId: number, itemId: number): StockCard {
  const db = getDb();
  const warehouse = db.prepare("SELECT id, code, name FROM warehouses WHERE id = ?").get(warehouseId) as
    | { id: number; code: string; name: string }
    | undefined;
  const item = db.prepare("SELECT id, code, name, unit FROM items WHERE id = ?").get(itemId) as
    | { id: number; code: string; name: string; unit: string }
    | undefined;
  if (!warehouse) throw new WarehouseError("Gudang tidak ditemukan", 404);
  if (!item) throw new WarehouseError("Barang tidak ditemukan", 404);
  const movements = db
    .prepare(`SELECT m.id, m.qty, m.note, d.id AS doc_id, d.doc_no, d.doc_date, d.doc_type, d.party, d.purpose
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      WHERE m.warehouse_id = ? AND m.item_id = ?
      ORDER BY d.doc_date, m.id`)
    .all(warehouseId, itemId) as {
    id: number;
    qty: number;
    note: string;
    doc_id: number;
    doc_no: string;
    doc_date: string;
    doc_type: DocType;
    party: string;
    purpose: string;
  }[];
  let balance = 0;
  const entries = movements.map((row) => {
    balance = roundQty(balance + row.qty);
    return {
      id: row.id,
      docId: row.doc_id,
      docNo: row.doc_no,
      docDate: row.doc_date,
      docType: row.doc_type,
      qtyIn: row.qty > 0 ? roundQty(row.qty) : 0,
      qtyOut: row.qty < 0 ? roundQty(-row.qty) : 0,
      balance,
      detail: [row.note, row.purpose, row.party].filter(Boolean).join(" · "),
    };
  });
  return { item, warehouse, balance, entries };
}

export function getDashboard(projectId: number): DashboardData {
  const db = getDb();
  const project = mapProject(requireProject(db, projectId));
  const { monthKey } = jakartaParts();
  const warehouses = (
    db.prepare("SELECT COUNT(*) AS c FROM warehouses WHERE project_id = ? AND active = 1").get(projectId) as {
      c: number;
    }
  ).c;
  const sku = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM (
        SELECT m.item_id
        FROM movements m
        JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
        JOIN warehouses w ON w.id = m.warehouse_id
        WHERE w.project_id = ?
        GROUP BY m.item_id
        HAVING SUM(m.qty) > 0.0001
      ) s`)
      .get(projectId) as { c: number }
  ).c;
  const month = db
    .prepare(`SELECT
        COALESCE(SUM(CASE WHEN doc_type = 'IN' THEN 1 ELSE 0 END), 0) AS receipts,
        COALESCE(SUM(CASE WHEN doc_type = 'OUT' THEN 1 ELSE 0 END), 0) AS issues
      FROM documents
      WHERE project_id = ? AND status = 'posted' AND doc_date LIKE ?`)
    .get(projectId, `${monthKey}%`) as { receipts: number; issues: number };
  const lowStock = db
    .prepare(`SELECT i.code AS itemCode, i.name AS itemName, i.unit AS unit, i.min_stock AS minStock,
        w.name AS warehouseName, SUM(m.qty) AS qty
      FROM movements m
      JOIN documents d ON d.id = m.document_id AND d.status = 'posted'
      JOIN items i ON i.id = m.item_id
      JOIN warehouses w ON w.id = m.warehouse_id
      WHERE w.project_id = ? AND i.active = 1
      GROUP BY w.id, i.id
      HAVING SUM(m.qty) < i.min_stock
      ORDER BY (i.min_stock - SUM(m.qty)) DESC, i.name`)
    .all(projectId) as DashboardData["lowStock"];
  const recent = db
    .prepare(`SELECT d.id, d.doc_no AS docNo, d.doc_type AS docType, d.doc_date AS docDate,
        w.name AS warehouseName, d.party AS party, d.purpose AS purpose,
        COALESCE(a.item_count, 0) AS itemCount
      FROM documents d
      JOIN warehouses w ON w.id = d.warehouse_id
      LEFT JOIN (
        SELECT document_id, COUNT(DISTINCT item_id) AS item_count FROM movements GROUP BY document_id
      ) a ON a.document_id = d.id
      WHERE d.project_id = ? AND d.status = 'posted'
      ORDER BY d.doc_date DESC, d.id DESC
      LIMIT 8`)
    .all(projectId) as DashboardData["recent"];
  const openOpnames = listOpnames(projectId).filter((opname) => opname.status === "draft");
  return {
    project,
    monthLabel: formatMonth(monthKey),
    counts: {
      warehouses,
      sku,
      receipts: Number(month.receipts),
      issues: Number(month.issues),
      lowStock: lowStock.length,
      openOpname: openOpnames.length,
    },
    lowStock: lowStock.map((row) => ({ ...row, qty: roundQty(row.qty), minStock: roundQty(row.minStock) })),
    recent,
    openOpnames,
  };
}

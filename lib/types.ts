export type Project = {
  id: number;
  code: string;
  name: string;
  client: string;
  location: string;
  status: "active" | "closed";
  createdAt: string;
};

export type Warehouse = {
  id: number;
  projectId: number;
  code: string;
  name: string;
  area: string;
  pic: string;
  active: boolean;
};

export type Item = {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  spec: string;
  active: boolean;
  stockQty: number | null;
  balances: { unit: string; qty: number }[];
};

export type DocType = "IN" | "OUT" | "TRANSFER" | "OPNAME";

export type DocumentListItem = {
  id: number;
  docNo: string;
  docDate: string;
  docType: DocType;
  refNo: string;
  party: string;
  purpose: string;
  note: string;
  status: "draft" | "posted";
  recordedBy: string;
  attachmentName: string;
  hasAttachment: boolean;
  docTime: string;
  extraName: string;
  hasExtra: boolean;
  warehouseId: number;
  warehouseName: string;
  toWarehouseId: number | null;
  toWarehouseName: string;
  itemCount: number;
};

export type DocumentLine = {
  itemId: number;
  code: string;
  name: string;
  unit: string;
  qty: number;
  note: string;
  warehouseName: string;
};

export type DocumentDetail = DocumentListItem & {
  lines: DocumentLine[];
};

export type OpnameListItem = {
  id: number;
  docNo: string;
  docDate: string;
  status: "draft" | "posted";
  note: string;
  recordedBy: string;
  warehouseId: number;
  warehouseName: string;
  counted: number;
  total: number;
};

export type OpnameLine = {
  itemId: number;
  code: string;
  name: string;
  unit: string;
  category: string;
  systemQty: number;
  physicalQty: number | null;
  variance: number | null;
  note: string;
};

export type OpnameDetail = {
  id: number;
  docNo: string;
  docDate: string;
  status: "draft" | "posted";
  note: string;
  recordedBy: string;
  projectId: number;
  warehouseId: number;
  warehouseName: string;
  lines: OpnameLine[];
};

export type Balance = {
  itemId: number;
  code: string;
  name: string;
  unit: string;
  category: string;
  qty: number;
};

export type StockReport = {
  warehouses: { id: number; code: string; name: string }[];
  rows: {
    itemId: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    minStock: number;
    balances: { warehouseId: number; qty: number }[];
  }[];
};

export type StockCardEntry = {
  id: number;
  docId: number;
  docNo: string;
  docDate: string;
  docType: DocType;
  qtyIn: number;
  qtyOut: number;
  balance: number;
  detail: string;
};

export type StockCard = {
  item: { id: number; code: string; name: string; unit: string };
  warehouse: { id: number; code: string; name: string };
  balance: number;
  entries: StockCardEntry[];
};

export type RecentDocument = {
  id: number;
  docNo: string;
  docType: DocType;
  docDate: string;
  warehouseName: string;
  party: string;
  purpose: string;
  itemCount: number;
};

export type LowStock = {
  itemCode: string;
  itemName: string;
  unit: string;
  warehouseName: string;
  qty: number;
  minStock: number;
};

export type DashboardData = {
  project: Project;
  monthLabel: string;
  counts: {
    warehouses: number;
    sku: number;
    receipts: number;
    issues: number;
    lowStock: number;
    openOpname: number;
  };
  lowStock: LowStock[];
  recent: RecentDocument[];
  openOpnames: OpnameListItem[];
};

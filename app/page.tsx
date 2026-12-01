"use client";

import { useMemo, useState } from "react";
import { Badge, Banner, PageHeader } from "@/components/ui";
import { useFetch } from "@/lib/client";
import { formatQty, unitLabel } from "@/lib/format";

type StockRow = {
  itemId: number;
  code: string;
  name: string;
  unit: string;
  category: string;
  minStock: number;
  qty: number;
};

type SortKey = "name" | "unit" | "qty" | "status";

function stockLabel(row: StockRow) {
  if (Math.abs(row.qty) < 0.0005) return "Habis";
  if (row.qty <= row.minStock) return "Kurang";
  return "Aman";
}

function statusRank(row: StockRow) {
  const label = stockLabel(row);
  if (label === "Habis") return 0;
  if (label === "Kurang") return 1;
  return 2;
}

export default function HomePage() {
  const report = useFetch<{ rows: StockRow[] }>("/api/stock");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = (report.data?.rows ?? []).filter((row) => `${row.code} ${row.name}`.toLowerCase().includes(needle));
    return filtered.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name, "id");
      else if (sortKey === "unit") cmp = unitLabel(a.unit).localeCompare(unitLabel(b.unit), "id");
      else if (sortKey === "qty") cmp = a.qty - b.qty;
      else cmp = statusRank(a) - statusRank(b);
      if (cmp === 0) return a.name.localeCompare(b.name, "id");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [report.data, query, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(key === "qty" ? "desc" : "asc");
  }

  return (
    <div>
      <PageHeader title="Stok" description="Saldo barang di gudang ini. Barang masuk menambah, barang keluar mengurangi." />
      {report.error ? <Banner tone="error">{report.error}</Banner> : null}
      <input
        className="control mb-4 max-w-xs"
        placeholder="Cari barang"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {!report.data && report.loading ? <p className="text-sm text-[#6f675d]">Memuat stok...</p> : null}
      {report.data ? (
        <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
              <tr>
                <SortHeader label="Barang" column="name" active={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Satuan" column="unit" active={sortKey} dir={sortDir} onSort={toggleSort} />
                <SortHeader label="Stok" column="qty" active={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
                <SortHeader label="Status" column="status" active={sortKey} dir={sortDir} onSort={toggleSort} />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const label = stockLabel(row);
                return (
                  <tr key={`${row.itemId}-${row.unit}`} className="border-t border-[#efe6d8]">
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-[#6f675d]">{row.code}</div>
                    </td>
                    <td className="px-3 py-2">{unitLabel(row.unit)}</td>
                    <td className="px-3 py-2 text-right font-mono font-medium tabular-nums">{formatQty(row.qty)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={label === "Habis" ? "danger" : label === "Kurang" ? "warn" : "ok"}>{label}</Badge>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-[#6f675d]">
                    {query.trim() ? "Tidak ada barang yang cocok." : "Belum ada stok. Catat barang masuk dulu."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function SortHeader({
  label,
  column,
  active,
  dir,
  onSort,
  align = "left",
}: {
  label: string;
  column: SortKey;
  active: SortKey;
  dir: "asc" | "desc";
  onSort: (column: SortKey) => void;
  align?: "left" | "right";
}) {
  const on = active === column;
  return (
    <th className={`px-3 py-2 font-medium ${align === "right" ? "text-right" : "text-left"}`} aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className={`inline-flex cursor-pointer items-center gap-1 ${align === "right" ? "ml-auto" : ""}`}
        onClick={() => onSort(column)}
      >
        {label}
        <span aria-hidden className={on ? "text-[#c2410c]" : "text-[#c4b8a6]"}>
          {on ? (dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

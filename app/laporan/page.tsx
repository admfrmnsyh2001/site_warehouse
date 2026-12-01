"use client";

import { useEffect, useMemo, useState } from "react";
import { ProjectGate } from "@/components/shell";
import { Badge, Banner, Button, PageHeader } from "@/components/ui";
import { useFetch } from "@/lib/client";
import { downloadCsv, formatDate, formatQty, movementLabel } from "@/lib/format";
import type { Project, StockCard, StockReport } from "@/lib/types";

export default function LaporanPage() {
  return (
    <ProjectGate>
      {(project) => <LaporanBody key={project.id} project={project} />}
    </ProjectGate>
  );
}

function LaporanBody({ project }: { project: Project }) {
  const report = useFetch<{ stock: StockReport }>(`/api/stock?projectId=${project.id}`);
  const [tab, setTab] = useState<"saldo" | "kartu">("saldo");
  const [warehouseId, setWarehouseId] = useState<number | "all">("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyLow, setOnlyLow] = useState(false);
  const [cardWarehouse, setCardWarehouse] = useState<number | null>(null);
  const [cardItem, setCardItem] = useState<number | null>(null);

  const stock = report.data?.stock;
  const categories = useMemo(() => [...new Set((stock?.rows ?? []).map((row) => row.category))].sort(), [stock]);

  useEffect(() => {
    if (!stock || cardWarehouse) return;
    const first = stock.warehouses[0];
    if (!first) return;
    setCardWarehouse(first.id);
    const item = stock.rows.find((row) => row.balances.some((cell) => cell.warehouseId === first.id));
    setCardItem(item?.itemId ?? null);
  }, [stock, cardWarehouse]);

  const rows = useMemo(() => {
    return (stock?.rows ?? []).filter((row) => {
      if (category !== "all" && row.category !== category) return false;
      if (!`${row.code} ${row.name}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
      const cells = warehouseId === "all" ? row.balances : row.balances.filter((cell) => cell.warehouseId === warehouseId);
      if (cells.length === 0) return false;
      if (!onlyLow) return true;
      const total = cells.reduce((sum, cell) => sum + cell.qty, 0);
      return Math.abs(total) < 0.0005 || cells.some((cell) => cell.qty < row.minStock);
    });
  }, [stock, category, query, warehouseId, onlyLow]);

  const cardItems = (stock?.rows ?? []).filter((row) =>
    cardWarehouse ? row.balances.some((cell) => cell.warehouseId === cardWarehouse) : false,
  );
  const cardUrl = cardWarehouse && cardItem ? `/api/stock/card?warehouseId=${cardWarehouse}&itemId=${cardItem}` : null;
  const card = useFetch<{ card: StockCard }>(tab === "kartu" ? cardUrl : null);

  function tone(row: StockReport["rows"][number]) {
    const cells = warehouseId === "all" ? row.balances : row.balances.filter((cell) => cell.warehouseId === warehouseId);
    const total = cells.reduce((sum, cell) => sum + cell.qty, 0);
    if (Math.abs(total) < 0.0005) return "habis" as const;
    if (cells.some((cell) => cell.qty < row.minStock)) return "kurang" as const;
    return "aman" as const;
  }

  function exportSaldo() {
    if (!stock) return;
    const warehouses = warehouseId === "all" ? stock.warehouses : stock.warehouses.filter((item) => item.id === warehouseId);
    const header = ["Kode", "Barang", "Kategori", "Satuan", ...warehouses.map((item) => item.name), "Total", "Minimum", "Status"];
    const body = rows.map((row) => {
      const values = warehouses.map((item) => row.balances.find((cell) => cell.warehouseId === item.id)?.qty ?? "");
      const total = row.balances
        .filter((cell) => warehouseId === "all" || cell.warehouseId === warehouseId)
        .reduce((sum, cell) => sum + cell.qty, 0);
      return [row.code, row.name, row.category, row.unit, ...values, total, row.minStock, tone(row)];
    });
    downloadCsv(`stok-${project.code}.csv`, [header, ...body]);
  }

  return (
    <div>
      <PageHeader
        title="Laporan stok"
        description="Saldo dihitung dari penerimaan, pengeluaran, transfer, dan opname yang sudah diposting."
        action={
          <div className="no-print flex gap-2">
            <Button variant="ghost" onClick={() => window.print()}>
              Cetak
            </Button>
            {tab === "saldo" ? (
              <Button variant="ghost" onClick={exportSaldo}>
                Unduh CSV
              </Button>
            ) : null}
          </div>
        }
      />
      <p className="print-only mb-4 text-sm">
        {project.code} · {project.name}
      </p>
      {report.error ? <Banner tone="error">{report.error}</Banner> : null}
      <div className="no-print mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setTab("saldo")}
          className={`cursor-pointer rounded-full px-3 py-1 text-sm ${tab === "saldo" ? "bg-[#1c1915] text-white" : "bg-white text-[#6f675d]"}`}
        >
          Saldo stok
        </button>
        <button
          type="button"
          onClick={() => setTab("kartu")}
          className={`cursor-pointer rounded-full px-3 py-1 text-sm ${tab === "kartu" ? "bg-[#1c1915] text-white" : "bg-white text-[#6f675d]"}`}
        >
          Kartu stok
        </button>
      </div>
      {!stock && report.loading ? <p className="text-sm text-[#6f675d]">Memuat stok...</p> : null}
      {tab === "saldo" && stock ? (
        <div>
          <div className="no-print mb-4 flex flex-wrap gap-2">
            <select
              className="control max-w-[220px]"
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value === "all" ? "all" : Number(event.target.value))}
            >
              <option value="all">Semua gudang site</option>
              {stock.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select className="control max-w-[180px]" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">Semua kategori</option>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <input className="control max-w-xs" placeholder="Cari barang" value={query} onChange={(event) => setQuery(event.target.value)} />
            <label className="flex items-center gap-2 text-sm text-[#6f675d]">
              <input type="checkbox" checked={onlyLow} onChange={(event) => setOnlyLow(event.target.checked)} />
              Hanya yang kurang atau habis
            </label>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
                <tr>
                  <th className="px-3 py-2 font-medium">Kode</th>
                  <th className="px-3 py-2 font-medium">Barang</th>
                  <th className="px-3 py-2 font-medium">Satuan</th>
                  {(warehouseId === "all" ? stock.warehouses : stock.warehouses.filter((item) => item.id === warehouseId)).map(
                    (warehouse) => (
                      <th key={warehouse.id} className="px-3 py-2 text-right font-medium">
                        {warehouse.name}
                      </th>
                    ),
                  )}
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const warehouses =
                    warehouseId === "all" ? stock.warehouses : stock.warehouses.filter((item) => item.id === warehouseId);
                  const total = row.balances
                    .filter((cell) => warehouseId === "all" || cell.warehouseId === warehouseId)
                    .reduce((sum, cell) => sum + cell.qty, 0);
                  const state = tone(row);
                  return (
                    <tr key={row.itemId} className="border-t border-[#efe6d8]">
                      <td className="px-3 py-2 font-mono text-xs">{row.code}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{row.name}</div>
                        <div className="text-xs text-[#6f675d]">{row.category}</div>
                      </td>
                      <td className="px-3 py-2">{row.unit}</td>
                      {warehouses.map((warehouse) => {
                        const qty = row.balances.find((cell) => cell.warehouseId === warehouse.id)?.qty;
                        return (
                          <td key={warehouse.id} className="px-3 py-2 text-right font-mono tabular-nums">
                            {qty == null ? "—" : formatQty(qty)}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-mono font-medium tabular-nums">{formatQty(total)}</td>
                      <td className="px-3 py-2">
                        <Badge tone={state === "aman" ? "ok" : state === "kurang" ? "warn" : "danger"}>
                          {state === "aman" ? "Aman" : state === "kurang" ? "Kurang" : "Habis"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-[#6f675d]">
                      Tidak ada stok pada filter ini.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      {tab === "kartu" && stock ? (
        <div>
          <div className="no-print mb-4 flex flex-wrap gap-2">
            <select
              className="control max-w-[240px]"
              value={cardWarehouse ?? ""}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCardWarehouse(next);
                const first = stock.rows.find((row) => row.balances.some((cell) => cell.warehouseId === next));
                setCardItem(first?.itemId ?? null);
              }}
            >
              {stock.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select
              className="control max-w-md"
              value={cardItem ?? ""}
              onChange={(event) => setCardItem(Number(event.target.value))}
            >
              {cardItems.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </div>
          {card.error ? <Banner tone="error">{card.error}</Banner> : null}
          {card.data ? (
            <div>
              <div className="mb-3 rounded-xl border border-[#e4d9c8] bg-[#fffdf8] px-4 py-3">
                <div className="text-xs uppercase tracking-[0.14em] text-[#6f675d]">Saldo</div>
                <div className="mt-1 font-mono text-3xl tabular-nums">
                  {formatQty(card.data.card.balance)} {card.data.card.item.unit}
                </div>
                <div className="text-sm text-[#6f675d]">
                  {card.data.card.item.name} di {card.data.card.warehouse.name}
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Tanggal</th>
                      <th className="px-3 py-2 font-medium">Dokumen</th>
                      <th className="px-3 py-2 font-medium">Jenis</th>
                      <th className="px-3 py-2 text-right font-medium">Masuk</th>
                      <th className="px-3 py-2 text-right font-medium">Keluar</th>
                      <th className="px-3 py-2 text-right font-medium">Saldo</th>
                      <th className="px-3 py-2 font-medium">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.data.card.entries.map((entry) => (
                      <tr key={entry.id} className="border-t border-[#efe6d8]">
                        <td className="px-3 py-2">{formatDate(entry.docDate)}</td>
                        <td className="px-3 py-2 font-mono text-xs">{entry.docNo}</td>
                        <td className="px-3 py-2">{movementLabel(entry.docType, entry.qtyIn > 0 ? "in" : "out")}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{entry.qtyIn ? formatQty(entry.qtyIn) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{entry.qtyOut ? formatQty(entry.qtyOut) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatQty(entry.balance)}</td>
                        <td className="px-3 py-2 text-[#6f675d]">{entry.detail || "—"}</td>
                      </tr>
                    ))}
                    {card.data.card.entries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-[#6f675d]">
                          Belum ada mutasi untuk barang ini di gudang tersebut.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

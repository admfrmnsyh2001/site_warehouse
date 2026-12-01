"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProjectGate } from "@/components/shell";
import { Badge, Banner, Button, Field, Modal, PageHeader } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { formatDate, todayInput } from "@/lib/format";
import type { OpnameListItem, Project, Warehouse } from "@/lib/types";

export default function OpnamePage() {
  return (
    <ProjectGate>
      {(project) => <OpnameList key={project.id} project={project} />}
    </ProjectGate>
  );
}

function OpnameList({ project }: { project: Project }) {
  const router = useRouter();
  const list = useFetch<{ opnames: OpnameListItem[] }>(`/api/opname?projectId=${project.id}`);
  const warehouses = useFetch<{ warehouses: Warehouse[] }>(`/api/warehouses?projectId=${project.id}`);
  const [filter, setFilter] = useState<"all" | "draft" | "posted">("all");
  const [open, setOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState("");
  const [docDate, setDocDate] = useState(todayInput());
  const [note, setNote] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const active = (warehouses.data?.warehouses ?? []).filter((warehouse) => warehouse.active);
  const rows = (list.data?.opnames ?? []).filter((row) => filter === "all" || row.status === filter);

  function start() {
    const stored = window.localStorage.getItem("site-warehouse.recorder") ?? "";
    setRecordedBy(stored);
    setWarehouseId(String(active[0]?.id ?? ""));
    setDocDate(todayInput());
    setNote("");
    setError(null);
    setOpen(true);
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await api<{ opname: { id: number } }>("/api/opname", {
        method: "POST",
        body: JSON.stringify({
          projectId: project.id,
          warehouseId: Number(warehouseId),
          docDate,
          note,
          recordedBy,
        }),
      });
      window.localStorage.setItem("site-warehouse.recorder", recordedBy.trim());
      router.push(`/opname/${result.opname.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat opname");
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Stock opname"
        description="Hitung fisik barang di gudang site, lalu posting selisihnya supaya stok catatan mengikuti hasil hitung."
        action={
          project.status === "active" ? (
            <Button onClick={start} disabled={active.length === 0}>
              Buat opname
            </Button>
          ) : null
        }
      />
      {list.error ? <Banner tone="error">{list.error}</Banner> : null}
      <div className="mb-4 flex gap-2">
        {(
          [
            ["all", "Semua"],
            ["draft", "Draf"],
            ["posted", "Diposting"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`cursor-pointer rounded-full px-3 py-1 text-sm ${
              filter === value ? "bg-[#1c1915] text-white" : "bg-white text-[#6f675d]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {!list.data && list.loading ? <p className="text-sm text-[#6f675d]">Memuat opname...</p> : null}
      <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
            <tr>
              <th className="px-3 py-2 font-medium">Dokumen</th>
              <th className="px-3 py-2 font-medium">Tanggal</th>
              <th className="px-3 py-2 font-medium">Gudang</th>
              <th className="px-3 py-2 font-medium">Progres</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Petugas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[#efe6d8]">
                <td className="px-3 py-2.5">
                  <Link href={`/opname/${row.id}`} className="font-medium text-[#9a3412]">
                    {row.docNo}
                  </Link>
                  {row.note ? <div className="text-xs text-[#6f675d]">{row.note}</div> : null}
                </td>
                <td className="px-3 py-2.5">{formatDate(row.docDate)}</td>
                <td className="px-3 py-2.5">{row.warehouseName}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums">
                  {row.counted}/{row.total}
                </td>
                <td className="px-3 py-2.5">
                  <Badge tone={row.status === "draft" ? "warn" : "ok"}>
                    {row.status === "draft" ? "Draf" : "Diposting"}
                  </Badge>
                </td>
                <td className="px-3 py-2.5">{row.recordedBy}</td>
              </tr>
            ))}
            {list.data && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#6f675d]">
                  Belum ada opname pada filter ini.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {open ? (
        <Modal title="Opname baru" onClose={() => setOpen(false)}>
          <form className="space-y-3" onSubmit={create}>
            {error ? <Banner tone="error">{error}</Banner> : null}
            <Field label="Gudang site">
              <select className="control" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
                {active.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code} · {warehouse.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal">
              <input className="control" type="date" value={docDate} onChange={(event) => setDocDate(event.target.value)} required />
            </Field>
            <Field label="Catatan">
              <input className="control" value={note} onChange={(event) => setNote(event.target.value)} />
            </Field>
            <Field label="Petugas">
              <input className="control" value={recordedBy} onChange={(event) => setRecordedBy(event.target.value)} required />
            </Field>
            <p className="text-xs text-[#6f675d]">
              Barang yang masih ada stok langsung masuk ke lembar. Barang lain bisa ditambah saat menghitung. Opname
              kosong juga bisa dipakai sebagai saldo awal.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Membuat..." : "Buat lembar"}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

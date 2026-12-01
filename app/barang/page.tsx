"use client";

import { useMemo, useState } from "react";
import { Badge, Banner, Button, Field, Modal, PageHeader } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { formatQty, unitLabel } from "@/lib/format";
import { suggestItemCode } from "@/lib/item-code";
import type { Item } from "@/lib/types";

const CATEGORIES = ["Perangkat", "Kabel", "Material", "Aksesoris", "Alat", "Enrollment", "Server", "Lisensi", "Support"];
const UNITS = ["Pcs", "Unit", "Meter", "Roll", "Lot", "m", "Zak", "Batang", "m3", "Lembar", "Kg", "Pail", "Pasang", "Drum", "Set"];

type Draft = {
  id?: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  minStock: string;
  spec: string;
  active: boolean;
};

const EMPTY: Draft = { code: "", name: "", category: "Perangkat", unit: "Pcs", minStock: "5", spec: "", active: true };

export default function BarangPage() {
  const { data, error, loading, reload } = useFetch<{ items: Item[] }>("/api/items");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    return [...new Set((data?.items ?? []).map((item) => item.category))].sort();
  }, [data]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data?.items ?? []).filter((item) => {
      if (!showInactive && !item.active) return false;
      if (category !== "all" && item.category !== category) return false;
      return `${item.code} ${item.name} ${item.spec}`.toLowerCase().includes(needle);
    });
  }, [data, query, category, showInactive]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ...draft,
        code: draft.id ? draft.code : "",
        minStock: Number(draft.minStock.replace(",", ".")),
      };
      if (draft.id) await api(`/api/items/${draft.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await api("/api/items", { method: "POST", body: JSON.stringify(payload) });
      setDraft(null);
      setMessage("Master barang disimpan.");
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Master barang"
        description="Daftar barang di gudang ini, beserta saldo sekarang."
        action={<Button onClick={() => setDraft(EMPTY)}>Barang baru</Button>}
      />
      {message ? <Banner tone="ok">{message}</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          className="control max-w-xs"
          placeholder="Cari barang"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select className="control max-w-[180px]" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">Semua kategori</option>
          {categories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-[#6f675d]">
          <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
          Tampilkan nonaktif
        </label>
      </div>
      {!data && loading ? <p className="text-sm text-[#6f675d]">Memuat barang...</p> : null}
      <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
            <tr>
              <th className="px-3 py-2 font-medium">Kode</th>
              <th className="px-3 py-2 font-medium">Barang</th>
              <th className="px-3 py-2 font-medium">Kategori</th>
              <th className="px-3 py-2 font-medium">Satuan</th>
              <th className="px-3 py-2 text-right font-medium">Minimum</th>
              <th className="px-3 py-2 text-right font-medium">Stok</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {data && rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-[#6f675d]">
                  Tidak ada barang yang cocok.
                </td>
              </tr>
            ) : null}
            {rows.map((item) => (
              <tr key={item.id} className="border-t border-[#efe6d8]">
                <td className="px-3 py-2.5 font-mono text-xs">{item.code}</td>
                <td className="px-3 py-2.5">
                  <div className="font-medium">{item.name}</div>
                  {item.spec ? <div className="text-xs text-[#6f675d]">{item.spec}</div> : null}
                </td>
                <td className="px-3 py-2.5">{item.category}</td>
                <td className="px-3 py-2.5">{unitLabel(item.unit)}</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatQty(item.minStock)}</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {item.balances.length > 0
                    ? item.balances.map((entry) => `${formatQty(entry.qty)} ${unitLabel(entry.unit)}`).join(" · ")
                    : formatQty(item.stockQty)}
                </td>
                <td className="px-3 py-2.5">
                  <Badge tone={item.active ? "ok" : "neutral"}>{item.active ? "Aktif" : "Nonaktif"}</Badge>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setDraft({
                        id: item.id,
                        code: item.code,
                        name: item.name,
                        category: item.category,
                        unit: item.unit,
                        minStock: String(item.minStock),
                        spec: item.spec,
                        active: item.active,
                      })
                    }
                  >
                    Ubah
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {draft ? (
        <Modal title={draft.id ? "Ubah barang" : "Barang baru"} onClose={() => setDraft(null)}>
          <form className="space-y-3" onSubmit={save}>
            {formError ? <Banner tone="error">{formError}</Banner> : null}
            {draft.id ? (
              <Field label="Kode">
                <input className="control" value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} required />
              </Field>
            ) : (
              <p className="text-sm text-[#6f675d]">
                {draft.name.trim() ? (
                  <>
                    Kode: <span className="font-medium">{suggestItemCode(draft.name, (data?.items ?? []).map((item) => item.code))}</span>
                  </>
                ) : (
                  "Kode dibuat singkat dari nama, misalnya NYM atau BOR-BAT."
                )}
              </p>
            )}
            <Field label="Nama">
              <input className="control" value={draft.name} autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })} required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kategori">
                <input
                  className="control"
                  list="categories"
                  value={draft.category}
                  onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                  required
                />
                <datalist id="categories">
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
              <Field label="Satuan">
                <input
                  className="control"
                  list="units"
                  value={draft.unit}
                  onChange={(event) => setDraft({ ...draft, unit: event.target.value })}
                  required
                />
                <datalist id="units">
                  {UNITS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
            </div>
            <Field label="Stok minimum" hint="Dipakai untuk menandai barang yang kurang.">
              <input
                className="control"
                inputMode="decimal"
                value={draft.minStock}
                onChange={(event) => setDraft({ ...draft, minStock: event.target.value })}
              />
            </Field>
            <Field label="Spesifikasi">
              <input className="control" value={draft.spec} onChange={(event) => setDraft({ ...draft, spec: event.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
              Barang aktif
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

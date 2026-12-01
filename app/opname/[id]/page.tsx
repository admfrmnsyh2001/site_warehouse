"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ItemPicker, type PickerItem } from "@/components/item-picker";
import { Badge, Banner, Button, Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/client";
import { formatDate, formatQty, roundQty } from "@/lib/format";
import type { Item, OpnameDetail } from "@/lib/types";

type DraftLine = { qty: string; note: string };

export default function OpnameDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [opname, setOpname] = useState<OpnameDetail | null>(null);
  const [draft, setDraft] = useState<Record<number, DraftLine>>({});
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [confirmPost, setConfirmPost] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [catalog, setCatalog] = useState<PickerItem[]>([]);
  const [addItemId, setAddItemId] = useState("");

  function applyOpname(next: OpnameDetail) {
    setOpname(next);
    const lines: Record<number, DraftLine> = {};
    for (const line of next.lines) {
      lines[line.itemId] = {
        qty: line.physicalQty == null ? "" : String(line.physicalQty).replace(".", ","),
        note: line.note,
      };
    }
    setDraft(lines);
    setDirty(false);
  }

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    api<{ opname: OpnameDetail }>(`/api/opname/${id}`)
      .then((data) => {
        if (cancel) return;
        const next = data.opname;
        const lines: Record<number, DraftLine> = {};
        for (const line of next.lines) {
          lines[line.itemId] = {
            qty: line.physicalQty == null ? "" : String(line.physicalQty).replace(".", ","),
            note: line.note,
          };
        }
        setOpname(next);
        setDraft(lines);
        setDirty(false);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Gagal memuat opname");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const lineRows = opname?.lines;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (lineRows ?? []).filter((line) => `${line.code} ${line.name}`.toLowerCase().includes(needle));
  }, [lineRows, query]);
  const lines = lineRows ?? [];

  function collect() {
    return lines.map((line) => {
      const raw = (draft[line.itemId]?.qty ?? "").trim();
      const physicalQty = raw === "" ? null : Number(raw.replace(",", "."));
      return {
        itemId: line.itemId,
        physicalQty,
        note: draft[line.itemId]?.note ?? "",
      };
    });
  }

  function varianceOf(line: OpnameDetail["lines"][number]) {
    if (opname?.status === "posted") return line.variance;
    const raw = (draft[line.itemId]?.qty ?? "").trim();
    if (!raw) return null;
    const qty = Number(raw.replace(",", "."));
    if (!Number.isFinite(qty)) return null;
    return roundQty(qty - line.systemQty);
  }

  const uncounted = lines.filter((line) => !(draft[line.itemId]?.qty ?? "").trim()).length;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const data = await api<{ opname: OpnameDetail }>(`/api/opname/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ lines: collect() }),
      });
      applyOpname(data.opname);
      setMessage("Hitungan tersimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  async function post() {
    setSaving(true);
    setError(null);
    try {
      const data = await api<{ adjustments: number; opname: OpnameDetail }>(`/api/opname/${id}`, {
        method: "POST",
        body: JSON.stringify({ lines: collect() }),
      });
      applyOpname(data.opname);
      setConfirmPost(false);
      setMessage(
        data.adjustments
          ? `Opname diposting. ${data.adjustments} barang disesuaikan ke stok.`
          : "Opname diposting. Tidak ada selisih.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memposting");
    } finally {
      setSaving(false);
    }
  }

  async function remove(itemId: number) {
    setSaving(true);
    setError(null);
    try {
      if (dirty) {
        await api(`/api/opname/${id}`, { method: "PATCH", body: JSON.stringify({ lines: collect() }) });
      }
      const data = await api<{ opname: OpnameDetail }>(`/api/opname/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ removeItemId: itemId }),
      });
      applyOpname(data.opname);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus barang");
    } finally {
      setSaving(false);
    }
  }

  async function addItem() {
    if (!addItemId) return;
    setSaving(true);
    setError(null);
    try {
      if (dirty) {
        await api(`/api/opname/${id}`, { method: "PATCH", body: JSON.stringify({ lines: collect() }) });
      }
      const data = await api<{ opname: OpnameDetail }>(`/api/opname/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ addItemId: Number(addItemId) }),
      });
      applyOpname(data.opname);
      setAddOpen(false);
      setAddItemId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah barang");
    } finally {
      setSaving(false);
    }
  }

  async function openAdd() {
    const data = await api<{ items: Item[] }>("/api/items");
    const existing = new Set(lines.map((line) => line.itemId));
    setCatalog(
      data.items
        .filter((item) => item.active && !existing.has(item.id))
        .map((item) => ({ id: item.id, code: item.code, name: item.name, unit: item.unit })),
    );
    setAddItemId("");
    setAddOpen(true);
  }

  function matchSystem() {
    if (!opname) return;
    const next: Record<number, DraftLine> = {};
    for (const line of opname.lines) {
      next[line.itemId] = {
        qty: String(line.systemQty).replace(".", ","),
        note: draft[line.itemId]?.note ?? "",
      };
    }
    setDraft(next);
    setDirty(true);
  }

  async function removeDraft() {
    if (!window.confirm("Hapus lembar opname ini?")) return;
    await api(`/api/opname/${id}`, { method: "DELETE" });
    router.push("/opname");
  }

  if (loading) return <p className="text-sm text-[#6f675d]">Memuat lembar opname...</p>;
  if (!opname) return <Banner tone="error">{error || "Opname tidak ditemukan"}</Banner>;

  const posted = opname.status === "posted";
  const counted = lines.length - uncounted;

  return (
    <div>
      <PageHeader
        title={opname.docNo}
        description={`${opname.warehouseName} · ${formatDate(opname.docDate)} · ${opname.recordedBy}`}
        action={
          <Link href="/opname" className="text-sm font-medium text-[#9a3412]">
            Semua opname
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={posted ? "ok" : "warn"}>{posted ? "Diposting" : "Draf"}</Badge>
        {opname.note ? <span className="text-sm text-[#6f675d]">{opname.note}</span> : null}
      </div>
      {message ? <Banner tone="ok">{message}</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          className="control max-w-xs"
          placeholder="Cari barang di lembar"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {!posted ? (
          <>
            <Button type="button" variant="ghost" onClick={matchSystem}>
              Isi sesuai stok sistem
            </Button>
            <Button type="button" variant="ghost" onClick={() => void openAdd()}>
              Tambah barang
            </Button>
          </>
        ) : null}
      </div>
      <p className="mb-3 text-sm text-[#6f675d]">
        {counted} dari {lines.length} barang sudah dihitung. Selisih negatif artinya fisik lebih sedikit dari catatan.
      </p>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-[#efe8dc]">
        <div
          className="h-2 rounded-full bg-[#c2410c]"
          style={{ width: `${lines.length ? (counted / lines.length) * 100 : 0}%` }}
        />
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
            <tr>
              <th className="px-3 py-2 font-medium">Barang</th>
              <th className="px-3 py-2 text-right font-medium">Stok sistem</th>
              <th className="px-3 py-2 font-medium">Hitung fisik</th>
              <th className="px-3 py-2 text-right font-medium">Selisih</th>
              <th className="px-3 py-2 font-medium">Catatan</th>
              {!posted ? <th className="px-3 py-2 font-medium" /> : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((line) => {
              const variance = varianceOf(line);
              const tone = variance == null ? "" : variance < 0 ? "bg-[#fdf6f5]" : variance > 0 ? "bg-[#fffaf0]" : "";
              return (
                <tr key={line.itemId} className={`border-t border-[#efe6d8] ${tone}`}>
                  <td className="px-3 py-2">
                    <div className="font-mono text-xs text-[#6f675d]">{line.code}</div>
                    <div>{line.name}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatQty(line.systemQty)} {line.unit}
                  </td>
                  <td className="px-3 py-2">
                    {posted ? (
                      <span className="font-mono tabular-nums">
                        {formatQty(line.physicalQty)} {line.unit}
                      </span>
                    ) : (
                      <input
                        data-qty="1"
                        className="control max-w-[140px]"
                        inputMode="decimal"
                        placeholder="0"
                        value={draft[line.itemId]?.qty ?? ""}
                        onChange={(event) => {
                          setDirty(true);
                          setDraft((current) => ({
                            ...current,
                            [line.itemId]: { qty: event.target.value, note: current[line.itemId]?.note ?? "" },
                          }));
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter") return;
                          event.preventDefault();
                          const inputs = [...document.querySelectorAll<HTMLInputElement>("[data-qty]")];
                          const index = inputs.indexOf(event.currentTarget);
                          inputs[index + 1]?.focus();
                        }}
                      />
                    )}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      variance != null && variance < 0 ? "text-[#9f221b]" : variance != null && variance > 0 ? "text-[#8a5a00]" : ""
                    }`}
                  >
                    {variance == null ? "—" : formatQty(variance)}
                  </td>
                  <td className="px-3 py-2">
                    {posted ? (
                      line.note || "—"
                    ) : (
                      <input
                        className="control"
                        value={draft[line.itemId]?.note ?? ""}
                        onChange={(event) => {
                          setDirty(true);
                          setDraft((current) => ({
                            ...current,
                            [line.itemId]: { qty: current[line.itemId]?.qty ?? "", note: event.target.value },
                          }));
                        }}
                      />
                    )}
                  </td>
                  {!posted ? (
                    <td className="px-3 py-2 text-right">
                      <button type="button" className="cursor-pointer text-xs text-[#9f221b]" onClick={() => void remove(line.itemId)}>
                        Hapus
                      </button>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!posted ? (
        <div className="no-print sticky bottom-0 -mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4d9c8] bg-[#f3efe6]/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
          <div className="text-sm text-[#6f675d]">
            {uncounted > 0 ? `${uncounted} barang belum dihitung.` : "Semua barang sudah dihitung."}
            {dirty ? " Ada perubahan yang belum disimpan." : ""}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => void removeDraft()}>
              Hapus draf
            </Button>
            <Button type="button" variant="ghost" onClick={() => void save()} disabled={saving}>
              Simpan
            </Button>
            <Button type="button" onClick={() => setConfirmPost(true)} disabled={saving || uncounted > 0 || lines.length === 0}>
              Posting
            </Button>
          </div>
        </div>
      ) : null}
      {confirmPost ? (
        <Modal title="Posting opname" onClose={() => setConfirmPost(false)}>
          <p className="text-sm text-[#6f675d]">
            Selisih akan dicatat sebagai penyesuaian stok di {opname.warehouseName}. Setelah diposting, lembar ini tidak
            bisa diubah.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setConfirmPost(false)}>
              Batal
            </Button>
            <Button type="button" onClick={() => void post()} disabled={saving}>
              {saving ? "Memposting..." : "Posting sekarang"}
            </Button>
          </div>
        </Modal>
      ) : null}
      {addOpen ? (
        <Modal title="Tambah barang" onClose={() => setAddOpen(false)}>
          <ItemPicker items={catalog} value={addItemId} onChange={setAddItemId} />
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Batal
            </Button>
            <Button type="button" onClick={() => void addItem()} disabled={!addItemId || saving}>
              Tambah
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

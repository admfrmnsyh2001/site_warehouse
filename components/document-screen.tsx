"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ProjectGate } from "@/components/shell";
import { ItemPicker, type PickerItem } from "@/components/item-picker";
import { PhotoField } from "@/components/photo-field";
import { Banner, Button, EmptyState, Field, Modal, PageHeader } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { cableUnit, docLabel, formatDate, formatQty, isCable, nowTimeInput, todayInput, unitLabel } from "@/lib/format";
import { suggestItemCode } from "@/lib/item-code";
import type { Balance, DocType, DocumentDetail, DocumentListItem, Item } from "@/lib/types";

type LineDraft = { key: string; itemId: string; qty: string; unit: string };

const NEW_CATEGORIES = ["Perangkat", "Kabel", "Material", "Aksesoris", "Alat", "Enrollment", "Server", "Lisensi", "Support"];

function imageProblem(file: File | null) {
  if (!file) return "";
  if (file.size > 8 * 1024 * 1024) return "Foto maksimal 8 MB";
  const type = file.type.toLowerCase();
  const named = /\.(jpe?g|png|webp)$/i.test(file.name);
  const typed = type === "image/jpeg" || type === "image/png" || type === "image/webp";
  if (!typed && !named) return "Foto harus JPG, PNG, atau WEBP";
  return "";
}

let lineSeq = 0;

function lineKey() {
  lineSeq += 1;
  return `baris-${lineSeq}-${Date.now().toString(36)}`;
}

function emptyLine(): LineDraft {
  return { key: lineKey(), itemId: "", qty: "", unit: "m" };
}

function photoLink(id: number, kind: "file" | "extra", label: string) {
  return (
    <a
      className="text-[#c2410c] underline"
      href={`/api/documents/${id}/${kind}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
    >
      {label}
    </a>
  );
}

export function DocumentScreen({
  docType,
  title,
  description,
  actionLabel,
}: {
  docType: Exclude<DocType, "OPNAME">;
  title: string;
  description: string;
  actionLabel: string;
}) {
  return (
    <ProjectGate>
      {(project) => (
        <DocumentBody
          key={project.id}
          closed={project.status === "closed"}
          docType={docType}
          title={title}
          description={description}
          actionLabel={actionLabel}
        />
      )}
    </ProjectGate>
  );
}

function DocumentBody({
  closed,
  docType,
  title,
  description,
  actionLabel,
}: {
  closed: boolean;
  docType: Exclude<DocType, "OPNAME">;
  title: string;
  description: string;
  actionLabel: string;
}) {
  const list = useFetch<{ documents: DocumentListItem[] }>(`/api/documents?type=${docType}`);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentDetail | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [details, setDetails] = useState<Record<number, DocumentDetail>>({});
  const [detailError, setDetailError] = useState<string | null>(null);
  const columns = docType === "OUT" ? 6 : 5;

  async function startEdit(id: number) {
    setEditError(null);
    try {
      const cached = details[id];
      const detail = cached ?? (await api<{ document: DocumentDetail }>(`/api/documents/${id}`)).document;
      if (!cached) setDetails((prev) => ({ ...prev, [id]: detail }));
      setOpen(false);
      setEditing(detail);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Gagal membuka catatan");
    }
  }

  useEffect(() => {
    const requested = Number(new URLSearchParams(window.location.search).get("doc") || "");
    if (Number.isInteger(requested) && requested > 0) setOpenId(requested);
  }, []);

  useEffect(() => {
    if (!openId || details[openId]) return;
    let cancel = false;
    setDetailError(null);
    api<{ document: DocumentDetail }>(`/api/documents/${openId}`)
      .then((data) => {
        if (!cancel) setDetails((prev) => ({ ...prev, [openId]: data.document }));
      })
      .catch((err: unknown) => {
        if (!cancel) setDetailError(err instanceof Error ? err.message : "Gagal memuat rincian");
      });
    return () => {
      cancel = true;
    };
  }, [openId, details]);

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        action={
          closed ? null : (
            <Button onClick={() => setOpen(true)} disabled={docType === "TRANSFER"}>
              {actionLabel}
            </Button>
          )
        }
      />
      {message ? <Banner tone="ok">{message}</Banner> : null}
      {editError ? <Banner tone="error">{editError}</Banner> : null}
      {list.error ? <Banner tone="error">{list.error}</Banner> : null}
      {!list.data && list.loading ? <p className="text-sm text-[#6f675d]">Memuat dokumen...</p> : null}
      {list.data && list.data.documents.length === 0 ? (
        <EmptyState
          title={`Belum ada ${docLabel(docType).toLowerCase()}`}
          body="Catatan muncul di sini setelah disimpan. Stok berubah saat itu juga."
        />
      ) : null}
      {list.data && list.data.documents.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-[#f6f1e8] text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
              <tr>
                <th className="px-3 py-2 font-medium">Tanggal</th>
                {docType === "OUT" ? <th className="px-3 py-2 font-medium">Waktu</th> : null}
                <th className="px-3 py-2 font-medium">Dokumen</th>
                {docType === "OUT" ? <th className="px-3 py-2 font-medium">Yang mengambil</th> : null}
                <th className="px-3 py-2 font-medium">{docType === "OUT" ? "Foto" : "Foto surat jalan"}</th>
                {docType === "IN" ? <th className="px-3 py-2 font-medium">Foto lain</th> : null}
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {list.data.documents.map((doc) => {
                const expanded = openId === doc.id;
                const detail = details[doc.id];
                return (
                  <Fragment key={doc.id}>
                    <tr
                      className="cursor-pointer border-t border-[#efe6d8] hover:bg-[#faf6ef]"
                      onClick={() => setOpenId(expanded ? null : doc.id)}
                    >
                      <td className="px-3 py-2.5">{formatDate(doc.docDate)}</td>
                      {docType === "OUT" ? <td className="px-3 py-2.5">{doc.docTime || "—"}</td> : null}
                      <td className="px-3 py-2.5">
                        <div className="font-medium">{doc.docNo}</div>
                        <div className="text-xs text-[#6f675d]">{doc.itemCount} barang</div>
                      </td>
                      {docType === "OUT" ? <td className="px-3 py-2.5">{doc.party || "—"}</td> : null}
                      <td className="px-3 py-2.5">
                        {doc.hasAttachment ? photoLink(doc.id, "file", docType === "OUT" ? "Lihat foto" : "Surat jalan") : "—"}
                      </td>
                      {docType === "IN" ? (
                        <td className="px-3 py-2.5">{doc.hasExtra ? photoLink(doc.id, "extra", "Foto lain") : "—"}</td>
                      ) : null}
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={(event) => {
                            event.stopPropagation();
                            void startEdit(doc.id);
                          }}
                        >
                          Ubah
                        </Button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="border-t border-[#efe6d8] bg-[#fbf8f2]">
                        <td colSpan={columns} className="px-3 py-3">
                          {detailError && !detail ? <p className="text-sm text-[#9f221b]">{detailError}</p> : null}
                          {!detail && !detailError ? <p className="text-sm text-[#6f675d]">Memuat rincian...</p> : null}
                          {detail ? (
                            <div>
                              <div className="mb-2 flex flex-wrap gap-3 text-sm">
                                {detail.hasAttachment ? photoLink(detail.id, "file", docType === "OUT" ? "Foto yang mengambil" : "Foto surat jalan") : null}
                                {detail.hasExtra ? photoLink(detail.id, "extra", "Foto tambahan") : null}
                              </div>
                              <table className="w-full text-sm">
                                <thead className="text-left text-[11px] uppercase tracking-wide text-[#6f675d]">
                                  <tr>
                                    <th className="py-1 font-medium">Kode</th>
                                    <th className="py-1 font-medium">Barang</th>
                                    <th className="py-1 text-right font-medium">Jumlah</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {detail.lines.map((line) => (
                                    <tr key={`${line.itemId}-${line.unit}`}>
                                      <td className="py-1 font-mono text-xs">{line.code}</td>
                                      <td className="py-1">{line.name}</td>
                                      <td className="py-1 text-right font-mono tabular-nums">
                                        {formatQty(line.qty)} {unitLabel(line.unit)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {open || editing ? (
        <RecordForm
          key={editing ? `edit-${editing.id}` : "new"}
          docType={docType}
          existing={editing}
          onClose={() => {
            setOpen(false);
            setEditing(null);
          }}
          onSaved={async (docNo) => {
            const editedId = editing?.id;
            setOpen(false);
            setEditing(null);
            setMessage(editedId ? `Perubahan ${docNo} disimpan.` : `Tercatat sebagai ${docNo}.`);
            if (editedId) {
              setDetails((prev) => {
                const next = { ...prev };
                delete next[editedId];
                return next;
              });
            }
            await list.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function RecordForm({
  docType,
  existing,
  onClose,
  onSaved,
}: {
  docType: Exclude<DocType, "OPNAME">;
  existing: DocumentDetail | null;
  onClose: () => void;
  onSaved: (docNo: string) => Promise<void>;
}) {
  const [docDate, setDocDate] = useState(existing?.docDate || todayInput());
  const [docTime, setDocTime] = useState(existing?.docTime || nowTimeInput());
  const [party, setParty] = useState(existing?.party || "");
  const [proof, setProof] = useState<File | null>(null);
  const [extra, setExtra] = useState<File | null>(null);
  const [clearExtra, setClearExtra] = useState(false);
  const [lines, setLines] = useState<LineDraft[]>(() =>
    existing && existing.lines.length > 0
      ? existing.lines.map((line) => ({
          key: lineKey(),
          itemId: String(line.itemId),
          qty: String(line.qty).replace(".", ","),
          unit: line.unit,
        }))
      : [emptyLine()],
  );
  const [catalog, setCatalog] = useState<PickerItem[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Perangkat");
  const [newUnit, setNewUnit] = useState("Pcs");
  const [creatingItem, setCreatingItem] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let cancel = false;
    const itemsRequest = api<{ items: Item[] }>("/api/items");
    const stockRequest = docType === "IN" ? Promise.resolve({ balances: [] as Balance[] }) : api<{ balances: Balance[] }>("/api/stock");
    Promise.all([itemsRequest, stockRequest])
      .then(([itemsData, stockData]) => {
        if (cancel) return;
        setBalances(stockData.balances);
        const keep = new Set(existing?.lines.map((line) => line.itemId) ?? []);
        setCatalog(
          itemsData.items
            .filter((item) => item.active || keep.has(item.id))
            .map((item) => {
              const qty = stockData.balances
                .filter((row) => row.itemId === item.id && (!isCable(item) || row.unit === (item.unit === "Roll" ? "Roll" : item.unit)))
                .reduce((sum, row) => sum + row.qty, 0);
              const ownUnit = item.unit === "Roll" ? "Roll" : isCable(item) ? cableUnit(item.unit) : item.unit;
              const own =
                docType === "OUT"
                  ? (existing?.lines ?? [])
                      .filter((line) => line.itemId === item.id && (isCable(item) ? cableUnit(line.unit) : line.unit) === ownUnit)
                      .reduce((sum, line) => sum + line.qty, 0)
                  : 0;
              return {
                id: item.id,
                code: item.code,
                name: item.name,
                unit: item.unit,
                category: item.category,
                spec: item.spec,
                qty: docType === "OUT" ? qty + own : undefined,
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name, "id")),
        );
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Gagal memuat barang");
      });
    return () => {
      cancel = true;
    };
  }, [docType, existing]);

  function available(item: PickerItem | undefined, unit: string) {
    if (!item || docType === "IN") return null;
    const wanted = isCable(item) ? cableUnit(unit) : item.unit;
    const onHand = balances.find((row) => row.itemId === item.id && row.unit === wanted)?.qty ?? 0;
    const own = (existing?.lines ?? [])
      .filter((line) => line.itemId === item.id && (isCable(item) ? cableUnit(line.unit) : line.unit) === wanted)
      .reduce((sum, line) => sum + line.qty, 0);
    return onHand + own;
  }

  async function createItem() {
    setError(null);
    if (!newName.trim() || !newCategory.trim()) {
      setError("Isi nama dan kategori barang baru");
      return;
    }
    const unit = newCategory.trim().toLowerCase() === "kabel" ? cableUnit(newUnit) : newUnit.trim() || "Pcs";
    setCreatingItem(true);
    try {
      const result = await api<{ item: Item }>("/api/items", {
        method: "POST",
        body: JSON.stringify({
          code: "",
          name: newName,
          category: newCategory.trim(),
          unit,
          minStock: 5,
          spec: "",
          active: true,
        }),
      });
      const item = result.item;
      const picked: PickerItem = { id: item.id, code: item.code, name: item.name, unit: item.unit, category: item.category };
      setCatalog((current) => [...current.filter((entry) => entry.id !== item.id), picked]);
      setLines((current) => {
        const blank = current.find((line) => !line.itemId);
        const next = { itemId: String(item.id), unit: isCable(item) ? cableUnit(item.unit) : item.unit };
        if (blank) return current.map((line) => (line.key === blank.key ? { ...line, ...next } : line));
        return [...current, { ...emptyLine(), ...next }];
      });
      setCreating(false);
      setNewName("");
      setNewUnit("Pcs");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah barang");
    } finally {
      setCreatingItem(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (savingRef.current) return;
    setError(null);
    if (!existing && !proof) {
      setError(docType === "OUT" ? "Foto yang mengambil wajib diisi" : "Foto surat jalan wajib diisi");
      return;
    }
    const proofProblem = imageProblem(proof) || imageProblem(extra);
    if (proofProblem) {
      setError(proofProblem);
      return;
    }
    if (docType === "OUT" && !party.trim()) {
      setError("Nama yang mengambil wajib diisi");
      return;
    }
    const prepared = [];
    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.itemId && !line.qty.trim()) continue;
      if (!line.itemId || !line.qty.trim()) {
        setError("Lengkapi barang dan jumlah pada setiap baris");
        return;
      }
      const qty = Number(line.qty.replace(",", "."));
      if (!Number.isFinite(qty) || qty <= 0) {
        setError("Jumlah harus lebih dari nol");
        return;
      }
      const selected = catalog.find((item) => String(item.id) === line.itemId);
      const unit = selected && isCable(selected) ? cableUnit(line.unit) : selected?.unit || "";
      const key = `${line.itemId}:${unit}`;
      if (seen.has(key)) {
        setError("Ada barang yang diisi dua kali. Gabungkan jumlahnya.");
        return;
      }
      seen.add(key);
      const stock = available(selected, unit);
      if (stock != null && qty > stock) {
        setError(`Stok ${selected?.name ?? "barang"} tinggal ${formatQty(stock)} ${unitLabel(unit)}.`);
        return;
      }
      prepared.push({
        itemId: Number(line.itemId),
        qty,
        note: "",
        unit,
      });
    }
    if (prepared.length === 0) {
      setError("Tambahkan minimal satu barang");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const form = new FormData();
      form.set("docType", docType);
      form.set("docDate", docDate);
      form.set("docTime", docType === "OUT" ? docTime : "");
      form.set("party", docType === "OUT" ? party : "");
      form.set("lines", JSON.stringify(prepared));
      if (proof) form.set("proof", proof);
      if (docType === "IN" && extra) form.set("extra", extra);
      if (docType === "IN" && clearExtra && !extra) form.set("clearExtra", "1");
      const result = existing
        ? await api<{ document: { docNo: string } }>(`/api/documents/${existing.id}`, { method: "PATCH", body: form })
        : await api<{ document: { docNo: string } }>("/api/documents", { method: "POST", body: form });
      await onSaved(result.document.docNo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal title={existing ? `Ubah ${docLabel(docType).toLowerCase()} · ${existing.docNo}` : docLabel(docType)} onClose={onClose} wide>
      <form className="space-y-4" autoComplete="off" onSubmit={submit}>
        {error ? <Banner tone="error">{error}</Banner> : null}
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Tanggal">
            <input className="control" type="date" value={docDate} onChange={(event) => setDocDate(event.target.value)} required />
          </Field>
          {docType === "OUT" ? (
            <Field label="Waktu">
              <input className="control" type="time" value={docTime} onChange={(event) => setDocTime(event.target.value)} required />
            </Field>
          ) : null}
          {docType === "OUT" ? (
            <Field label="Nama yang mengambil">
              <input className="control" value={party} onChange={(event) => setParty(event.target.value)} required />
            </Field>
          ) : null}
          <PhotoField
            label={docType === "OUT" ? "Foto yang mengambil" : "Foto surat jalan"}
            hint={
              existing
                ? "Kosongkan kalau foto yang sekarang tetap dipakai. JPG, PNG, atau WEBP, maksimal 8 MB."
                : "JPG, PNG, atau WEBP. Maksimal 8 MB."
            }
            required={!existing}
            filePrefix={docType === "OUT" ? "foto-pengambil" : "surat-jalan"}
            value={proof}
            error={imageProblem(proof) || undefined}
            before={existing?.hasAttachment ? photoLink(existing.id, "file", "Lihat foto saat ini") : undefined}
            onChange={(file) => setProof(file)}
          />
          {docType === "IN" ? (
            <PhotoField
              label="Foto tambahan"
              hint={existing ? "Kosongkan kalau tidak diganti." : "Opsional. Boleh foto orang yang mengirim."}
              filePrefix="foto-tambahan"
              value={extra}
              error={imageProblem(extra) || undefined}
              before={existing?.hasExtra ? photoLink(existing.id, "extra", "Lihat foto tambahan") : undefined}
              after={
                existing?.hasExtra ? (
                  <label className="flex items-center gap-2 text-sm text-[#6f675d]">
                    <input type="checkbox" checked={clearExtra} onChange={(event) => setClearExtra(event.target.checked)} />
                    Hapus foto tambahan
                  </label>
                ) : undefined
              }
              onChange={(file) => {
                setExtra(file);
                if (file) setClearExtra(false);
              }}
            />
          ) : null}
        </div>
        <div className="space-y-2">
          <div className="hidden gap-2 px-3 text-[11px] uppercase tracking-wide text-[#6f675d] md:grid md:grid-cols-[1fr_140px_140px_auto]">
            <span>Barang</span>
            <span>Jumlah</span>
            <span>Satuan</span>
            <span />
          </div>
          {lines.map((line, index) => {
            const selected = catalog.find((item) => String(item.id) === line.itemId);
            const cable = selected ? isCable(selected) : false;
            const qty = Number(line.qty.replace(",", "."));
            const stock = available(selected, line.unit);
            const tooMuch = stock != null && Number.isFinite(qty) && qty > stock;
            return (
              <div key={line.key} className="grid gap-2 rounded-lg border border-[#efe6d8] p-3 md:grid-cols-[1fr_140px_140px_auto]">
                <ItemPicker
                  items={catalog}
                  value={line.itemId}
                  placeholder="Pilih atau cari barang"
                  onChange={(itemId) =>
                    setLines((current) =>
                      current.map((entry) => {
                        if (entry.key !== line.key) return entry;
                        const next = catalog.find((item) => String(item.id) === itemId);
                        return { ...entry, itemId, unit: next && isCable(next) ? cableUnit(next.unit) : next?.unit || entry.unit };
                      }),
                    )
                  }
                />
                <div>
                  <input
                    className="control"
                    inputMode="decimal"
                    placeholder="Jumlah"
                    value={line.qty}
                    onChange={(event) =>
                      setLines((current) => current.map((entry) => (entry.key === line.key ? { ...entry, qty: event.target.value } : entry)))
                    }
                  />
                  {stock != null ? (
                    <p className={`mt-1 text-xs ${tooMuch ? "text-[#9f221b]" : "text-[#6f675d]"}`}>
                      Tersedia {formatQty(stock)} {unitLabel(cable ? cableUnit(line.unit) : selected?.unit || "")}
                    </p>
                  ) : selected ? (
                    <p className="mt-1 text-xs text-[#6f675d]">{unitLabel(cable ? cableUnit(line.unit) : selected.unit)}</p>
                  ) : null}
                </div>
                {cable ? (
                  <select
                    className="control"
                    value={cableUnit(line.unit)}
                    onChange={(event) =>
                      setLines((current) => current.map((entry) => (entry.key === line.key ? { ...entry, unit: event.target.value } : entry)))
                    }
                  >
                    <option value="m">Meter</option>
                    <option value="Roll">Roll</option>
                  </select>
                ) : (
                  <div className="self-center text-sm text-[#6f675d]">{selected ? unitLabel(selected.unit) : "Satuan"}</div>
                )}
                <button
                  type="button"
                  className="cursor-pointer text-sm text-[#9f221b]"
                  onClick={() =>
                    setLines((current) => (current.length === 1 ? [emptyLine()] : current.filter((entry) => entry.key !== line.key)))
                  }
                >
                  Hapus {index + 1}
                </button>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => setLines((current) => [...current, emptyLine()])}>
              Tambah baris
            </Button>
            {docType === "IN" ? (
              <Button type="button" variant="ghost" onClick={() => setCreating((current) => !current)}>
                Barang belum terdaftar
              </Button>
            ) : null}
          </div>
          {creating ? (
            <div className="grid gap-2 rounded-lg border border-[#efe6d8] p-3 md:grid-cols-2">
              <p className="text-sm text-[#6f675d] md:col-span-2">
                {newName.trim() ? (
                  <>
                    Kode:{" "}
                    <span className="font-medium">
                      {suggestItemCode(newName, catalog.map((item) => item.code))}
                    </span>
                  </>
                ) : (
                  "Kode dibuat singkat dari nama, misalnya NYM atau BOR-BAT."
                )}
              </p>
              <Field label="Nama">
                <input className="control" value={newName} onChange={(event) => setNewName(event.target.value)} />
              </Field>
              <Field label="Kategori">
                <input className="control" list="new-categories" value={newCategory} onChange={(event) => setNewCategory(event.target.value)} />
                <datalist id="new-categories">
                  {[...new Set([...NEW_CATEGORIES, ...catalog.map((item) => item.category || "")])].filter(Boolean).map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
              <Field label="Satuan">
                {newCategory.trim().toLowerCase() === "kabel" ? (
                  <select className="control" value={newUnit === "Roll" ? "Roll" : "m"} onChange={(event) => setNewUnit(event.target.value)}>
                    <option value="m">Meter</option>
                    <option value="Roll">Roll</option>
                  </select>
                ) : (
                  <input className="control" list="new-units" value={newUnit} onChange={(event) => setNewUnit(event.target.value)} />
                )}
                <datalist id="new-units">
                  {["Pcs", "Unit", "Lot", "Meter", "Roll"].map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
              <div className="md:col-span-2">
                <Button type="button" variant="ghost" disabled={creatingItem} onClick={() => void createItem()}>
                  {creatingItem ? "Menyimpan..." : "Simpan ke master barang"}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <p className="text-xs text-[#6f675d]">
          {existing
            ? "Perubahan langsung memperbaiki stok. Jumlah keluar tidak boleh membuat saldo minus."
            : docType === "OUT"
              ? "Setelah disimpan, stok berkurang. Jumlah tidak boleh melebihi saldo satuan yang dipilih."
              : "Setelah disimpan, stok bertambah. Kabel bisa dicatat dalam meter atau roll."}
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Menyimpan..." : existing ? "Simpan perubahan" : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

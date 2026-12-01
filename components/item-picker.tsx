"use client";

import { useMemo, useState } from "react";
import { formatQty, unitLabel } from "@/lib/format";

export type PickerItem = {
  id: number;
  code: string;
  name: string;
  unit: string;
  category?: string;
  spec?: string;
  qty?: number;
};

export function ItemPicker({
  items,
  value,
  onChange,
  placeholder = "Pilih atau cari barang",
}: {
  items: PickerItem[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  const selected = items.find((item) => String(item.id) === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matched = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => `${item.code} ${item.name} ${item.spec ?? ""}`.toLowerCase().includes(needle));
  }, [items, query]);
  const shown = matched.slice(0, 80);
  const hidden = matched.length - shown.length;

  return (
    <div className="relative">
      <input
        className="control"
        placeholder={placeholder}
        value={open ? query : selected ? `${selected.code} · ${selected.name}` : ""}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(event) => {
          setOpen(true);
          setQuery(event.target.value);
          if (!event.target.value) onChange("");
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (shown[0]) {
              onChange(String(shown[0].id));
              setQuery("");
              setOpen(false);
            }
          }
        }}
      />
      {open ? (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-[#e4d9c8] bg-white shadow-lg">
          {shown.length === 0 ? <li className="px-3 py-2 text-sm text-[#6f675d]">Tidak ada barang</li> : null}
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="flex w-full cursor-pointer items-start justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[#f6f1e6]"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(String(item.id));
                  setOpen(false);
                }}
              >
                <span>
                  <span className="font-mono text-xs text-[#6f675d]">{item.code}</span>
                  <span className="mt-0.5 block">{item.name}</span>
                </span>
                <span className="shrink-0 text-xs text-[#6f675d]">
                  {item.qty != null ? `${formatQty(item.qty)} ${unitLabel(item.unit)}` : unitLabel(item.unit)}
                </span>
              </button>
            </li>
          ))}
          {hidden > 0 ? <li className="px-3 py-2 text-xs text-[#6f675d]">Masih ada {hidden} barang. Perjelas pencarian.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect } from "react";

export function buttonClass(variant: "primary" | "ghost" | "danger" = "primary") {
  const base =
    "inline-flex cursor-pointer items-center justify-center rounded-md px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50";
  if (variant === "ghost") return `${base} border border-[#e4d9c8] bg-white hover:bg-[#f7f1e6]`;
  if (variant === "danger") return `${base} bg-[#9f221b] text-white hover:bg-[#7f1b16]`;
  return `${base} bg-[#c2410c] text-white hover:bg-[#9a3412]`;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return <button className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · Site Warehouse`;
  }, [title]);

  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-[#6f675d]">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Banner({ tone, children }: { tone: "error" | "ok"; children: React.ReactNode }) {
  const toneClass =
    tone === "error"
      ? "border-[#f0c4c0] bg-[#fdf2f1] text-[#8f1d16]"
      : "border-[#b7e0d2] bg-[#f1faf6] text-[#0f6e56]";
  return <div className={`mb-4 rounded-md border px-3 py-2 text-sm ${toneClass}`}>{children}</div>;
}

export function Badge({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "danger" | "neutral";
  children: React.ReactNode;
}) {
  const tones = {
    ok: "bg-[#e5f6ef] text-[#0f6e56]",
    warn: "bg-[#f8efd2] text-[#8a5a00]",
    danger: "bg-[#fde8e6] text-[#9f221b]",
    neutral: "bg-[#efe8dc] text-[#5c564c]",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[#6f675d]">{hint}</span> : null}
    </label>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#14171c]/55 p-4 sm:p-8"
      onMouseDown={onClose}
    >
      <div
        className={`my-4 w-full rounded-xl border border-[#e4d9c8] bg-[#fffdf8] shadow-xl ${wide ? "max-w-4xl" : "max-w-lg"}`}
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e4d9c8] px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer text-sm text-[#6f675d]">
            Tutup
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#d9cdb8] bg-[#fffdf8] px-5 py-10 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#6f675d]">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[#e4d9c8] bg-[#fffdf8]">
      <header className="flex items-center justify-between gap-3 border-b border-[#e4d9c8] px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

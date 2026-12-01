"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Banner, Button, Field } from "@/components/ui";

function nextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "/";
  return value;
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(body.error || "Gagal masuk");
        return;
      }
      window.location.assign(nextPath(searchParams.get("next")));
    } catch {
      setError("Gagal masuk");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form className="w-full max-w-sm rounded-xl border border-[#e4d9c8] bg-[#fffdf8] p-6" onSubmit={submit}>
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Site Warehouse</h1>
          <p className="mt-1 text-sm text-[#6f675d]">Masuk untuk mencatat barang dan stok.</p>
        </div>
        {error ? <Banner tone="error">{error}</Banner> : null}
        <div className="space-y-3">
          <Field label="Nama pengguna">
            <input
              className="control"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </Field>
          <Field label="Kata sandi">
            <input
              className="control"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
        </div>
        <Button className="mt-5 w-full" type="submit" disabled={saving}>
          {saving ? "Memeriksa..." : "Masuk"}
        </Button>
        <p className="mt-6 text-center text-[11px] tracking-wide text-[#8f877c]">Simplo by Lumbatech</p>
      </form>
    </div>
  );
}

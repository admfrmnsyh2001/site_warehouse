"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { formatDate, jakartaParts } from "@/lib/format";
import type { Project } from "@/lib/types";
import { Banner, EmptyState } from "./ui";

const STORAGE_KEY = "site-warehouse.projectId";

const SECTIONS = [
  {
    label: "Proses",
    items: [
      { href: "/penerimaan", label: "Barang masuk" },
      { href: "/pengeluaran", label: "Barang keluar" },
      { href: "/", label: "Stok" },
    ],
  },
  {
    label: "Data",
    items: [{ href: "/barang", label: "Barang" }],
  },
];

type ProjectContextValue = {
  projects: Project[];
  project: Project | null;
  projectId: number | null;
  ready: boolean;
  error: string | null;
  setProjectId: (id: number) => void;
  reloadProjects: () => Promise<Project[]>;
};

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function useProject() {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("useProject harus dipakai di dalam Shell");
  return value;
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectIdState] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const projectsLoaded = useRef(false);
  const project = projects.find((item) => item.id === projectId) ?? null;

  const reloadProjects = useCallback(async () => {
    const data = await api<{ projects: Project[] }>("/api/projects");
    setProjects(data.projects);
    return data.projects;
  }, []);

  useEffect(() => {
    if (pathname === "/login" || projectsLoaded.current) return;
    let cancel = false;
    api<{ projects: Project[] }>("/api/projects")
      .then((data) => {
        if (cancel) return;
        projectsLoaded.current = true;
        setProjects(data.projects);
        setError(null);
        const stored = Number(window.localStorage.getItem(STORAGE_KEY));
        const match = data.projects.find((item) => item.id === stored);
        const fallback = data.projects.find((item) => item.status === "active") ?? data.projects[0];
        setProjectIdState((match ?? fallback)?.id ?? null);
        setReady(true);
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setError(err instanceof Error ? err.message : "Gagal memuat proyek");
        setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [pathname]);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const setProjectId = useCallback((id: number) => {
    window.localStorage.setItem(STORAGE_KEY, String(id));
    setProjectIdState(id);
  }, []);

  const today = formatDate(jakartaParts().date);

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.assign("/login");
  }

  if (pathname === "/login") return children;

  return (
    <ProjectContext.Provider value={{ projects, project, projectId, ready, error, setProjectId, reloadProjects }}>
      <div className="min-h-screen">
        {navOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-[#14171c]/40 md:hidden"
            aria-label="Tutup menu"
            onClick={() => setNavOpen(false)}
          />
        ) : null}
        <aside
          className={`no-print fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#14171c] text-[#d9d1c5] transition-transform ${
            navOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          }`}
        >
          <div className="flex items-center gap-3 px-4 py-5">
            <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
              <rect x="1" y="1" width="9" height="9" fill="#c2410c" />
              <rect x="12" y="1" width="9" height="9" fill="#e7d7c3" />
              <rect x="1" y="12" width="20" height="9" fill="#fffdf8" />
            </svg>
            <div>
              <div className="text-sm font-semibold tracking-wide text-white">Site Warehouse</div>
              <div className="text-[11px] text-[#9a9286]">Material di lapangan</div>
            </div>
          </div>
          <nav className="mt-2 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
            {SECTIONS.map((section) => (
              <div key={section.label}>
                <div className="px-3 pb-1 text-[11px] uppercase tracking-[0.14em] text-[#8f877c]">{section.label}</div>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`block rounded-md border-l-2 px-3 py-2 text-sm ${
                          active
                            ? "border-[#e25b2a] bg-white/5 font-medium text-white"
                            : "border-transparent text-[#c9c1b4] hover:bg-white/5"
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <div className="px-5 py-4 text-[11px] tracking-wide text-[#8f877c]">Simplo by Lumbatech</div>
        </aside>
        <div className="print-main md:pl-[260px]">
          <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-[#e4d9c8] bg-[#f3efe6]/95 px-4 py-3 backdrop-blur md:px-8">
            <button
              type="button"
              className="cursor-pointer rounded-md border border-[#e4d9c8] bg-white px-3 py-2 text-sm md:hidden"
              onClick={() => setNavOpen(true)}
            >
              Menu
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">Site Warehouse</div>
              <div className="truncate text-xs text-[#6f675d]">Barang masuk, barang keluar, dan stok</div>
            </div>
            <div className="hidden text-xs text-[#6f675d] lg:block">{today}</div>
            <a
              href="/panduan.pdf"
              download="Panduan Site Warehouse.pdf"
              className="rounded-md border border-[#e4d9c8] bg-white px-3 py-2 text-sm"
            >
              Unduh panduan
            </a>
            <button
              type="button"
              className="cursor-pointer rounded-md border border-[#e4d9c8] bg-white px-3 py-2 text-sm"
              onClick={() => void logout()}
            >
              Keluar
            </button>
          </header>
          <main className="px-4 py-6 md:px-8">{children}</main>
        </div>
      </div>
    </ProjectContext.Provider>
  );
}

export function ProjectGate({ children }: { children: (project: Project) => React.ReactNode }) {
  const { project, ready, error } = useProject();
  if (!ready) return <p className="text-sm text-[#6f675d]">Memuat proyek...</p>;
  if (!project) {
    if (error) return <Banner tone="error">{error}</Banner>;
    return (
      <EmptyState title="Data belum siap" body="Muat ulang halaman. Stok dicatat di satu gudang." />
    );
  }
  return <>{children(project)}</>;
}

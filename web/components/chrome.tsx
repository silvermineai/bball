"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const TABS = [["/", "Games"], ["/teams", "Teams"], ["/leaders", "Leaders"], ["/vegas", "Vs Vegas"]] as const;
export function Nav() {
  const path = usePathname();
  const on = (h: string) => (h === "/" ? path === "/" || path.startsWith("/game") : path.startsWith(h) || (h === "/teams" && path.startsWith("/team")) || (h === "/leaders" && path.startsWith("/player")));
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:p-0">
      {TABS.map(([h, t]) => (
        <Link key={h} href={h} aria-current={on(h) ? "page" : undefined}
          className={`flex min-h-14 flex-1 items-center justify-center px-2 text-center text-sm font-semibold leading-tight md:min-h-10 md:flex-none md:px-3 md:text-base ${on(h) ? "text-key" : "text-soft hover:text-ink"}`}>{t}</Link>
      ))}
    </nav>
  );
}

type Hits = { teams: { id: number; name: string; mascot: string; rank: number }[]; players: { id: number; name: string; team: string; ovr: number | null }[] };
export function Search() {
  const [q, setQ] = useState(""), [hits, setHits] = useState<Hits | null>(null);
  const box = useRef<HTMLDivElement>(null), path = usePathname();
  useEffect(() => { setQ(""); setHits(null); }, [path]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits(null); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then(setHits).catch(() => {}), 120);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setHits(null); };
    addEventListener("pointerdown", close); return () => removeEventListener("pointerdown", close);
  }, []);
  const none = hits && !hits.teams.length && !hits.players.length;
  return (
    <div ref={box} className="relative ml-auto w-full sm:w-72" onKeyDown={(e) => e.key === "Escape" && setHits(null)}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a team or player" aria-label="Find a team or player"
        className="h-11 w-full rounded-full border border-line bg-card px-4 text-base placeholder:text-soft" />
      {hits && (
        <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-xl">
          {hits.teams.map((t) => <Link prefetch={false} key={t.id} href={`/team/${t.id}`} className="flex justify-between px-4 py-2.5 hover:bg-key-soft"><b>{t.name}</b><span className="text-soft">No. {t.rank}</span></Link>)}
          {hits.players.map((p) => <Link prefetch={false} key={p.id} href={`/player/${p.id}`} className="flex justify-between gap-3 px-4 py-2.5 hover:bg-key-soft"><span>{p.name}</span><span className="text-soft">{p.team}</span></Link>)}
          {none && <p className="px-4 py-2.5 text-soft">No team or player matches “{q}”.</p>}
        </div>
      )}
    </div>
  );
}

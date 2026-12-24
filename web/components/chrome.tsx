"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Face, Logo } from "./pics";

const TABS = [
  ["/", "Scores", "M3 5h18v14H3zM12 5v14M6.500 10v4M17.500 10v4"], ["/teams", "Rankings", "M4 20V11h4v9zM10 20V4h4v16zM16 20v-6h4v6z"],
  ["/leaders", "Leaders", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"], ["/vegas", "Vs Vegas", "M3 17l6-6 4 4 8-9M15 6h6v6"],
] as const;
export function Nav() {
  const path = usePathname();
  const on = (h: string) => (h === "/" ? path === "/" || path.startsWith("/game") : path.startsWith(h) || (h === "/teams" && path.startsWith("/team")) || (h === "/leaders" && path.startsWith("/player")));
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/15 bg-black pb-[env(safe-area-inset-bottom)] md:static md:h-full md:border-0 md:p-0">
      {TABS.map(([h, t, d]) => (
        <Link key={h} href={h} aria-current={on(h) ? "page" : undefined}
          className={`navtype relative flex h-15 flex-1 flex-col items-center justify-center gap-1 text-base md:h-full md:flex-none md:px-4 md:text-[1.4rem] ${on(h) ? "text-white after:absolute after:inset-x-3 after:top-0 after:h-1 after:bg-[#d6001c] md:after:bottom-0 md:after:top-auto" : "text-white/65 hover:text-white"}`}>
          <svg viewBox="0 0 24 24" className="size-5 md:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d={d} /></svg>{t}</Link>
      ))}
    </nav>
  );
}

/** "Silvermine" with "Hoops" on a slanted red block. */
export const Wordmark = () => (
  <Link prefetch={false} href="/" aria-label="Silvermine Hoops, home" className="display flex shrink-0 items-center gap-2 text-[1.7rem] text-white md:text-[2rem]">
    <span className="hidden lg:inline">Silvermine</span><span className="inline-block -skew-x-12 bg-[#d6001c] px-3 pb-[.18em] pt-[.2em]"><span className="inline-block skew-x-12">Hoops</span></span>
  </Link>
);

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
    <div ref={box} className="relative ml-auto w-full max-w-72" onKeyDown={(e) => e.key === "Escape" && setHits(null)}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a team or player" aria-label="Find a team or player"
        className="h-10 w-full rounded-full border border-transparent bg-white/15 px-4 text-base text-white placeholder:text-white/65 focus:bg-white/25" />
      {hits && (
        <div className="absolute right-0 top-12 z-50 w-full min-w-72 overflow-hidden rounded-xl border border-line bg-card py-1 text-ink shadow-2xl">
          {hits.teams.map((t) => <Link prefetch={false} key={t.id} href={`/team/${t.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-floor"><Logo id={t.id} size={28} /><b>{t.name}</b><span className="ml-auto text-sm text-soft">No. {t.rank}</span></Link>)}
          {hits.players.map((p) => <Link prefetch={false} key={p.id} href={`/player/${p.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-floor"><Face id={p.id} size={28} /><span className="truncate">{p.name}</span><span className="ml-auto truncate text-sm text-soft">{p.team}</span></Link>)}
          {none && <p className="px-4 py-2.5 text-soft">No team or player matches “{q}”.</p>}
        </div>
      )}
    </div>
  );
}

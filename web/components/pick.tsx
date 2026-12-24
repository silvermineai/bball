"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { pays, pct, started, type Game, type Pick, type Side } from "@shared/core";

export function usePick(g: Game) {
  const [pick, setPick] = useState<Pick | null>(g.pick), [error, setError] = useState("");
  const [, refresh] = useTransition(), router = useRouter();
  const chance = g.marketWin ?? g.win ?? 0.5;
  async function choose(side: Side) {
    const next = pick?.side === side ? null : side, before = pick;
    setError(""); setPick(next && { side: next, pays: pays(next === "home" ? chance : 1 - chance), won: null });
    try {
      const r = await fetch("/api/pick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: g.id, side: next }) });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error);
      setPick(b.pick); refresh(() => router.refresh());
    } catch (e) { setPick(before); setError(e instanceof Error && e.message ? e.message : "Your pick didn’t save. Check the connection and tap again."); }
  }
  return { pick, choose, error, locked: started(g), worth: (s: Side) => pays(s === "home" ? chance : 1 - chance) };
}
const Check = () => <svg viewBox="0 0 12 12" className="size-3" aria-hidden><path d="M1.500 6.500 4.700 9.500 10.500 2.700" fill="none" stroke="currentColor" strokeWidth="2.200" /></svg>;

/** Compact pick button for a scoreboard row: shows the model's win chance, turns red when it is yours. */
export function PickPill({ g, side, p }: { g: Game; side: Side; p: ReturnType<typeof usePick> }) {
  const t = g[side], v = side === "home" ? g.win! : 1 - g.win!, mine = p.pick?.side === side;
  return (
    <button type="button" disabled={p.locked} aria-pressed={mine} onClick={() => p.choose(side)} aria-label={`Pick ${t.name}, ${pct(v)} to win, pays ${p.worth(side)}`}
      className={`press num relative z-10 flex h-9 min-w-19 items-center justify-center gap-1.5 rounded-full border-2 px-3 text-xl ${mine ? "border-key bg-key text-white dark:text-black" : p.locked ? "border-transparent" : "border-line hover:border-ink"}`}>
      {mine && <span className="stamp"><Check /></span>}{pct(v)}
    </button>
  );
}

/** Two large pick buttons for the poster. */
export function PosterPicks({ game: g }: { game: Game }) {
  const p = usePick(g);
  if (g.win === null) return null;
  if (p.locked && !p.pick) return null;
  const b = (side: Side) => { const mine = p.pick?.side === side, other = p.pick && !mine; return (
    <button key={side} type="button" disabled={p.locked} aria-pressed={mine} onClick={() => p.choose(side)}
      className={`press navtype flex h-13 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-5 text-xl md:text-2xl ${mine ? "bg-[#d6001c] text-white" : other ? "bg-white/20 text-white" : "bg-white text-black hover:bg-white/85"}`}>
      {mine && <span className="stamp"><Check /></span>}<span className="truncate">{mine ? (p.pick!.won === null ? "You have" : p.pick!.won ? "You hit" : "You missed") : "Pick"} {g[side].abbr}</span>
      <span className="text-base font-bold opacity-75">{mine && p.pick!.won ? "+" : ""}{mine ? p.pick!.pays : p.worth(side)} pts</span>
    </button>); };
  return <div><div className="mx-auto flex max-w-lg gap-3">{b("away")}{b("home")}</div>{p.error && <p role="alert" className="mt-2 text-center text-sm">{p.error}</p>}</div>;
}

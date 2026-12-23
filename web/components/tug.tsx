"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { duel, pays, pct, started, type Game, type Pick, type Side } from "@shared/core";

/** The two schools pulling on one bar. The split is the model's win chance, the notch is Vegas, and each half is a pick button. */
export function Tug({ game: g, big = false }: { game: Game; big?: boolean }) {
  const [pick, setPick] = useState<Pick | null>(g.pick), [error, setError] = useState("");
  const [, refresh] = useTransition(), router = useRouter();
  const c = duel(g.home, g.away), locked = started(g);
  if (g.win === null) return <p className="text-sm text-soft">No prediction. One of these teams is outside Division I.</p>;
  const away = 1 - g.win, share = Math.min(0.8, Math.max(0.2, away));
  const chance = g.marketWin ?? g.win;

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
  const half = (side: Side) => {
    const t = side === "home" ? g.home : g.away, mine = pick?.side === side, p = side === "home" ? g.win! : away;
    return (
      <button type="button" disabled={locked} onClick={() => choose(side)} aria-pressed={mine}
        aria-label={`Pick ${t.name}, ${pct(p)} to win`}
        className={`half flex min-w-0 items-center gap-2 px-3 disabled:cursor-default ${side === "home" ? "flex-row-reverse" : ""}`}
        style={{ flexBasis: `${(side === "home" ? 1 - share : share) * 100}%`, background: c[side], color: side === "home" ? c.onHome : c.onAway }}>
        <span className={`wide ${big ? "text-3xl md:text-5xl" : "text-xl"}`}>{pct(p)}</span>
        {mine && <span className="stamp truncate rounded-sm border-2 border-current px-1.5 py-0.5 text-xs font-bold leading-none">{pick!.won === null ? `Your pick, pays ${pick!.pays}` : pick!.won ? `Hit, +${pick!.pays}` : "Missed"}</span>}
      </button>
    );
  };
  const notch = g.marketWin === null ? null : Math.min(0.97, Math.max(0.03, 1 - g.marketWin));
  // The bar is stretched so a lopsided game still leaves a tappable underdog; place the notch on that same scale.
  const at = notch === null ? null : notch <= away ? (notch / away) * share : share + ((notch - away) / (1 - away)) * (1 - share);
  return (
    <div>
      <div className={`relative flex ${big ? "h-20 md:h-24" : "h-13"} overflow-hidden rounded-md`}>
        {half("away")}{half("home")}
        {at !== null && <svg aria-hidden viewBox="0 0 14 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-y-0 h-full w-3.5 -translate-x-1/2" style={{ left: `${at * 100}%` }}><path d="M0,0H14L7,20ZM0,100H14L7,80Z" fill="#fff" stroke="#141a33" strokeWidth="1.500" vectorEffect="non-scaling-stroke" /></svg>}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}
    </div>
  );
}

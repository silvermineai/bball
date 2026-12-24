"use client";
import Link from "next/link";
import { duel, pct, spreadText, tipText, type Game, type Side } from "@shared/core";
import { Clock } from "./clock";
import { Logo } from "./pics";
import { PickPill, usePick } from "./pick";

/** One game on the scoreboard. The whole cell opens the matchup; the pills pick a winner. */
export function GameCard({ game: g }: { game: Game }) {
  const p = usePick(g), c = duel(g.home, g.away), known = g.win !== null, gap = g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : 0;
  const winner: Side | null = g.final ? (g.hs! > g.as! ? "home" : "away") : null;
  const row = (side: Side) => {
    const t = g[side], lost = winner && winner !== side, mine = p.pick?.side === side;
    return (
      <div className="flex h-11 items-center gap-3">
        <Logo id={t.id} size={34} />
        <span className={`min-w-0 flex-1 truncate text-[1.06rem] font-bold tracking-tight ${lost ? "text-soft" : ""}`}>
          {t.rank && t.rank <= 25 ? <span className="mr-1 text-xs font-semibold text-soft">{t.rank}</span> : null}{t.name}<span className="ml-2 text-xs font-normal text-soft">{t.w}–{t.l}</span></span>
        {g.final ? <>
          {mine && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${p.pick!.won ? "bg-good text-white dark:text-black" : "bg-line text-soft"}`}>{p.pick!.won ? `Hit +${p.pick!.pays}` : "Missed"}</span>}
          <span className={`num w-11 text-right text-3xl ${lost ? "text-soft" : ""}`}>{side === "home" ? g.hs : g.as}</span></>
          : known ? <PickPill g={g} side={side} p={p} /> : null}
      </div>
    );
  };
  return (
    <article className="group relative flex flex-col px-4 pb-3.5 pt-3 md:px-5">
      <div className="mb-1 flex items-center justify-between gap-3 text-xs">
        <b><Clock tip={g.tip} tbd={g.tbd} final={g.final} initial={tipText({ ...g, tbd: true })} /></b>
        <span className="truncate text-soft">{g.final && known && !g.win ? "" : g.neutral ? `Neutral${g.tv ? `, ${g.tv}` : ""}` : g.tv ?? ""}</span>
      </div>
      {row("away")}{row("home")}
      {known ? <>
        <div className="relative mt-2.5 flex h-1.5 overflow-hidden rounded-full" aria-hidden><span className="bar" style={{ width: `${(1 - g.win!) * 100}%`, "--c": c.away } as React.CSSProperties} /><span className="bar ml-0.5 flex-1" style={{ "--c": c.home } as React.CSSProperties} /></div>
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-xs text-soft">
          <span>Model <b className="text-ink">{spreadText(g.model!, g.home, g.away)}</b></span>
          <span>{g.market === null ? (g.home.div > 1 ? "" : "No line yet") : <>Vegas <b className="text-vegas">{spreadText(g.market, g.home, g.away)}</b></>}</span>
          {gap >= 3 && <span className="ml-auto font-semibold text-ink">{gap.toFixed(1)} apart</span>}</p></>
        : <p className="mt-2 text-xs text-soft">{g.home.div && g.away.div ? "Not predicted: these teams play in different divisions." : "Not predicted: one team is outside the NCAA."}</p>}
      {p.error && <p role="alert" className="mt-1 text-sm text-bad">{p.error}</p>}
      <Link prefetch={false} href={`/game/${g.id}`} className="absolute inset-0 transition-shadow group-hover:shadow-[inset_0_-3px_0_var(--key)]" aria-label={`${g.away.name} ${g.neutral ? "versus" : "at"} ${g.home.name} matchup${known ? `, ${g.home.name} ${pct(g.win!)} to win` : ""}`} />
    </article>
  );
}

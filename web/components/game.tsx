import Link from "next/link";
import { pct, spreadText, tipText, type Game, type Profile, type Tally, type Team } from "@shared/core";
import { Clock } from "./clock";
import { Tug } from "./tug";

const Name = ({ t, side }: { t: Team; side: "l" | "r" }) => (
  <span className={`min-w-0 ${side === "r" ? "text-right" : ""}`}>
    <span className="wide block text-[1.02rem] leading-tight [overflow-wrap:anywhere]">{t.name}</span>
    <span className="text-sm text-soft">{t.rank ? `No. ${t.rank}, ` : ""}{t.w}–{t.l}</span>
  </span>
);
export function GameCard({ game: g }: { game: Game }) {
  const gap = g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : 0;
  return (
    <article className="flex flex-col gap-3 rounded-xl bg-card p-4">
      <Link prefetch={false} href={`/game/${g.id}`} className="grid grid-cols-[1fr_auto_1fr] items-start gap-3" aria-label={`${g.away.name} ${g.neutral ? "versus" : "at"} ${g.home.name} matchup`}>
        <Name t={g.away} side="l" />
        <span className="pt-0.5 text-center text-sm">
          {g.final ? <><b className="wide whitespace-nowrap text-lg">{g.as}–{g.hs}</b><br /><span className="text-soft">Final</span></> : <><b className="whitespace-nowrap"><Clock tip={g.tip} tbd={g.tbd} final={g.final} initial={tipText({ ...g, tbd: true })} /></b><br /><span className="text-soft">{g.neutral ? "Neutral" : g.tv ?? " "}</span></>}
        </span>
        <Name t={g.home} side="r" />
      </Link>
      <div className="mt-auto"><Tug key={`${g.id}${g.pick?.side}${g.pick?.won}`} game={g} /></div>
      {g.model !== null && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
          <span>Model <b>{spreadText(g.model, g.home, g.away)}</b></span>
          {gap >= 3 && <span className="font-semibold text-ball">{gap.toFixed(1)} points apart</span>}
          <span>{g.market === null ? <span className="text-soft">No Vegas line yet</span> : <>Vegas <b>{spreadText(g.market, g.home, g.away)}</b></>}</span>
        </div>
      )}
    </article>
  );
}

const Rec = ({ who, t, strong }: { who: string; t: Tally; strong?: boolean }) => (
  <div><dt className="text-sm text-soft">{who}</dt><dd className={`wide text-2xl ${strong ? "text-key" : ""}`}>{t.right}–{t.games - t.right}</dd></div>
);
/** Season-long race: you, the model and Vegas on the games you picked. */
export function Race({ p }: { p: Profile }) {
  const done = (p.xp - p.floor) / (p.next - p.floor);
  return (
    <section aria-label="Your season" className="grid gap-x-10 gap-y-4 rounded-xl bg-card p-4 md:grid-cols-[1.2fr_1fr] md:items-center md:px-6">
      <div>
        <p className="flex items-baseline justify-between gap-3"><span><b className="wide text-lg">{p.title}</b> <span className="text-soft">Level {p.level}</span></span><span className="text-sm text-soft">{p.next - p.xp} points to level {p.level + 1}</span></p>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-key-soft" role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to next level"><div className="h-full bg-key" style={{ width: `${Math.max(done * 100, 2)}%` }} /></div>
        <p className="mt-2 text-sm text-soft">{p.you.games + p.open === 0 ? "Tap a team’s side of the bar to pick it. Underdogs pay more. Picks lock at tip." : `${p.streak > 1 ? `${p.streak} straight correct. ` : ""}${p.open ? `${p.open} ${p.open === 1 ? "pick" : "picks"} waiting on a result. ` : ""}${p.xp} points this season.`}</p>
      </div>
      <dl className="grid grid-cols-3 gap-4"><Rec who="You" t={p.you} strong /><Rec who="Model" t={p.model} /><Rec who="Vegas" t={p.vegas} /></dl>
    </section>
  );
}
export { pct };

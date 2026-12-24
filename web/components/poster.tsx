import Link from "next/link";
import { dayText, duel, pct, spreadText, type Game, type Team } from "@shared/core";
import type { Star } from "@/lib/db";
import { Clock } from "./clock";
import { BigLogo, Cutout, hasPhoto } from "./pics";
import { PosterPicks } from "./pick";

/** Shrinks long school names so both fit on one line of the poster. */
export const fit = (...names: string[]) => { const n = Math.max(...names.map((s) => s.length)); return n <= 8 ? 1 : Math.max(0.42, 8.6 / n); };
const last = (n: string) => n.replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" ").slice(1).join(" ") || n;

/** The matchup poster: two schools, two stars, one slanted seam. */
export function Poster({ game: g, stars, lead, linked = false }: { game: Game; stars: { home: Star | null; away: Star | null }; lead?: string; linked?: boolean }) {
  const c = duel(g.home, g.away), k = fit(g.home.name, g.away.name), known = g.win !== null;
  const proj = known && g.total !== null ? { home: Math.round((g.total + g.model!) / 2), away: Math.round((g.total - g.model!) / 2) } : null;
  const side = (s: "home" | "away") => {
    const l = s === "away", st = stars[s], photo = st && hasPhoto(st.id);
    return <>
      <div className={`absolute inset-0 ${l ? "half-l" : "half-r"}`} style={{ background: c[s] }}>
        <BigLogo id={g[s].id} className={photo || g[s].div < 2 ? `absolute top-1/2 h-[125%] w-auto -translate-y-1/2 opacity-[.17] ${l ? "-left-[9%]" : "-right-[9%]"}` : `absolute top-[13%] h-[34%] w-auto md:top-[16%] md:h-[52%] ${l ? "left-[24%] -translate-x-1/2 md:left-[20%]" : "right-[24%] translate-x-1/2 md:right-[20%]"}`} />
        <div className="lit absolute inset-0" />
      </div>
      {photo && <Cutout id={st.id} className={`fade-b absolute bottom-[45%] h-[42%] w-auto md:bottom-0 md:h-[80%] ${l ? "in-l left-[24%] -translate-x-1/2 md:left-[17%]" : "in-r right-[24%] translate-x-1/2 md:right-[17%]"}`} />}
    </>;
  };
  const name = (t: Team, s: "home" | "away") => (
    <Link prefetch={false} href={linked ? `/game/${g.id}` : t.div ? `/team/${t.id}` : "#"} className="display block whitespace-nowrap drop-shadow-[0_2px_16px_rgb(0_0_0/.55)]" style={{ fontSize: `calc(clamp(4.2rem, 11.5vw, 10rem) * ${k})` }}>{t.name}
      {g.final && <span className="ml-[.25em]">{s === "home" ? g.hs : g.as}</span>}</Link>);
  const Title = linked ? "h2" : "h1";
  return (
    <section className="relative isolate overflow-hidden bg-black text-white">
      {side("away")}{side("home")}
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/85 via-black/45 to-transparent md:hidden" />
      <div className="absolute inset-x-0 bottom-0 hidden h-2/5 bg-gradient-to-t from-black/90 to-transparent md:block" />
      <div className="absolute inset-0 hidden md:block md:bg-[radial-gradient(42%_75%_at_50%_62%,rgb(0_0_0/.62),transparent)]" />
      <div className="wrap relative flex min-h-[36rem] flex-col justify-end pb-6 pt-6 text-center md:min-h-[35rem] md:pb-9">
        <p className="mb-auto text-sm font-semibold drop-shadow md:text-base">{lead && <span className="mr-2 rounded bg-white px-2 py-1 text-xs font-bold text-black">{lead}</span>}{dayText(g.date, true)}, <Clock tip={g.tip} tbd={g.tbd} final={g.final} initial={g.tbd ? "time TBD" : "Final"} />{g.tv ? `, ${g.tv}` : ""}{!linked && g.venue ? <span className="mt-1 block font-normal text-white/80">{g.venue}{g.neutral ? " (neutral floor)" : ""}</span> : null}</p>
        <Title className="mt-72 md:mt-16">{name(g.away, "away")}<span className="display my-[.12em] block text-2xl text-white/75 md:text-4xl">{g.neutral ? "vs" : "at"}</span>{name(g.home, "home")}</Title>
        {known && <dl className="mx-auto mb-5 mt-5 grid w-full max-w-xl grid-cols-3 divide-x divide-white/25 md:mb-6 md:mt-6">
          {[["Model", spreadText(g.model!, g.home, g.away), `${pct(Math.max(g.win!, 1 - g.win!))} to win`], [g.final ? "Predicted" : "Projected", proj ? `${proj.away}–${proj.home}` : "–", `${g.away.abbr}–${g.home.abbr}`], ["Vegas", g.market === null ? (g.home.div > 1 ? "No lines" : "No line yet") : spreadText(g.market, g.home, g.away), g.marketWin === null ? (g.market !== null ? "" : g.home.div > 1 ? "Not offered here" : "Posts about a day out") : `${pct(Math.max(g.marketWin, 1 - g.marketWin))} to win`]].map(([t, v, s]) =>
            <div key={t} className="px-2"><dt className="text-xs text-white/75">{t}</dt><dd className="num mt-1 text-2xl md:text-3xl">{v}</dd><dd className="mt-1 text-xs text-white/75">{s}</dd></div>)}</dl>}
        <PosterPicks key={`${g.pick?.side}${g.pick?.won}`} game={g} />
        {(["away", "home"] as const).map((s) => { const st = stars[s]; return st && <Link key={s} prefetch={false} href={`/player/${st.id}`} className={`absolute bottom-8 hidden max-w-60 lg:block ${s === "away" ? "left-7 text-left" : "right-7 text-right"}`}><span className="display block text-4xl drop-shadow-[0_2px_8px_rgb(0_0_0/.7)]">{last(st.name)}</span><span className="mt-1 block text-sm drop-shadow">{st.ppg.toFixed(1)} points, {st.reb.toFixed(1)} rebounds</span></Link>; })}
      </div>
    </section>
  );
}

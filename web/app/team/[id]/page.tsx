import Link from "next/link";
import { notFound } from "next/navigation";
import { Head } from "@/components/game";
import { LineupLab } from "@/components/lab";
import { BigLogo, Cutout, Face, Logo } from "@/components/pics";
import { fit } from "@/components/poster";
import { teamPage, who } from "@/lib/db";
import { dayText, DIVISIONS, duel, FACTORS, ordinal, pct, signed, spreadText } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: teamPage("local", Number((await params).id))?.team.name ?? "Team not found" }; }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const d = teamPage((await who()).id, Number((await params).id));
  if (!d) notFound();
  const { team: t, players } = d, c = duel(t, { color: "5f6b85" }), done = d.games.filter((g) => g.final), next = d.games.filter((g) => !g.final);
  const star = [...players].filter((p) => p.g >= 3).sort((a, b) => b.ppg - a.ppg)[0];
  return (
    <>
      <section className="relative isolate overflow-hidden text-white" style={{ background: c.home }}>
        <BigLogo id={t.id} className="absolute -right-[12%] top-1/2 -z-10 h-[150%] w-auto -translate-y-1/2 opacity-20 md:right-[-4%]" />
        <div className="lit absolute inset-0 -z-10" />
        {star && <Cutout id={star.id} className="in-r absolute bottom-0 right-0 -z-10 h-[52%] w-auto max-md:hidden md:right-[4%] md:h-[88%]" />}
        <div className="wrap flex min-h-80 flex-col justify-end pb-7 pt-10 md:min-h-[26rem]">
          <Logo id={t.id} size={72} on="dark" />
          <h1 className="display mt-4 drop-shadow-[0_2px_14px_rgb(0_0_0/.5)]" style={{ fontSize: `calc(clamp(5rem, 13vw, 11rem) * ${fit(t.name)})` }}>{t.name}</h1>
          <p className="mt-2 text-white/85">{[t.mascot, t.conf, t.div > 1 && DIVISIONS[t.div]].filter(Boolean).join(", ")}</p>
          <dl className="mt-6 grid max-w-2xl grid-cols-3 gap-4 md:grid-cols-5">{[["Record", `${t.w}–${t.l}`], ["Conference", `${t.cw}–${t.cl}`], [t.div === 1 ? "National rank" : `D${t.div} rank`, String(t.rank)], ["Offense", signed(t.off)], ["Defense", signed(-t.def)]].map(([k, v]) => <div key={k}><dd className="num text-4xl md:text-5xl">{v}</dd><dt className="mt-1 text-xs text-white/80">{k}</dt></div>)}</dl>
        </div>
      </section>
      <div className="wrap mt-10 space-y-14">
        <section><Head sub={`Offense and defense above are points ${t.div === 1 ? "per 100 possessions" : "a game"} better than an average ${DIVISIONS[t.div]} team, adjusted for schedule.`}>Schedule</Head>
          <div className="grid items-start gap-4 md:grid-cols-2">
            <div className="panel p-5 md:p-6"><h3 className="mb-2 text-lg font-bold">Coming up</h3>{next.length ? <ul className="divide-y divide-line">{next.slice(0, 8).map((g) => { const h = g.home.id === t.id, o = h ? g.away : g.home; return <li key={g.id}><Link prefetch={false} href={`/game/${g.id}`} className="flex items-center gap-3 py-2.5 hover:underline"><Logo id={o.id} size={26} /><span className="min-w-0 flex-1 truncate">{g.neutral || h ? "vs" : "at"} <b>{o.name}</b></span><span className="text-xs text-soft">{dayText(g.date)}</span><span className="num w-12 text-right text-xl">{g.win === null ? "" : pct(h ? g.win : 1 - g.win)}</span></Link></li>; })}</ul> : <p className="text-soft">No games left on the schedule.</p>}</div>
            <div className="panel p-5 md:p-6"><h3 className="mb-2 text-lg font-bold">Results</h3>{done.length ? <ul className="divide-y divide-line">{[...done].reverse().slice(0, 8).map((g) => { const h = g.home.id === t.id, o = h ? g.away : g.home, w = g.hs! > g.as! === h; return <li key={g.id}><Link prefetch={false} href={`/game/${g.id}`} className="flex items-center gap-3 py-2.5 hover:underline"><b className={`num w-4 text-xl ${w ? "text-good" : "text-bad"}`}>{w ? "W" : "L"}</b><Logo id={o.id} size={26} /><span className="min-w-0 flex-1 truncate">{g.neutral || h ? "vs" : "at"} <b>{o.name}</b></span>{g.model !== null && <span className="hidden text-xs text-soft sm:inline">Model {spreadText(g.model, g.home, g.away, 0)}</span>}<span className="num w-16 text-right text-xl">{Math.max(g.hs!, g.as!)}–{Math.min(g.hs!, g.as!)}</span></Link></li>; })}</ul> : <p className="text-soft">No games played yet.</p>}</div>
          </div></section>
        {d.units.length > 0 && <section id="lineups" className="scroll-mt-20"><Head sub="Tap players to build a five. The projection is points better or worse than this team’s usual look. Trust the order more than the exact size.">Lineup lab</Head><div className="panel p-5 md:p-7"><LineupLab players={players} units={d.units} model={d.lineup} color={t.color} /></div></section>}
        <section><Head>Roster</Head><div className="panel overflow-x-auto px-5 py-2"><table className="w-full min-w-[38rem]"><thead className="text-xs text-soft"><tr><th className="py-2 text-left font-normal">Player</th>{["Rating", "Games", "Min", "Pts", "Reb", "Ast", "Next game"].map((h) => <th key={h} className="px-2 text-right font-normal">{h}</th>)}</tr></thead>
          <tbody>{!players.length && <tr><td colSpan={8} className="border-t border-line py-4 text-soft">No player stats have been published for this school yet.</td></tr>}{players.map((p) => <tr key={p.id} className="border-t border-line"><td className="py-2"><Link prefetch={false} href={`/player/${p.id}`} className="flex items-center gap-3 hover:underline"><Face id={p.id} color={t.color} size={44} /><span><b className="block leading-tight">{p.name}</b><span className="text-xs text-soft">{p.jersey ? `#${p.jersey} ` : ""}{p.pos} {p.ht} {p.cls}</span></span></Link></td><td className="num px-2 text-right text-2xl">{p.ovr ?? "–"}</td><td className="px-2 text-right">{p.g}</td>{[p.mpg, p.ppg, p.pg.reb, p.pg.ast].map((v, i) => <td key={i} className="px-2 text-right">{v.toFixed(1)}</td>)}<td className="px-2 text-right">{p.proj ? `${p.proj[1].toFixed(0)} pts` : "–"}</td></tr>)}</tbody></table></div></section>
        {t.ff && <section><Head sub={`Rank out of ${t.of} in ${DIVISIONS[t.div]}. A longer bar is better.`}>Style of play</Head><div className="grid gap-4 md:grid-cols-2">{([["With the ball", t.ff.o], ["On defense", t.ff.d]] as const).map(([h, f]) => <div key={h} className="panel p-5 md:p-6"><h3 className="mb-2 text-lg font-bold">{h}</h3>{f.map(([v, r], i) => <div key={i} className="border-t border-line py-3"><p className="flex items-baseline justify-between"><span className="font-semibold">{FACTORS[i]}</span><span><span className="num text-2xl">{v}</span> <span className="ml-1 inline-block w-10 text-right text-xs text-soft">{ordinal(r)}</span></span></p><span className="mt-2 block h-2 rounded-full bg-floor"><span className="bar block h-full rounded-full" style={{ width: `${((t.of + 1 - r) / t.of) * 100}%`, "--c": c.home } as React.CSSProperties} /></span></div>)}</div>)}</div></section>}
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { LineupLab } from "@/components/lab";
import { teamPage, who } from "@/lib/db";
import { dayText, duel, FACTORS, ordinal, pct, signed, spreadText } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: teamPage("local", Number((await params).id))?.team.name ?? "Team not found" }; }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const d = teamPage((await who()).id, Number((await params).id));
  if (!d) notFound();
  const { team: t, players } = d, c = duel(t, { color: "5f6b85" }), done = d.games.filter((g) => g.final), next = d.games.filter((g) => !g.final);
  return (
    <div className="space-y-10">
      <section className="rounded-xl p-5 md:p-8" style={{ background: c.home, color: c.onHome }}>
        <h1 className="wide text-4xl md:text-6xl">{t.name}</h1><p className="text-lg">{t.mascot}{t.conf ? `, ${t.conf}` : ""}</p>
        <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-5">{[["Record", `${t.w}–${t.l}`], ["Conference", `${t.cw}–${t.cl}`], ["National rank", String(t.rank)], ["Offense", signed(t.off)], ["Defense", signed(-t.def)]].map(([k, v]) => <div key={k}><dt className="opacity-85">{k}</dt><dd className="wide text-3xl">{v}</dd></div>)}</dl>
        <p className="mt-3 text-sm opacity-85">Offense and defense are points per 100 possessions better than an average team, adjusted for schedule.</p>
      </section>
      <section id="lineups" className="scroll-mt-4"><h2 className="wide text-2xl">Lineup lab</h2><p className="mb-5 mt-1 max-w-prose text-soft">Tap players to build a five. The projection is points better or worse than this team’s usual look. Trust the order more than the exact size.</p><LineupLab players={players} units={d.units} model={d.lineup} /></section>
      <section><h2 className="wide mb-3 text-2xl">Roster</h2><div className="overflow-x-auto"><table className="w-full min-w-[34rem]"><thead className="text-sm text-soft"><tr><th className="text-left font-normal">Player</th>{["Rating", "Games", "Min", "Pts", "Reb", "Ast", "Next game"].map((h) => <th key={h} className="px-2 text-right font-normal">{h}</th>)}</tr></thead>
        <tbody>{players.map((p) => <tr key={p.id} className="border-t border-line"><td className="py-2.5"><Link prefetch={false} href={`/player/${p.id}`} className="font-semibold hover:text-key">{p.name}</Link> <span className="text-sm text-soft">{p.pos} {p.ht} {p.cls}</span></td><td className="wide px-2 text-right">{p.ovr ?? "–"}</td><td className="px-2 text-right">{p.g}</td>{[p.mpg, p.ppg, p.pg.reb, p.pg.ast].map((v, i) => <td key={i} className="px-2 text-right">{v.toFixed(1)}</td>)}<td className="px-2 text-right">{p.proj ? `${p.proj[1].toFixed(0)} pts` : "–"}</td></tr>)}</tbody></table></div></section>
      {t.ff && <section><h2 className="wide mb-3 text-2xl">Style</h2><div className="grid gap-x-10 gap-y-6 md:grid-cols-2">{([["With the ball", t.ff.o], ["On defense", t.ff.d]] as const).map(([h, f]) => <div key={h}><h3 className="mb-2 font-bold">{h}</h3>{f.map(([v, r], i) => <div key={i} className="grid grid-cols-[8.5rem_1fr_7rem] items-center gap-3 py-1.5"><span>{FACTORS[i]}</span><span className="h-2.5 rounded bg-line"><span className="block h-full rounded bg-key" style={{ width: `${((366 - r) / 365) * 100}%` }} /></span><span className="text-right">{v} <span className="text-sm text-soft">({ordinal(r)})</span></span></div>)}</div>)}</div></section>}
      <section className="grid gap-8 md:grid-cols-2">
        <div><h2 className="wide mb-2 text-2xl">Coming up</h2>{next.length ? <ul className="divide-y divide-line">{next.slice(0, 12).map((g) => { const h = g.home.id === t.id, o = h ? g.away : g.home; return <li key={g.id}><Link prefetch={false} href={`/game/${g.id}`} className="flex justify-between gap-3 py-2.5 hover:text-key"><span><span className="inline-block w-24 text-soft">{dayText(g.date)}</span>{g.neutral ? "vs" : h ? "vs" : "at"} <b>{o.name}</b></span><span>{g.win === null ? "" : pct(h ? g.win : 1 - g.win)}</span></Link></li>; })}</ul> : <p className="text-soft">No games left on the schedule.</p>}</div>
        <div><h2 className="wide mb-2 text-2xl">Results</h2>{done.length ? <ul className="divide-y divide-line">{[...done].reverse().map((g) => { const h = g.home.id === t.id, o = h ? g.away : g.home, w = g.hs! > g.as! === h; return <li key={g.id}><Link prefetch={false} href={`/game/${g.id}`} className="flex justify-between gap-3 py-2.5 hover:text-key"><span><b className={w ? "text-good" : "text-bad"}>{w ? "Won" : "Lost"}</b> {g.neutral ? "vs" : h ? "vs" : "at"} {o.name}</span><span>{Math.max(g.hs!, g.as!)}–{Math.min(g.hs!, g.as!)} {g.model !== null && <span className="text-sm text-soft">(model {spreadText(g.model, g.home, g.away, 0)})</span>}</span></Link></li>; })}</ul> : <p className="text-soft">No games played yet.</p>}</div>
      </section>
    </div>
  );
}

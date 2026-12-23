import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "@/components/clock";
import { ShotPicker } from "@/components/court";
import { Tug } from "@/components/tug";
import { matchup, who } from "@/lib/db";
import { dayText, duel, FACTORS, gamePlan, ordinal, pct, projectLine, signed, spreadText, type Factor, type Game, type Team } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const m = matchup("local", Number((await params).id));
  return { title: m ? `${m.game.away.name} ${m.game.neutral ? "vs" : "at"} ${m.game.home.name}` : "Game not found" };
}
const H = ({ children, sub }: { children: React.ReactNode; sub?: string }) => <><h2 className="wide text-2xl">{children}</h2>{sub && <p className="mb-4 mt-1 max-w-prose text-soft">{sub}</p>}</>;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const m = matchup((await who()).id, Number((await params).id));
  if (!m) notFound();
  const { game: g, home, away } = m, c = duel(g.home, g.away), known = g.model !== null && g.total !== null;
  const hp = known ? (g.total! + g.model!) / 2 : 0, ap = known ? (g.total! - g.model!) / 2 : 0;
  const head = (t: Team, pts: number, r = false) => (
    <Link prefetch={false} href={t.d1 ? `/team/${t.id}` : "#"} className={`min-w-0 ${r ? "text-right" : ""}`}>
      <span className="wide block text-xl leading-tight md:text-4xl">{t.name}</span><span className="text-sm text-soft md:text-base">{t.rank ? `No. ${t.rank}, ` : ""}{t.w}–{t.l}</span>
      <span className="wide mt-2 block text-5xl md:text-7xl">{g.final ? (r ? g.hs : g.as) : known ? Math.round(pts) : ""}</span>
    </Link>);
  const sides = [{ me: away, opp: home }, { me: home, opp: away }];
  return (
    <div className="space-y-10">
      <section className="rounded-xl bg-card p-4 md:p-8">
        <p className="mb-5 text-center text-soft">{dayText(g.date, true)}, <Clock {...g} initial={g.tbd ? "time TBD" : "Final"} />{g.venue ? `. ${g.venue}` : ""}{g.neutral ? " (neutral)" : ""}{g.tv ? `. ${g.tv}` : ""}</p>
        <h1 className="sr-only">{g.away.name} at {g.home.name}</h1>
        <div className="mb-5 grid grid-cols-2 gap-4">{head(g.away, ap)}{head(g.home, hp, true)}</div>
        <Tug key={`${g.pick?.side}`} game={g} big />
        {known && (
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            <Fact t={g.final ? "Model said" : "Model"} v={spreadText(g.model!, g.home, g.away)} s={`Four in five land within ${m.half80.toFixed(0)} points`} />
            <Fact t="Vegas" v={g.market === null ? "No line yet" : spreadText(g.market, g.home, g.away)} s={g.marketOpen !== null ? `Opened ${spreadText(g.marketOpen, g.home, g.away)}` : g.oddsDate ? "" : g.market === null ? "Lines post about a day out" : "Closing line"} />
            <Fact t="Total points" v={g.total!.toFixed(0)} s={g.totalLine !== null ? `Vegas ${g.totalLine}` : ""} />
            {g.marketWin !== null && <Fact t="Vegas win chance" v={`${g.marketWin >= 0.5 ? g.home.abbr : g.away.abbr} ${pct(Math.max(g.marketWin, 1 - g.marketWin))}`} s={g.mlHome !== null ? `${g.away.abbr} ${signed(g.mlAway!, 0)}, ${g.home.abbr} ${signed(g.mlHome, 0)}` : ""} />}
          </dl>)}
        {g.final && known && <p className="mt-5 font-semibold">{verdict(g)}{!g.live && <span className="font-normal text-soft"> This prediction was rebuilt afterward using only earlier games.</span>}</p>}
      </section>

      {known && <section><H>Game plan</H><div className="mt-4 grid gap-8 md:grid-cols-2">{sides.map(({ me, opp }) => {
        const notes = gamePlan(me.team, opp.team, opp.players, m.shot);
        return <div key={me.team.id}><h3 className="mb-3 font-bold">For {me.team.name}</h3><ul className="space-y-4">{notes.map((n) => <li key={n.title} className="border-l-4 pl-4" style={{ borderColor: me === home ? c.home : c.away }}><b>{n.title}</b><p className="text-soft">{n.body}</p></li>)}</ul></div>;
      })}</div></section>}

      {home.team.ff && away.team.ff && <section><H sub="Offense against the other team’s defense, with national rank. The longer bar has the edge.">Where it’s decided</H>
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">{sides.map(({ me, opp }) => <div key={me.team.id}>
          <h3 className="mb-2 font-bold">When {me.team.name} has the ball</h3>
          {FACTORS.map((f, i) => <Clash key={f} name={f} o={me.team.ff!.o[i]} d={opp.team.ff!.d[i]} oc={me === home ? c.home : c.away} dc={me === home ? c.away : c.home} />)}</div>)}</div></section>}

      {known && <section><H sub="Expected stat lines for this game, adjusted for the opponent’s defense and the pace.">Who to watch</H>
        <div className="grid gap-8 md:grid-cols-2">{sides.map(({ me, opp }) => <div key={me.team.id} className="overflow-x-auto"><h3 className="mb-1 font-bold">{me.team.name}</h3>
          <table className="w-full"><thead className="text-sm text-soft"><tr><th className="py-1 text-left font-normal">Player</th>{["Rating", "Min", "Pts", "Reb", "Ast"].map((h) => <th key={h} className="px-1 text-right font-normal">{h}</th>)}</tr></thead>
            <tbody>{me.players.slice(0, 8).map((p) => { const l = projectLine(p, opp.team, me.team, m.league)!; return (
              <tr key={p.id} className="border-t border-line"><td className="py-2"><Link prefetch={false} className="font-semibold hover:text-key" href={`/player/${p.id}`}>{p.name}</Link></td><td className="wide text-right">{p.ovr ?? "–"}</td>{[l.min, l.pts, l.reb, l.ast].map((v, i) => <td key={i} className="px-1 text-right">{v.toFixed(i ? 1 : 0)}</td>)}</tr>); })}</tbody></table></div>)}</div></section>}

      {known && <section><H sub="Pick a player, then change what just happened. The model knows the player’s habits and what this defense gives up.">Where’s the next shot?</H>
        <div className="space-y-10">{sides.map(({ me, opp }) => <div key={me.team.id}><h3 className="mb-3 font-bold">{me.team.name}</h3><ShotPicker players={me.players} model={m.shot} allow={opp.team.allow} against={opp.team.name} /></div>)}</div></section>}

      {known && <section><H sub="The five each team should lean on, projected against its usual look.">Best groups</H><div className="grid gap-6 md:grid-cols-2">{sides.map(({ me }) => { const u = me.units.find((x) => x.kind === "best"), n = new Map(me.players.map((p) => [p.id, p.name])); return (
        <div key={me.team.id} className="rounded-xl bg-card p-4"><h3 className="font-bold">{me.team.name} {u && <span className="text-good">{signed(u.proj)}</span>}</h3><p className="my-2">{u ? u.players.map((i) => n.get(i) ?? "Reserve").join(", ") : "Not enough lineup data yet."}</p><Link prefetch={false} className="font-semibold text-key underline" href={`/team/${me.team.id}#lineups`}>Build your own five</Link></div>); })}</div></section>}

      <section><H>Lately</H><div className="mt-3 grid gap-8 md:grid-cols-2">{sides.map(({ me }) => <div key={me.team.id}><h3 className="mb-1 font-bold">{me.team.name}</h3>{me.form.length ? <ul className="divide-y divide-line">{me.form.map((x) => <Result key={x.id} g={x} t={me.team.id} />)}</ul> : <p className="text-soft">No games played yet.</p>}</div>)}</div>
        {m.meetings.length > 0 && <div className="mt-6"><h3 className="mb-1 font-bold">Already met this season</h3><ul className="divide-y divide-line">{m.meetings.map((x) => <Result key={x.id} g={x} t={g.home.id} />)}</ul></div>}</section>
    </div>
  );
}
const Fact = ({ t, v, s }: { t: string; v: string; s: string }) => <div><dt className="text-sm text-soft">{t}</dt><dd className="wide text-xl">{v}</dd><dd className="text-sm text-soft">{s}</dd></div>;
function verdict(g: Game) {
  const m = g.hs! - g.as!, a = Math.abs(g.model! - m);
  if (g.market === null) return `The model missed the margin by ${a.toFixed(1)}.`;
  const b = Math.abs(g.market - m);
  return Math.abs(a - b) < 0.1 ? `Model and Vegas both missed by ${a.toFixed(1)}.` : a < b ? `The model was closer: off by ${a.toFixed(1)} to Vegas’s ${b.toFixed(1)}.` : `Vegas was closer: off by ${b.toFixed(1)} to the model’s ${a.toFixed(1)}.`;
}
function Clash({ name, o, d, oc, dc }: { name: string; o: Factor; d: Factor; oc: string; dc: string }) {
  const a = 366 - o[1], b = 366 - d[1];
  return <div className="py-2"><p className="flex justify-between text-sm"><span>{o[0]} <span className="text-soft">({ordinal(o[1])})</span></span><b>{name}</b><span>{d[0]} <span className="text-soft">({ordinal(d[1])})</span></span></p>
    <div className="mt-1 grid grid-cols-2 gap-1"><div className="flex justify-end rounded-l bg-line"><span className="h-2.5 rounded-l" style={{ width: `${(a / 365) * 100}%`, background: oc }} /></div><div className="rounded-r bg-line"><span className="block h-2.5 rounded-r" style={{ width: `${(b / 365) * 100}%`, background: dc }} /></div></div></div>;
}
function Result({ g, t }: { g: Game; t: number }) {
  const h = g.home.id === t, o = h ? g.away : g.home, w = g.hs! > g.as! === h;
  return <li><Link prefetch={false} href={`/game/${g.id}`} className="flex justify-between gap-3 py-2 hover:text-key"><span><b className={w ? "text-good" : "text-bad"}>{w ? "Won" : "Lost"}</b> {g.neutral ? "vs" : h ? "vs" : "at"} {o.name}</span><span>{Math.max(g.hs!, g.as!)}–{Math.min(g.hs!, g.as!)}</span></Link></li>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ShotPicker } from "@/components/court";
import { Head } from "@/components/game";
import { Face, Logo } from "@/components/pics";
import { Poster } from "@/components/poster";
import { matchup, stars, who } from "@/lib/db";
import { dayText, duel, FACTORS, gamePlan, ordinal, projectLine, signed, spreadText, type Factor, type Game, type Team } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const m = matchup("local", Number((await params).id));
  return { title: m ? `${m.game.away.name} ${m.game.neutral ? "vs" : "at"} ${m.game.home.name}` : "Game not found" };
}
const TeamHead = ({ t, children }: { t: Team; children?: React.ReactNode }) => <h3 className="mb-3 flex items-center gap-2.5 text-lg font-bold"><Logo id={t.id} size={28} />{children ?? t.name}</h3>;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const m = matchup((await who()).id, Number((await params).id));
  if (!m) notFound();
  const { game: g, home, away } = m, c = duel(g.home, g.away), known = g.model !== null && g.total !== null;
  const sides = [{ me: away, opp: home }, { me: home, opp: away }];
  const shots = known && sides.some((s) => s.me.players.some((p) => p.shots)), groups = known && home.units.length + away.units.length > 0;
  const tabs = [known && ["plan", "Game plan"], home.team.ff && away.team.ff && ["edge", "Team edges"], known && ["players", "Players"], shots && ["shot", "Next shot"], groups && ["groups", "Lineups"], ["form", "Form"]].filter(Boolean) as [string, string][];
  return (
    <>
      <Poster game={g} stars={stars(g)} />
      <nav aria-label="On this page" className="sticky top-15 z-30 border-b border-line bg-card/90 backdrop-blur-xl md:top-16"><div className="wrap quiet flex gap-1 overflow-x-auto">{tabs.map(([id, t]) => <a key={id} href={`#${id}`} className="whitespace-nowrap px-3 py-3.5 text-sm font-semibold text-soft first:-ml-3 hover:text-ink">{t}</a>)}</div></nav>
      <div className="wrap mt-8 space-y-14 md:mt-10">
        {known && <section className="panel grid divide-line max-md:divide-y md:auto-cols-fr md:grid-flow-col md:divide-x">
          <Fact t="Likely range" v={`± ${m.half80.toFixed(0)} points`} s="Four in five games finish this close to the prediction" />
          <Fact t="Total points" v={g.total!.toFixed(0)} s={g.totalLine !== null ? `Vegas has ${g.totalLine}` : g.home.div > 1 ? "Both teams combined" : "No Vegas total yet"} />
          {g.home.div === 1 && <Fact t="Line movement" v={g.marketOpen !== null && g.market !== null ? (g.marketOpen === g.market ? "None" : `${Math.abs(g.market - g.marketOpen).toFixed(1)} points`) : "–"} s={g.marketOpen !== null ? `Opened ${spreadText(g.marketOpen, g.home, g.away)}${g.mlHome !== null ? `. Moneyline ${g.away.abbr} ${signed(g.mlAway!, 0)}, ${g.home.abbr} ${signed(g.mlHome, 0)}` : ""}` : g.market === null ? "Lines post about a day out" : "Closing line only"} />}
          {g.final && <p className="px-6 py-4 font-semibold border-line md:col-span-full md:row-start-2 md:border-t">{verdict(g)}{!g.live && <span className="font-normal text-soft"> This prediction was rebuilt afterward using only earlier games.</span>}</p>}
        </section>}

        {known && <section id="plan" className="scroll-mt-32"><Head>Game plan</Head><div className="grid gap-4 md:grid-cols-2">{sides.map(({ me, opp }) => {
          const notes = gamePlan(me.team, opp.team, opp.players, m.shot), col = me === home ? c.home : c.away;
          return <div key={me.team.id} className="panel"><div className="flex h-18 items-center gap-3 px-5" style={{ background: col, color: me === home ? c.onHome : c.onAway }}><span className="grid size-11 place-items-center rounded-full bg-white"><img src={`/img/logo/${me.team.id}`} alt="" width={32} height={32} className="size-8 object-contain" /></span><h3 className="display text-3xl">{me.team.name}</h3></div>
            <ul className="divide-y divide-line px-5">{notes.map((n) => <li key={n.title} className="py-4"><b className="navtype block text-2xl">{n.title}</b><p className="mt-1 text-soft">{n.body}</p></li>)}</ul></div>;
        })}</div></section>}

        {home.team.ff && away.team.ff && <section id="edge" className="scroll-mt-32"><Head sub="Offense against the other team’s defense, with rank. The longer bar has the edge.">Where it’s decided</Head>
          <div className="grid gap-4 md:grid-cols-2">{sides.map(({ me, opp }) => <div key={me.team.id} className="panel p-5 md:p-6">
            <TeamHead t={me.team}>{me.team.name} with the ball</TeamHead>
            {FACTORS.map((f, i) => <Clash key={f} name={f} o={me.team.ff!.o[i]} d={opp.team.ff!.d[i]} of={[me.team.of, opp.team.of]} oc={me === home ? c.home : c.away} dc={me === home ? c.away : c.home} />)}</div>)}</div></section>}

        {known && <section id="players" className="scroll-mt-32"><Head sub="Expected stat lines for this game, adjusted for the opponent’s defense and the pace.">Players to watch</Head>
          <div className="grid gap-4 md:grid-cols-2">{sides.map(({ me, opp }) => <div key={me.team.id} className="panel overflow-x-auto p-5 md:p-6"><TeamHead t={me.team} />
            <table className="w-full"><thead className="text-xs text-soft"><tr><th className="py-1 text-left font-normal">Player</th>{["Rating", "Min", "Pts", "Reb", "Ast"].map((h) => <th key={h} className="px-1.5 text-right font-normal">{h}</th>)}</tr></thead>
              <tbody>{me.players.slice(0, 8).map((p) => { const l = projectLine(p, opp.team, me.team, m.league)!; return (
                <tr key={p.id} className="border-t border-line"><td className="py-2"><Link prefetch={false} className="flex items-center gap-2.5 font-semibold leading-tight hover:underline" href={`/player/${p.id}`}><Face id={p.id} color={me.team.color} size={36} />{p.name}</Link></td><td className="num px-1.5 text-right text-xl text-soft">{p.ovr ?? "–"}</td>{[l.min, l.pts, l.reb, l.ast].map((v, i) => <td key={i} className={`px-1.5 text-right ${i === 1 ? "num text-2xl" : ""}`}>{v.toFixed(i ? 1 : 0)}</td>)}</tr>); })}</tbody></table></div>)}</div></section>}

        {shots && <section id="shot" className="scroll-mt-32"><Head sub="Pick a player, then change what just happened. The model knows the player’s habits and what this defense gives up.">Where’s the next shot?</Head>
          <div className="space-y-4">{sides.map(({ me, opp }) => <div key={me.team.id} className="panel p-5 md:p-6"><TeamHead t={me.team} /><ShotPicker players={me.players} model={m.shot} allow={opp.team.allow} against={opp.team.name} /></div>)}</div></section>}

        {groups && <section id="groups" className="scroll-mt-32"><Head sub="The five each team should lean on, projected in points per 100 possessions against its usual look.">Best five</Head><div className="grid gap-4 md:grid-cols-2">{sides.map(({ me }) => { const u = me.units.find((x) => x.kind === "best"), n = new Map(me.players.map((p) => [p.id, p.name])); return (
          <div key={me.team.id} className="panel p-5 md:p-6"><div className="flex items-start justify-between gap-3"><TeamHead t={me.team} />{u && <span className="num text-4xl text-good">{signed(u.proj)}</span>}</div>
            {u ? <ul className="grid grid-cols-5 gap-2">{u.players.map((i) => <li key={i} className="flex flex-col items-center gap-2 text-center text-xs font-semibold leading-tight"><Face id={i} color={me.team.color} size={56} />{n.get(i) ?? "Reserve"}</li>)}</ul> : <p className="text-soft">Not enough lineup data yet.</p>}
            <Link prefetch={false} className="mt-5 inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-floor hover:opacity-85" href={`/team/${me.team.id}#lineups`}>Build your own five</Link></div>); })}</div></section>}

        <section id="form" className="scroll-mt-32"><Head>Recent form</Head><div className="grid gap-4 md:grid-cols-2">{sides.map(({ me }) => <div key={me.team.id} className="panel p-5 md:p-6"><TeamHead t={me.team} />{me.form.length ? <ul className="divide-y divide-line">{me.form.map((x) => <Result key={x.id} g={x} t={me.team.id} />)}</ul> : <p className="text-soft">No games played yet.</p>}</div>)}</div>
          {m.meetings.length > 0 && <div className="panel mt-4 p-5 md:p-6"><h3 className="mb-1 font-bold">Already met this season</h3><ul className="divide-y divide-line">{m.meetings.map((x) => <Result key={x.id} g={x} t={g.home.id} />)}</ul></div>}</section>
      </div>
    </>
  );
}
const Fact = ({ t, v, s }: { t: string; v: string; s: string }) => <div className="px-6 py-5"><p className="text-xs text-soft">{t}</p><p className="num mt-1 text-4xl">{v}</p><p className="mt-1.5 text-sm text-soft">{s}</p></div>;
function verdict(g: Game) {
  const m = g.hs! - g.as!, a = Math.abs(g.model! - m);
  if (g.market === null) return `The model missed the margin by ${a.toFixed(1)}.`;
  const b = Math.abs(g.market - m);
  return Math.abs(a - b) < 0.1 ? `Model and Vegas both missed by ${a.toFixed(1)}.` : a < b ? `The model was closer: off by ${a.toFixed(1)} to Vegas’s ${b.toFixed(1)}.` : `Vegas was closer: off by ${b.toFixed(1)} to the model’s ${a.toFixed(1)}.`;
}
function Clash({ name, o, d, of, oc, dc }: { name: string; o: Factor; d: Factor; of: [number, number]; oc: string; dc: string }) {
  const a = ((of[0] + 1 - o[1]) / of[0]) * 100, b = ((of[1] + 1 - d[1]) / of[1]) * 100;
  return <div className="border-t border-line py-3.5"><p className="grid grid-cols-[1fr_auto_1fr] items-baseline text-sm"><span><span className="num text-2xl">{o[0]}</span> <span className="text-xs text-soft">{ordinal(o[1])}</span></span><b>{name}</b><span className="text-right"><span className="text-xs text-soft">{ordinal(d[1])}</span> <span className="num text-2xl">{d[0]}</span></span></p>
    <div className="mt-2 grid grid-cols-2 gap-1"><div className="flex justify-end rounded-l-full bg-floor"><span className="bar h-2 rounded-l-full" style={{ width: `${a}%`, "--c": oc } as React.CSSProperties} /></div><div className="rounded-r-full bg-floor"><span className="bar block h-2 rounded-r-full" style={{ width: `${b}%`, "--c": dc } as React.CSSProperties} /></div></div></div>;
}
function Result({ g, t }: { g: Game; t: number }) {
  const h = g.home.id === t, o = h ? g.away : g.home, w = g.hs! > g.as! === h;
  return <li><Link prefetch={false} href={`/game/${g.id}`} className="flex items-center gap-3 py-2.5 hover:underline"><b className={`num w-4 text-xl ${w ? "text-good" : "text-bad"}`}>{w ? "W" : "L"}</b><Logo id={o.id} size={24} /><span className="min-w-0 flex-1 truncate">{g.neutral || h ? "vs" : "at"} <b>{o.name}</b></span><span className="hidden text-xs text-soft sm:inline">{dayText(g.date)}</span><span className="num w-16 text-right text-xl">{Math.max(g.hs!, g.as!)}–{Math.min(g.hs!, g.as!)}</span></Link></li>;
}

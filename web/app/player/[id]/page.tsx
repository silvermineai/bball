import Link from "next/link";
import { notFound } from "next/navigation";
import { NextShot } from "@/components/court";
import { Head } from "@/components/game";
import { BigLogo, Cutout, Logo } from "@/components/pics";
import { fit } from "@/components/poster";
import { playerPage } from "@/lib/db";
import { dayText, duel, signed, SKILLS, type Line } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: playerPage(Number((await params).id))?.player.name ?? "Player not found" }; }
const ratio = (m: number, a: number) => (a ? `${((m / a) * 100).toFixed(0)}%` : "–");
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const d = playerPage(Number((await params).id));
  if (!d) notFound();
  const { player: p, team: t, log } = d, c = duel(t, { color: "5f6b85" }), [fgm, fga, tpm, tpa, ftm, fta] = p.sh, [first, ...rest] = p.name.split(" ");
  const high = (k: keyof Line) => Math.max(0, ...log.map((l) => l[k] as number)), peak = Math.max(1, high("pts")), games = [...log].reverse();
  const bio = [{ G: "Guard", F: "Forward", C: "Center" }[p.pos] ?? p.pos, p.ht, { "Fr.": "Freshman", "So.": "Sophomore", "Jr.": "Junior", "Sr.": "Senior" }[p.cls ?? ""]].filter(Boolean).join(", ");
  return (
    <>
      <section className="relative isolate overflow-hidden text-white" style={{ background: c.home }}>
        <BigLogo id={t.id} className="absolute left-1/2 top-1/2 -z-20 h-[135%] w-auto -translate-x-1/2 -translate-y-1/2 opacity-15 md:left-[68%]" />
        <div className="lit absolute inset-0 -z-20" />
        <Cutout id={p.id} className="fade-b in-r absolute left-1/2 top-10 -z-10 h-72 w-auto -translate-x-1/2 md:bottom-0 md:left-auto md:right-[3%] md:top-auto md:h-[94%] md:translate-x-0" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-transparent to-transparent md:bg-gradient-to-r md:from-black/60 md:via-black/20" />
        <div className="wrap flex min-h-[34rem] flex-col justify-end pb-7 pt-6 md:min-h-[31rem] md:pb-9">
          <Link prefetch={false} href={`/team/${t.id}`} className="mb-auto flex items-center gap-2.5 self-start font-semibold hover:underline"><Logo id={t.id} size={36} on="dark" />{t.name}{p.jersey ? ` #${p.jersey}` : ""}</Link>
          <h1 className="display drop-shadow-[0_2px_14px_rgb(0_0_0/.5)]"><span className="block text-4xl md:text-6xl">{first}</span><span className="block" style={{ fontSize: `calc(clamp(5.5rem, 14vw, 12rem) * ${fit(rest.join(" "))})` }}>{rest.join(" ")}</span></h1>
          <p className="mt-2 text-white/85">{bio}</p>
          <dl className="mt-6 grid max-w-3xl grid-cols-3 gap-4 md:grid-cols-6">{p.ovr !== null && <div><dd className="num inline-block bg-white px-2 py-0.5 text-4xl text-black md:text-5xl">{p.ovr}</dd><dt className="mt-1 text-xs text-white/80">Rating</dt></div>}{([["Points", p.ppg], ["Rebounds", p.pg.reb], ["Assists", p.pg.ast], ["Steals", p.pg.stl], ["Blocks", p.pg.blk]] as const).map(([k, v]) => <div key={k}><dd className="num py-0.5 text-4xl md:text-5xl">{v.toFixed(1)}</dd><dt className="mt-1 text-xs text-white/80">{k}</dt></div>)}</dl>
        </div>
      </section>
      <div className="wrap mt-10 space-y-14">
        <section className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <div className="panel p-5 md:p-7"><Head>Skill set</Head>{p.skill ? <><div className="grid gap-x-8 sm:grid-cols-2">{p.skill.map((v, i) => <div key={i} className="border-t border-line py-3"><p className="flex items-baseline justify-between"><span className="font-semibold">{SKILLS[i]}</span><span className="num text-3xl">{v}</span></p><span className="mt-1.5 block h-2 rounded-full bg-floor"><span className="bar block h-full rounded-full" style={{ width: `${Math.max(v, 2)}%`, "--c": c.home } as React.CSSProperties} /></span></div>)}</div><p className="mt-3 text-sm text-soft">Each score is a percentile among rotation players.</p></> : <p className="text-soft">Ratings appear after four games at 12 or more minutes.</p>}</div>
          <div className="grid content-start gap-4">
            {p.proj && <div className="rounded-xl bg-black p-5 text-white md:p-7"><h2 className="display text-4xl">Next game</h2><p className="mt-4"><span className="num text-8xl">{p.proj[1].toFixed(0)}</span> <span className="text-lg text-white/75">projected points</span></p><dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/20 pt-4">{([["Minutes", p.proj[0], 0], ["Rebounds", p.proj[2], 1], ["Assists", p.proj[3], 1]] as const).map(([k, v, n]) => <div key={k}><dd className="num text-3xl">{v.toFixed(n)}</dd><dt className="mt-1 text-xs text-white/70">{k}</dt></div>)}</dl></div>}
            <div className="panel p-5"><dl className="grid grid-cols-3 gap-3">{[["Field goals", ratio(fgm, fga)], ["Threes", ratio(tpm, tpa)], ["Free throws", ratio(ftm, fta)]].map(([k, v]) => <div key={k}><dd className="num text-3xl">{v}</dd><dt className="mt-1 text-xs text-soft">{k}</dt></div>)}</dl><p className="mt-4 text-sm text-soft">Impact {signed(p.imp)} points per 100 possessions against an average team. The rating blends that with personal production.</p></div>
          </div>
        </section>
        {p.shots && <section><Head sub="Against an average defense. Change what just happened and watch the floor move.">Where’s the next shot?</Head><div className="panel p-5 md:p-7"><NextShot player={p} model={d.shot} /></div></section>}
        <section><Head sub={`Season highs: ${high("pts")} points, ${high("reb")} rebounds, ${high("ast")} assists.`}>Game log</Head>
          <div className="panel p-5 md:p-7"><div className="mb-3 flex h-44 items-end gap-1 md:gap-2" role="img" aria-label={`Points by game, oldest to newest: ${games.map((l) => l.pts).join(", ")}`}>{games.map((l) => <div key={l.game} className="flex h-full max-w-16 flex-1 flex-col items-center justify-end gap-1"><span className="num text-lg md:text-2xl">{l.pts}</span><span className="bar w-full rounded-t-sm" style={{ height: `${(l.pts / peak) * 78}%`, "--c": c.home, opacity: l.won ? 1 : 0.35 } as React.CSSProperties} /><Logo id={l.oppId} size={20} /></div>)}</div>
            <p className="mb-4 text-xs text-soft">Solid bars are wins, pale bars are losses. Oldest game first.</p>
            <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-[.95rem]"><thead className="text-xs text-soft"><tr><th className="pb-2 text-left font-normal">Game</th>{["Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TO", "FG", "3PT", "FT"].map((h) => <th key={h} className="px-2 text-right font-normal">{h}</th>)}</tr></thead><tbody>{log.map((l) => <tr key={l.game} className="border-t border-line"><td className="py-2"><Link prefetch={false} href={`/game/${l.game}`} className="flex items-center gap-2.5 hover:underline"><span className="w-20 text-xs text-soft">{dayText(l.date)}</span><Logo id={l.oppId} size={22} />{l.at ? "at" : "vs"} <b>{l.opp}</b></Link></td>{[l.min, l.pts, l.reb, l.ast, l.stl, l.blk, l.tov, `${l.fgm}/${l.fga}`, `${l.tpm}/${l.tpa}`, `${l.ftm}/${l.fta}`].map((v, i) => <td key={i} className={`px-2 text-right ${i === 1 ? "num text-xl" : ""}`}>{v}</td>)}</tr>)}</tbody></table></div></div></section>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { NextShot } from "@/components/court";
import { playerPage } from "@/lib/db";
import { dayText, duel, signed, SKILLS, type Line } from "@shared/core";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: playerPage(Number((await params).id))?.player.name ?? "Player not found" }; }
const ratio = (m: number, a: number) => (a ? `${((m / a) * 100).toFixed(0)}%` : "–");
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const d = playerPage(Number((await params).id));
  if (!d) notFound();
  const { player: p, team: t, log } = d, c = duel(t, { color: "5f6b85" }), [fgm, fga, tpm, tpa, ftm, fta] = p.sh;
  const high = (k: keyof Line) => Math.max(0, ...log.map((l) => l[k] as number)), top = Math.max(1, high("pts")), games = [...log].reverse();
  return (
    <div className="space-y-10">
      <section className="grid overflow-hidden rounded-xl bg-card md:grid-cols-[minmax(0,1.1fr)_1fr]">
        <div className="flex flex-col justify-between gap-6 p-5 md:p-8" style={{ background: c.home, color: c.onHome }}>
          <div className="flex items-start justify-between gap-4"><div><h1 className="wide text-3xl leading-none md:text-5xl">{p.name}</h1><p className="mt-3 text-lg"><Link prefetch={false} className="underline" href={`/team/${t.id}`}>{t.name}</Link>{p.jersey ? ` #${p.jersey}` : ""}<br />{[{ G: "Guard", F: "Forward", C: "Center" }[p.pos] ?? p.pos, p.ht, { "Fr.": "freshman", "So.": "sophomore", "Jr.": "junior", "Sr.": "senior" }[p.cls ?? ""]].filter(Boolean).join(", ")}</p></div>
            {p.ovr && <p className="text-right"><span className="wide block text-6xl leading-none md:text-7xl">{p.ovr}</span>rating</p>}</div>
          <dl className="grid grid-cols-5 gap-2">{[["Pts", p.ppg], ["Reb", p.pg.reb], ["Ast", p.pg.ast], ["Stl", p.pg.stl], ["Blk", p.pg.blk]].map(([k, v]) => <div key={k}><dd className="wide text-2xl">{(v as number).toFixed(1)}</dd><dt className="opacity-85">{k}</dt></div>)}</dl>
        </div>
        <div className="p-5 md:p-8">{p.skill ? <><h2 className="mb-3 font-bold">Compared with other rotation players</h2>{p.skill.map((v, i) => <div key={i} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 py-1.5"><span>{SKILLS[i]}</span><span className="h-3 rounded bg-line"><span className="block h-full rounded bg-key" style={{ width: `${Math.max(v, 2)}%` }} /></span><b className="text-right">{v}</b></div>)}</> : <p className="text-soft">Ratings appear after four games at 12 or more minutes.</p>}
          <p className="mt-4 text-sm text-soft">Rating blends personal production with how much stronger the team is in their minutes. Impact {signed(p.imp)} points per 100 possessions against an average team. Shooting {ratio(fgm, fga)} overall, {ratio(tpm, tpa)} from three, {ratio(ftm, fta)} at the line.</p></div>
      </section>
      {p.proj && <section><h2 className="wide mb-3 text-2xl">Next game</h2><dl className="grid grid-cols-4 gap-4 rounded-xl bg-card p-5">{["Minutes", "Points", "Rebounds", "Assists"].map((k, i) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="wide text-3xl">{p.proj![i].toFixed(i ? 1 : 0)}</dd></div>)}</dl></section>}
      {p.shots && <section><h2 className="wide mb-1 text-2xl">Where’s the next shot?</h2><p className="mb-4 text-soft">Against an average defense.</p><NextShot player={p} model={d.shot} /></section>}
      <section><h2 className="wide mb-1 text-2xl">Game by game</h2><p className="mb-4 text-soft">Season highs: {high("pts")} points, {high("reb")} rebounds, {high("ast")} assists.</p>
        <div className="mb-6 flex h-32 items-end gap-1" role="img" aria-label={`Points by game, oldest to newest: ${games.map((l) => l.pts).join(", ")}`}>{games.map((l) => <div key={l.game} className="flex h-full max-w-12 flex-1 flex-col items-center justify-end text-sm"><span>{l.pts}</span><span className={`w-full rounded-t ${l.won ? "bg-key" : "bg-ball"}`} style={{ height: `${(l.pts / top) * 80}%` }} /></div>)}</div>
        <p className="mb-3 text-sm text-soft"><span className="mr-1 inline-block size-3 rounded-sm bg-key" />Win <span className="ml-3 mr-1 inline-block size-3 rounded-sm bg-ball" />Loss</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[40rem]"><thead className="text-sm text-soft"><tr><th className="text-left font-normal">Game</th>{["Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TO", "FG", "3PT", "FT"].map((h) => <th key={h} className="px-2 text-right font-normal">{h}</th>)}</tr></thead><tbody>{log.map((l) => <tr key={l.game} className="border-t border-line"><td className="py-2"><Link prefetch={false} href={`/game/${l.game}`} className="hover:text-key"><span className="inline-block w-24 text-soft">{dayText(l.date)}</span>{l.at ? "at" : "vs"} {l.opp}</Link></td>{[l.min, l.pts, l.reb, l.ast, l.stl, l.blk, l.tov, `${l.fgm}/${l.fga}`, `${l.tpm}/${l.tpa}`, `${l.ftm}/${l.fta}`].map((v, i) => <td key={i} className={`px-2 text-right ${i === 1 ? "font-bold" : ""}`}>{v}</td>)}</tr>)}</tbody></table></div></section>
    </div>
  );
}

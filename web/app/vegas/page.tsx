import { Head, Race } from "@/components/game";
import { profile, report, who } from "@/lib/db";
import { dayText } from "@shared/core";
export const metadata = { title: "Model vs Vegas" };
const P = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
export default async function Page() {
  const r = report(), u = await who(), now = r.scoreboard["2027"], was = r.scoreboard["2026"], weeks = r.weekly as [string, number, number, number][];
  const lo = Math.floor(Math.min(...weeks.flatMap((w) => [w[2], w[3]]))), hi = Math.ceil(Math.max(...weeks.flatMap((w) => [w[2], w[3]]))), y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100, x = (i: number) => (i / Math.max(weeks.length - 1, 1)) * 100;
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const line = (k: 2 | 3) => weeks.map((w, i) => `${x(i)},${y(w[k])}`).join(" ");
  const s = r.shots, l = r.lineups;
  return (
    <div className="wrap mt-8 space-y-14 md:mt-12">
      <section><h1 className="display text-6xl md:text-8xl">{now.vs.model_mae < now.vs.market_mae ? "The model is beating Vegas" : "Vegas is still ahead"}</h1>
        <p className="mb-6 mt-3 max-w-prose text-soft">Average miss on the final margin, on {now.vs.games.toLocaleString()} games this season with a closing line. Lower is better. Every prediction uses only games played before it.</p>
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{([["This season", now], ["Last season", was]] as const).map(([t, b]) => <div key={t} className="panel h-full p-5 md:p-7"><h2 className="text-lg font-bold">{t}</h2><dl className="mt-3 grid grid-cols-2 gap-4"><Big t="Model misses by" v={b.vs.model_mae.toFixed(2)} s={`Right on ${P(b.vs.model_accuracy, 1)} of winners`} key_ /><Big t="Vegas misses by" v={b.vs.market_mae.toFixed(2)} s={`Right on ${P(b.vs.market_accuracy, 1)} of winners`} /></dl><p className="mt-4 text-sm text-soft">Against the spread the model’s side covered {P(b.vs.ats, 1)} of {b.vs.ats_games.toLocaleString()} games. Breaking even at normal odds takes {P(b.vs.break_even, 1)}.</p></div>)}<Race p={profile(u)} /></div></section>
      <section><Head sub="Average miss in points. Lower is better.">Week by week</Head>
        <figure className="panel p-5 md:p-7"><figcaption className="mb-3 flex gap-5 font-semibold"><span className="flex items-center gap-2"><i className="h-1 w-5 rounded bg-ink" />Model</span><span className="flex items-center gap-2 text-vegas"><i className="h-1 w-5 rounded bg-vegas" />Vegas</span></figcaption>
          <div className="relative ml-8 h-52"><svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={weeks.map((w) => `Week of ${w[0]}: model ${w[2]}, Vegas ${w[3]}`).join("; ")}>{ticks.map((v) => <path key={v} d={`M0,${y(v)}H100`} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}{([[3, "var(--vegas)"], [2, "var(--ink)"]] as const).map(([k, c]) => <polyline key={k} points={line(k)} fill="none" stroke={c} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}</svg>{ticks.map((v) => <span key={v} className="absolute -left-8 -translate-y-1/2 text-sm text-soft" style={{ top: `${y(v)}%` }}>{v}</span>)}</div>
          <div className="ml-8 mt-2 flex justify-between text-sm text-soft"><span>{dayText(weeks[0][0])}</span><span>{dayText(weeks.at(-1)![0])}</span></div></figure></section>
      <section><h2 className="display text-4xl md:text-5xl">Do big disagreements pay?</h2><p className="mb-5 mt-2 max-w-prose text-soft">How often the model’s side covered, by how far it was from the line. The blue line is the 52.4% needed to break even. The pale band is the likely range given how few games there are.</p>
        <div className="grid gap-4 md:grid-cols-2">{([["This season", now], ["Last season", was]] as const).map(([t, b]) => <div key={t} className="panel p-5 md:p-7"><h3 className="mb-2 text-lg font-bold">{t}</h3>{b.vs.buckets.map((k: any) => { const at = (v: number) => `${((v - 0.35) / 0.35) * 100}%`; return <div key={k.lo} className="grid grid-cols-[5.5rem_1fr_5.5rem] text-sm sm:grid-cols-[7rem_1fr_6.5rem] items-center gap-3 py-2"><span>{k.hi > 50 ? `${k.lo}+ points` : `${k.lo} to ${k.hi} points`}</span><span className="relative h-5 rounded bg-floor"><span className="absolute inset-y-0 rounded bg-line" style={{ left: at(k.low), width: `${((k.high - k.low) / 0.35) * 100}%` }} /><span className="absolute inset-y-0 w-0.5 bg-vegas" style={{ left: at(0.524) }} /><span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: at(k.rate) }} /></span><span className="text-right"><b>{P(k.rate)}</b> <span className="text-sm text-soft">of {k.games}</span></span></div>; })}</div>)}</div>
        <p className="mt-4 max-w-prose">This is a scouting and pick’em tool. Nothing here shows a dependable betting edge.</p></section>
      <section><Head sub="Each was trained on earlier data and scored on games it had never seen.">How good are the other models?</Head>
        <div className="panel overflow-x-auto px-5 py-2 md:px-7"><table className="w-full min-w-[36rem]"><thead className="text-sm text-soft"><tr>{["Question", "Model", "Simple alternative"].map((h) => <th key={h} className="py-2 pr-4 text-left font-normal">{h}</th>)}</tr></thead><tbody>{[
          ["Which of eight spots does the next shot come from?", `${P(s.model.top1, 1)} exactly right, ${P(s.model.top2, 1)} in its top two`, `${P(s.league_average.top1, 1)} and ${P(s.league_average.top2, 1)} guessing the usual spots`],
          ["Which groups play best together?", `Groups it liked were ${l.model.gap.toFixed(1)} points per 100 better (likely range ${l.model.gap_low.toFixed(1)} to ${l.model.gap_high.toFixed(1)})`, `${l.past_plus_minus.gap.toFixed(1)} going by past plus-minus`],
          ["How many points will a player score?", `Off by ${r.players.pts.model.toFixed(2)}`, `${r.players.pts.season_average.toFixed(2)} using the season average`],
          ["How many minutes will a player get?", `Off by ${r.players.min.model.toFixed(2)}`, `${r.players.min.last_five.toFixed(2)} using the last five games`],
        ].map((q) => <tr key={q[0]} className="border-t border-line align-top">{q.map((v, i) => <td key={i} className={`py-3 pr-4 ${i ? "" : "font-semibold"}`}>{v}</td>)}</tr>)}</tbody></table></div></section>
    </div>
  );
}
const Big = ({ t, v, s, key_ }: { t: string; v: string; s: string; key_?: boolean }) => <div><dt className="text-sm text-soft">{t}</dt><dd className={`num my-1 text-7xl ${key_ ? "" : "text-vegas"}`}>{v}</dd><dd className="text-sm">{s}</dd></div>;

import Link from "next/link";
import { BigLogo } from "@/components/pics";
import { Ranking, type RankRow } from "@/components/ranking";
import { division, teams } from "@/lib/db";
import { DIVISIONS, duel, signed } from "@shared/core";
export const metadata = { title: "Rankings" };
export default async function Page({ searchParams }: { searchParams: Promise<{ conf?: string }> }) {
  const div = await division(), all = teams(div), { conf } = await searchParams, confs = [...new Set(all.map((t) => t.conf).filter(Boolean))].sort() as string[];
  const list = conf ? all.filter((t) => t.conf === conf) : all;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const rows = list.map((t): RankRow => [t.id, t.name, t.conf, t.w, t.l, t.rank!, r1(t.em!), r1(t.off), r1(-t.def), r1(t.tempo)]);
  return (
    <div className="wrap mt-8 space-y-6 md:mt-12">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="display text-6xl md:text-8xl">{conf ?? "Power rankings"}</h1><p className="mt-3 max-w-prose text-soft">{DIVISIONS[div]}, {all.length} teams. {div === 1 ? "Points better than an average team per 100 possessions" : `Points a game better than an average ${DIVISIONS[div]} team`}, adjusted for schedule.</p></div>
        <form className="flex gap-2"><select name="conf" defaultValue={conf ?? ""} aria-label="Conference" className="h-11 max-w-60 rounded-full border border-line bg-card px-4"><option value="">All conferences</option>{confs.map((c) => <option key={c}>{c}</option>)}</select><button className="press h-11 rounded-full bg-ink px-5 font-semibold text-floor">Show</button></form></div>
      <ol className="quiet -mx-4 grid snap-x scroll-pl-4 auto-cols-[62%] grid-flow-col gap-3 overflow-x-auto px-4 sm:auto-cols-[36%] md:mx-0 md:auto-cols-fr md:px-0">{list.slice(0, 5).map((t, i) => <li key={t.id} className="snap-start"><Link prefetch={false} href={`/team/${t.id}`} className="group relative isolate flex h-64 flex-col justify-end overflow-hidden rounded-xl p-4 text-white" style={{ background: duel(t, { color: "5f6b85" }).home }}><BigLogo id={t.id} lazy={i > 1} className="absolute left-1/2 top-4 -z-10 h-36 w-auto -translate-x-1/2 transition-transform duration-300 group-hover:scale-105" /><span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/15 to-transparent" /><span className="num absolute left-4 top-3 text-5xl">{t.rank}</span><b className="display text-3xl">{t.name}</b><span className="mt-1 flex justify-between text-sm text-white/85"><span>{t.w}–{t.l}</span><span>{signed(t.em!)}</span></span></Link></li>)}</ol>
      <div className="panel overflow-x-auto px-4 md:px-6"><Ranking rows={rows} /></div>
    </div>
  );
}

import Link from "next/link";
import { BigLogo, Logo } from "@/components/pics";
import { division, teams } from "@/lib/db";
import { DIVISIONS, duel, signed } from "@shared/core";
export const metadata = { title: "Rankings" };
export default async function Page({ searchParams }: { searchParams: Promise<{ conf?: string }> }) {
  const div = await division(), all = teams(div), { conf } = await searchParams, confs = [...new Set(all.map((t) => t.conf).filter(Boolean))].sort() as string[];
  const list = conf ? all.filter((t) => t.conf === conf) : all;
  return (
    <div className="wrap mt-8 space-y-6 md:mt-12">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="display text-6xl md:text-8xl">{conf ?? "Power rankings"}</h1><p className="mt-3 max-w-prose text-soft">{DIVISIONS[div]}, {all.length} teams. {div === 1 ? "Points better than an average team per 100 possessions" : `Points a game better than an average ${DIVISIONS[div]} team`}, adjusted for schedule.</p></div>
        <form className="flex gap-2"><select name="conf" defaultValue={conf ?? ""} aria-label="Conference" className="h-11 max-w-60 rounded-full border border-line bg-card px-4"><option value="">All conferences</option>{confs.map((c) => <option key={c}>{c}</option>)}</select><button className="press h-11 rounded-full bg-ink px-5 font-semibold text-floor">Show</button></form></div>
      <ol className="quiet -mx-4 grid snap-x scroll-pl-4 auto-cols-[62%] grid-flow-col gap-3 overflow-x-auto px-4 sm:auto-cols-[36%] md:mx-0 md:auto-cols-fr md:px-0">{list.slice(0, 5).map((t) => <li key={t.id} className="snap-start"><Link prefetch={false} href={`/team/${t.id}`} className="group relative isolate flex h-64 flex-col justify-end overflow-hidden rounded-xl p-4 text-white" style={{ background: duel(t, { color: "5f6b85" }).home }}><BigLogo id={t.id} className="absolute left-1/2 top-4 -z-10 h-36 w-auto -translate-x-1/2 transition-transform duration-300 group-hover:scale-105" /><span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/15 to-transparent" /><span className="num absolute left-4 top-3 text-5xl">{t.rank}</span><b className="display text-3xl">{t.name}</b><span className="mt-1 flex justify-between text-sm text-white/85"><span>{t.w}–{t.l}</span><span>{signed(t.em!)}</span></span></Link></li>)}</ol>
      <div className="panel overflow-x-auto px-4 md:px-6"><table className="w-full"><thead className="text-xs text-soft"><tr>{["", "Team", "Record", "Strength", "Offense", "Defense", "Pace"].map((h, i) => <th key={i} className={`px-1.5 py-3 font-normal ${i < 2 ? "text-left" : "text-right"} ${i > 3 ? "hidden sm:table-cell" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{list.map((t) => <tr key={t.id} className="border-t border-line hover:bg-floor"><td className="num w-11 text-xl text-soft">{t.rank}</td><td className="py-2.5"><Link prefetch={false} href={`/team/${t.id}`} className="flex items-center gap-3 hover:underline"><Logo id={t.id} size={30} /><span><b className="block leading-tight">{t.name}</b><span className="hidden text-xs text-soft md:block">{t.conf}</span></span></Link></td><td className="px-1.5 text-right">{t.w}–{t.l}</td><td className="num px-1.5 text-right text-2xl">{signed(t.em!)}</td>{[t.off, -t.def, t.tempo].map((v, i) => <td key={i} className="hidden px-1.5 text-right sm:table-cell">{signed(v)}</td>)}</tr>)}</tbody></table></div>
    </div>
  );
}

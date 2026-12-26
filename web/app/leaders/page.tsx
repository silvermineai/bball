import Link from "next/link";
import { Head } from "@/components/game";
import { BigLogo, Cutout, Face, hasPhoto } from "@/components/pics";
import { division, leaders } from "@/lib/db";
import { DIVISIONS, duel } from "@shared/core";
export const metadata = { title: "Leaders" };
type Row = Record<string, any>;
/** One stat: the leader gets the poster, the chasers get a line each. */
const Board = ({ title, rows, lazy }: { title: string; rows: Row[]; lazy: boolean }) => {
  const [a, ...rest] = rows, c = duel(a as any, { color: "5f6b85" });
  return (
    <section className="panel"><Link prefetch={false} href={`/player/${a.id}`} className="group relative isolate flex h-60 flex-col justify-between overflow-hidden p-5 text-white" style={{ background: c.home }}>
      <BigLogo lazy={lazy} id={a.tid} className={`absolute -z-10 w-auto ${hasPhoto(a.id) ? "-left-10 top-6 h-56 opacity-20" : "right-4 top-10 h-36 transition-transform duration-300 group-hover:scale-105"}`} /><Cutout lazy={lazy} id={a.id} className="absolute -right-12 bottom-0 -z-10 h-52 w-auto transition-transform duration-300 group-hover:scale-[1.03]" /><span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
      <h3 className="font-semibold">{title}</h3><span><span className="num block text-7xl">{a.v}</span><b className="display mt-1 block text-3xl">{a.name}</b><span className="text-sm text-white/85">{a.team}</span></span></Link>
      <ol className="divide-y divide-line px-5">{rest.map((r, i) => <li key={i}><Link prefetch={false} href={`/player/${r.id}`} className="flex items-center gap-3 py-2.5 hover:underline"><Face id={r.id} color={r.color} size={38} /><span className="min-w-0 flex-1"><b className="block truncate leading-tight">{r.name}</b><span className="text-xs text-soft">{r.team}</span></span><span className="num text-2xl">{r.v}</span></Link></li>)}</ol></section>);
};
export default async function Page() {
  const div = await division(), d = leaders(div);
  return <div className="wrap mt-8 space-y-14 md:mt-12"><section><h1 className="display text-6xl md:text-8xl">Season leaders</h1><p className="mb-6 mt-3 text-soft">{DIVISIONS[div]} players averaging 20 or more minutes.</p><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.season.map(([t, r], i) => <Board lazy={i > 1} key={t} title={t} rows={r} />)}</div></section><section><Head>Best single games</Head><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.game.map(([t, r]) => <Board lazy key={t} title={t} rows={r} />)}</div></section></div>;
}

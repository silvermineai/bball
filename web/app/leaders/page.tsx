import Link from "next/link";
import { leaders } from "@/lib/db";
export const metadata = { title: "Leaders" };
export const dynamic = "force-dynamic";
export default function Page() {
  const d = leaders();
  const block = ([title, rows]: [string, Record<string, any>[]]) => (
    <section key={title}><h3 className="mb-1 font-bold">{title}</h3><ol className="divide-y divide-line">{rows.map((r, i) => <li key={i}><Link prefetch={false} href={`/player/${r.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-key"><span><b>{r.name}</b><span className="block text-sm text-soft">{r.team}</span></span><span className="wide text-2xl">{r.v}</span></Link></li>)}</ol></section>);
  return <div className="space-y-10"><div><h1 className="wide text-3xl">Season leaders</h1><p className="mb-5 text-soft">Players averaging 20 or more minutes.</p><div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{d.season.map(block)}</div></div><div><h2 className="wide mb-4 text-3xl">Best single games</h2><div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{d.game.map(block)}</div></div></div>;
}

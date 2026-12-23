import Link from "next/link";
import { teams } from "@/lib/db";
import { signed } from "@shared/core";
export const metadata = { title: "Teams" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ conf?: string }> }) {
  const all = teams(), { conf } = await searchParams, confs = [...new Set(all.map((t) => t.conf).filter(Boolean))].sort() as string[];
  const list = conf ? all.filter((t) => t.conf === conf) : all;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="wide text-3xl">{conf ?? "Every Division I team"}</h1><p className="max-w-prose text-soft">Ranked by strength: points better than an average team per 100 possessions, adjusted for schedule.</p></div>
        <form className="flex gap-2"><select name="conf" defaultValue={conf ?? ""} aria-label="Conference" className="h-11 rounded-full border border-line bg-card px-4"><option value="">All conferences</option>{confs.map((c) => <option key={c}>{c}</option>)}</select><button className="h-11 rounded-full bg-ink px-5 font-semibold text-floor">Show</button></form></div>
      <div className="overflow-x-auto rounded-xl bg-card px-4"><table className="w-full"><thead className="text-sm text-soft"><tr>{["", "Team", "Record", "Strength", "Offense", "Defense", "Pace"].map((h, i) => <th key={h} className={`py-3 font-normal ${i < 2 ? "text-left" : "text-right"} ${i > 3 ? "hidden sm:table-cell" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{list.map((t) => <tr key={t.id} className="border-t border-line"><td className="w-10 text-soft">{t.rank}</td><td className="py-2.5"><Link prefetch={false} href={`/team/${t.id}`} className="font-semibold hover:text-key"><span className="mr-2.5 inline-block size-3 rounded-full" style={{ background: `#${t.color}` }} />{t.name}</Link> <span className="hidden text-sm text-soft md:inline">{t.conf}</span></td><td className="text-right">{t.w}–{t.l}</td><td className="wide text-right">{signed(t.em!)}</td>{[t.off, -t.def, t.tempo].map((v, i) => <td key={i} className="hidden text-right sm:table-cell">{signed(v)}</td>)}</tr>)}</tbody></table></div>
    </div>
  );
}

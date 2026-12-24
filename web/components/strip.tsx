import Link from "next/link";
import { strip } from "@/lib/db";
import { dayText, tipText, type Game } from "@shared/core";
import { Clock } from "./clock";
import { Logo } from "./pics";

const Cell = ({ g }: { g: Game }) => (
  <Link prefetch={false} href={`/game/${g.id}`} className="block w-36 shrink-0 border-r border-white/15 px-3 py-2 text-white hover:bg-white/10">
    <span className="block text-[.68rem] leading-4 text-white/60">{g.final ? "Final" : <Clock tip={g.tip} tbd={g.tbd} final={g.final} initial={tipText({ ...g, tbd: true })} />}</span>
    {([[g.away, g.as, g.hs], [g.home, g.hs, g.as]] as const).map(([t, s, o]) => (
      <span key={t.id} className={`flex h-5 items-center gap-1.5 text-[.8rem] font-semibold ${g.final && s! < o! ? "text-white/55" : ""}`}><Logo id={t.id} size={16} on="dark" />{t.rank && t.rank <= 25 ? <small className="text-[.65rem] font-normal text-white/60">{t.rank}</small> : null}<span className="truncate">{t.abbr}</span><span className="ml-auto">{g.final ? s : ""}</span></span>))}
  </Link>
);
const Day = ({ d, label }: { d: string; label: string }) => <Link prefetch={false} href={`/?date=${d}`} className="flex w-19 shrink-0 flex-col justify-center border-r border-white/15 px-3 text-xs text-white hover:bg-white/10"><b>{label}</b><span className="text-white/60">{dayText(d).replace(/^\w+, /, "")}</span></Link>;
/** Score strip across the top of every page. */
export function Strip({ div }: { div: number }) {
  const s = strip(div);
  return <nav aria-label="Scores" className="border-b border-white/15 bg-black"><div className="quiet flex h-19 overflow-x-auto">
    {s.last.games.length > 0 && <><Day d={s.last.date} label="Scores" />{s.last.games.map((g) => <Cell key={g.id} g={g} />)}</>}
    {s.next.games.length > 0 && <><Day d={s.next.date} label="Next up" />{s.next.games.map((g) => <Cell key={g.id} g={g} />)}</>}
  </div></nav>;
}

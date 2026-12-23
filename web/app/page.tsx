import Link from "next/link";
import { GameCard, Race } from "@/components/game";
import { day, meta, nearestDay, profile, who } from "@/lib/db";
import { dayText, today, type Game } from "@shared/core";

const SORTS: Record<string, [string, (a: Game, b: Game) => number]> = {
  time: ["By tip time", () => 0],
  close: ["Closest", (a, b) => Math.abs((a.win ?? 9) - 0.5) - Math.abs((b.win ?? 9) - 0.5)],
  best: ["Best teams", (a, b) => rank(a) - rank(b)],
  gap: ["Biggest gaps", (a, b) => gap(b) - gap(a)],
};
const rank = (g: Game) => (g.home.rank ?? 400) + (g.away.rank ?? 400);
const gap = (g: Game) => (g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : -1);

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string; sort?: string }> }) {
  const q = await searchParams, u = await who();
  const date = q.date && /^\d{4}-\d\d-\d\d$/.test(q.date) ? q.date : nearestDay(today());
  const sort = q.sort && q.sort in SORTS ? q.sort : "time";
  const d = day(u.id, date), list = sort === "time" ? d.games : [...d.games].sort(SORTS[sort][1]);
  const href = (o: { date?: string; sort?: string }) => `/?${new URLSearchParams({ date, sort, ...o })}`;
  const step = "grid h-11 min-w-11 place-items-center rounded-full bg-card px-3 text-xl font-bold";
  return (
    <div className="space-y-5">
      <Race p={profile(u)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {d.previous && <Link prefetch={false} href={href({ date: d.previous })} aria-label={`Previous games, ${dayText(d.previous)}`} className={step}>‹</Link>}
          <h1 className="wide text-2xl md:text-3xl">{date === today() ? "Tonight’s games" : dayText(date, true)}</h1>
          {d.next && <Link prefetch={false} href={href({ date: d.next })} aria-label={`Next games, ${dayText(d.next)}`} className={step}>›</Link>}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Sort games">
          {Object.entries(SORTS).map(([k, [t]]) => <Link prefetch={false} key={k} href={href({ sort: k })} aria-current={k === sort ? "true" : undefined} className={`flex h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold ${k === sort ? "bg-ink text-floor" : "bg-card"}`}>{t}</Link>)}
        </div>
      </div>
      <p className="text-sm text-soft">Each bar splits at the model’s win chance. The white pointers mark Vegas.</p>
      {list.length ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{list.map((g) => <GameCard key={g.id} game={g} />)}</div>
        : <p className="rounded-xl bg-card p-6">No games on this date. {d.next && <Link prefetch={false} className="font-semibold text-key underline" href={href({ date: d.next })}>Go to {dayText(d.next)}</Link>}</p>}
      <p className="text-sm text-soft">Scores through {dayText(meta("scores_through"))}. Data from <a className="underline" href="https://github.com/sportsdataverse/sportsdataverse-data">SportsDataverse</a>, lines from DraftKings.</p>
    </div>
  );
}

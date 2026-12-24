import Link from "next/link";
import { GameCard } from "@/components/card";
import { Head, Race } from "@/components/game";
import { Face, Logo } from "@/components/pics";
import { Poster } from "@/components/poster";
import { StoryTile } from "@/components/story";
import { day, division, featured, openingDay, profile, rail, scorers, stars, stories, top, who } from "@/lib/db";
import { dayText, signed, today, type Game } from "@shared/core";

const SORTS: Record<string, [string, (a: Game, b: Game) => number]> = {
  best: ["Best teams", (a, b) => rank(a) - rank(b)],
  time: ["Tip time", () => 0],
  close: ["Closest", (a, b) => Math.abs((a.win ?? 9) - 0.5) - Math.abs((b.win ?? 9) - 0.5)],
  gap: ["Model vs Vegas", (a, b) => gap(b) - gap(a)],
};
const rank = (g: Game) => Math.min(g.home.rank ?? 400, g.away.rank ?? 400) + Math.max(g.home.rank ?? 400, g.away.rank ?? 400) / 2;
const gap = (g: Game) => (g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : -1);

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string; sort?: string }> }) {
  const q = await searchParams, u = await who(), div = await division(), picked = q.date && /^\d{4}-\d\d-\d\d$/.test(q.date) ? q.date : null;
  const date = picked ?? openingDay(today(), div), sort = q.sort && q.sort in SORTS ? q.sort : "best";
  const d = day(u.id, date, div), ranked = sort === "time" ? d.games : [...d.games].sort(SORTS[sort][1]);
  const list = ranked.filter((g) => g.win !== null), rest = ranked.filter((g) => g.win === null);
  const hero = picked ? null : featured(u.id, today(), div), news = picked ? null : stories(div);
  const href = (o: { date?: string; sort?: string }) => `/?${new URLSearchParams({ date, ...(sort === "best" ? {} : { sort }), ...o })}#scores`;
  const arrow = "grid w-10 shrink-0 place-items-center text-2xl text-soft hover:text-ink";
  return (
    <>
      {hero && <Poster game={hero} stars={stars(hero)} lead="Game to watch" linked />}
      {news && news.list.length > 0 && <section className="wrap mt-10"><Head sub={`${dayText(news.date, true)}`}>Last time out</Head>
        <div className="grid gap-4 md:grid-cols-[1.35fr_1fr]">{news.list.map((s, i) => <StoryTile key={s.kind} s={s} lead={i === 0 && news.list.length === 3} />)}</div></section>}

      <div className="wrap mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section id="scores" className="min-w-0 scroll-mt-20">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            {picked ? <h1 className="display text-5xl md:text-6xl">{date === today() ? "Today" : dayText(date, true)}</h1> : <h2 className="display text-5xl md:text-6xl">{date === today() ? "Today" : dayText(date, true)}</h2>}
            <div className="quiet -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Sort games">
              {Object.entries(SORTS).filter(([k]) => k !== "gap" || div === 1).map(([k, [t]]) => <Link prefetch={false} key={k} href={href({ sort: k })} aria-current={k === sort ? "true" : undefined} className={`flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${k === sort ? "bg-ink text-floor" : "text-soft hover:text-ink"}`}>{t}</Link>)}
            </div>
          </div>
          <nav aria-label="Choose a day" className="panel mb-4 flex">
            {d.previous && <Link prefetch={false} href={href({ date: d.previous })} aria-label={`Previous games, ${dayText(d.previous)}`} className={arrow}>‹</Link>}
            <div className="quiet flex flex-1 overflow-x-auto">{rail(date, div).map((r, i) => { const [w, md] = dayText(r.date).split(", "), on = r.date === date; return (
              <Link prefetch={false} key={r.date} href={href({ date: r.date })} aria-current={on ? "date" : undefined} className={`${i < 2 ? "max-md:hidden" : ""} flex min-w-16 flex-1 flex-col items-center border-b-[3px] py-2.5 ${on ? "border-key" : "border-transparent text-soft hover:text-ink"}`}><span className="navtype text-xl">{w}</span><span className="mt-0.5 text-xs">{md}</span></Link>); })}</div>
            {d.next && <Link prefetch={false} href={href({ date: d.next })} aria-label={`Next games, ${dayText(d.next)}`} className={arrow}>›</Link>}
          </nav>
          {list.length > 0 && <div className="board md:grid-cols-2">{list.map((g) => <GameCard key={`${g.id}${g.pick?.side}${g.pick?.won}`} game={g} />)}{list.length % 2 === 1 && <div className="hidden md:block" />}</div>}
          {rest.length > 0 && <><h3 className="mb-3 mt-8 font-bold">{list.length ? "Also playing" : "Games against other divisions"}</h3><div className="board md:grid-cols-2">{rest.map((g) => <GameCard key={g.id} game={g} />)}{rest.length % 2 === 1 && <div className="hidden md:block" />}</div></>}
          {!ranked.length && <p className="panel p-6">No games on this date. {d.next && <Link prefetch={false} className="font-semibold text-vegas underline" href={href({ date: d.next })}>Go to {dayText(d.next)}</Link>}</p>}
        </section>

        <aside className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
          <div className="sm:col-span-2 lg:col-span-1"><Race p={profile(u)} /></div>
          <Side title="Top 10" href="/teams" link="All rankings">{top(10, div).map((t) => <li key={t.id}><Link prefetch={false} href={`/team/${t.id}`} className="flex items-center gap-2 px-5 py-2 hover:bg-floor"><span className="num w-5 text-xl text-soft">{t.rank}</span><Logo id={t.id} size={26} /><b className="min-w-0 flex-1 truncate">{t.name}</b><span className="text-xs text-soft">{t.w}–{t.l}</span><span className="num w-10 text-right text-lg">{signed(t.em!)}</span></Link></li>)}</Side>
          <Side title="Top scorers" href="/leaders" link="All leaders">{scorers(6, div).map((p) => <li key={p.id}><Link prefetch={false} href={`/player/${p.id}`} className="flex items-center gap-3 px-5 py-2 hover:bg-floor"><Face id={p.id} size={40} /><span className="min-w-0 flex-1"><b className="block truncate leading-tight">{p.name}</b><span className="text-xs text-soft">{p.school}</span></span><span className="num text-2xl">{p.ppg.toFixed(1)}</span></Link></li>)}</Side>
        </aside>
      </div>
    </>
  );
}
const Side = ({ title, href, link, children }: { title: string; href: string; link: string; children: React.ReactNode }) => (
  <section className="panel self-start pb-2"><div className="flex items-end justify-between px-5 pb-2 pt-4"><h2 className="display text-3xl">{title}</h2><Link prefetch={false} href={href} className="text-sm font-semibold text-vegas hover:underline">{link}</Link></div><ol>{children}</ol></section>
);

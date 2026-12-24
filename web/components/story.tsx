import Link from "next/link";
import { duel, pct, type Team } from "@shared/core";
import type { Story } from "@/lib/db";
import { BigLogo, Cutout, hasPhoto, Logo } from "./pics";

const surname = (n: string) => n.replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" ").slice(1).join(" ") || n;
/** Headline tile for a finished game. The words come from the result. */
export function StoryTile({ s, lead }: { s: Story; lead?: boolean }) {
  const g = s.game, home = g.hs! > g.as!, w = home ? g.home : g.away, l = home ? g.away : g.home, hi = Math.max(g.hs!, g.as!), lo = Math.min(g.hs!, g.as!);
  const t: Team = s.player ? (s.player.team === g.home.id ? g.home : g.away) : w, c = duel(t, { color: "5f6b85" });
  const p = g.win === null ? null : home ? g.win : 1 - g.win, gap = hi - lo;
  const [title, body] = s.kind === "upset" ? [`${w.name} ${p! < 0.3 ? "stuns" : "tops"} ${l.name}`, `The model gave ${w.abbr} a ${pct(p!)} chance.`]
    : s.kind === "star" ? [`${surname(s.player!.name)} drops ${s.player!.pts}`, `${s.player!.name} added ${s.player!.reb} rebounds and ${s.player!.ast} ${s.player!.ast === 1 ? "assist" : "assists"} for ${t.name}.`]
    : [gap <= 5 ? `${w.name} survives ${l.name}` : `${w.name} beats ${l.name}`, gap <= 5 ? `Decided by ${gap} ${gap === 1 ? "point" : "points"}, the tightest big game of the day.` : `By ${gap} points.`];
  return (
    <Link prefetch={false} href={`/game/${g.id}`} className={`group relative isolate flex min-h-80 flex-col md:min-h-72 justify-end overflow-hidden rounded-xl p-5 text-white ${lead ? "min-h-96 md:row-span-2 md:min-h-[30rem] md:p-7" : ""}`} style={{ background: c.home }}>
      {s.player && hasPhoto(s.player.id) ? <><BigLogo id={t.id} className="absolute -right-10 -top-14 -z-10 h-64 w-auto opacity-20" /><Cutout id={s.player.id} className="fade-b absolute -right-10 bottom-[26%] -z-10 h-[72%] w-auto md:-right-6 md:bottom-0 md:h-[88%] transition-transform duration-300 group-hover:scale-[1.03]" /></>
        : <BigLogo id={t.id} className={`absolute -z-10 transition-transform duration-300 group-hover:scale-[1.03] ${lead ? "left-1/2 top-[8%] h-[62%] w-auto -translate-x-1/2" : "-right-8 -top-8 h-56 w-auto"}`} />}
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
      <h3 className={`display ${lead ? "text-6xl md:text-7xl" : "max-w-[85%] text-4xl md:text-5xl"}`}>{title}</h3>
      <p className="mt-2 max-w-md text-sm text-white/85">{body}</p>
      <p className="mt-3 flex items-center gap-2 text-sm font-semibold"><Logo id={w.id} size={20} on="dark" />{w.abbr} {hi}<Logo id={l.id} size={20} on="dark" className="ml-2" /><span className="text-white/75">{l.abbr} {lo}</span></p>
    </Link>
  );
}

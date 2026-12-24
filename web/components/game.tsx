import Link from "next/link";
import type { Profile, Tally } from "@shared/core";

/** Section heading: poster type with an optional line of explanation and a link. */
export const Head = ({ children, sub, href, link }: { children: React.ReactNode; sub?: string; href?: string; link?: string }) => (
  <div className="mb-5"><div className="flex items-end justify-between gap-4"><h2 className="display text-4xl md:text-5xl">{children}</h2>{href && <Link prefetch={false} href={href} className="whitespace-nowrap text-sm font-semibold text-vegas hover:underline">{link}</Link>}</div>{sub && <p className="mt-2 max-w-prose text-soft">{sub}</p>}</div>
);

const Rec = ({ who, t, c }: { who: string; t: Tally; c: string }) => <div><dd className={`num text-4xl ${c}`}>{t.right}–{t.games - t.right}</dd><dt className="mt-1 text-xs text-soft">{who}</dt></div>;
/** Season-long race: you, the model and Vegas on the games you picked. */
export function Race({ p }: { p: Profile }) {
  const done = (p.xp - p.floor) / (p.next - p.floor);
  return (
    <section aria-label="Your season" className="panel">
      <div className="flex items-end justify-between gap-3 bg-[#d6001c] px-5 py-4 text-white"><div><p className="text-xs">Level {p.level}</p><h2 className="display mt-1 text-4xl">{p.title}</h2></div><p className="num text-right text-4xl">{p.xp}<span className="mt-1 block font-sans text-xs font-normal tracking-normal">points</span></p></div>
      <div className="p-5">
        <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to next level"><div className="h-full rounded-full bg-key" style={{ width: `${Math.max(done * 100, 2)}%` }} /></div>
        <p className="mt-2 text-xs text-soft">{p.next - p.xp} points to level {p.level + 1}</p>
        <dl className="mt-5 grid grid-cols-3 gap-3"><Rec who="You" t={p.you} c="text-key" /><Rec who="Model" t={p.model} c="" /><Rec who="Vegas" t={p.vegas} c="text-vegas" /></dl>
        <p className="mt-4 text-sm text-soft">{p.you.games + p.open === 0 ? "Tap a percentage to pick that team. Underdogs pay more. Picks lock at tip." : `${p.streak > 1 ? `${p.streak} straight correct. ` : ""}${p.open ? `${p.open} ${p.open === 1 ? "pick" : "picks"} waiting on a result.` : "All your picks are settled."}`}</p>
      </div>
    </section>
  );
}

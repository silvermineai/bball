"use client";
import { useMemo, useState } from "react";
import { fitOf, rateFive, signed, type LineupModel, type Player, type Unit } from "@shared/core";

const last = (n: string) => { const w = n.replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" "); return w.slice(1).join(" ") || n; };
/** Tap five players, get a projection, and try to beat the five the model would play. */
export function LineupLab({ players, units, model }: { players: Player[]; units: Unit[]; model: LineupModel }) {
  const by = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const best = units.filter((u) => u.kind === "best"), used = units.filter((u) => u.kind === "used");
  const [five, set] = useState<number[]>(() => (used[0]?.players ?? players.slice(0, 5).map((p) => p.id)).filter((i) => by.has(i)));
  const pool = players.filter((p) => p.mpg >= 6).slice(0, 12), on = five.map((i) => by.get(i)!).filter(Boolean);
  const rating = on.length === 5 ? rateFive(on, model) : null, fit = fitOf(on), target = best[0]?.proj ?? 3;
  const seen = units.find((u) => u.players.length === 5 && u.players.every((i) => five.includes(i)));
  const toggle = (id: number) => set(five.includes(id) ? five.filter((x) => x !== id) : five.length < 5 ? [...five, id] : five);
  const mark = rating === null ? null : Math.max(2, Math.min(98, ((rating + 8) / 16) * 100));
  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
      <div>
        <div className="flex items-end justify-between gap-4">
          <p aria-live="polite">{rating === null ? <span className="text-lg">Pick {5 - on.length} more</span> : <><span className={`wide text-5xl ${rating >= 0 ? "text-good" : "text-bad"}`}>{signed(rating)}</span><span className="ml-2 text-soft">per 100 possessions</span></>}</p>
          {best[0] && <button type="button" onClick={() => set(best[0].players)} className="h-10 rounded-full bg-key px-4 text-sm font-semibold text-floor">Show the model’s five</button>}
        </div>
        <div className="relative my-4 h-3 rounded-full bg-gradient-to-r from-bad via-line to-good" aria-hidden>
          <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${((target + 8) / 16) * 100}%` }} />
          {mark !== null && <span className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-card bg-ball transition-[left]" style={{ left: `${mark}%` }} />}
        </div>
        <p className="mb-4 text-sm text-soft">{rating === null ? "Compared with this team’s usual look." : rating >= target - 0.05 ? "That matches or beats the best five the model found." : `The best five the model found rates ${signed(target)}.`}{" "}
          {on.length > 0 && `${fit.shooters} ${fit.shooters === 1 ? "shooter" : "shooters"}, ${fit.bigs} ${fit.bigs === 1 ? "big" : "bigs"}, ${fit.creators} ${fit.creators === 1 ? "creator" : "creators"}.`}{" "}
          {rating !== null && (seen && seen.poss ? `They have played ${seen.poss} possessions together.` : "Not one of their main groups so far.")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {pool.map((p) => { const sel = five.includes(p.id); return (
            <button key={p.id} type="button" aria-pressed={sel} disabled={!sel && five.length === 5} onClick={() => toggle(p.id)}
              className={`flex min-h-14 items-center justify-between gap-2 rounded-lg border-2 px-3 text-left disabled:opacity-45 ${sel ? "border-key bg-key-soft" : "border-line"}`}>
              <span className="min-w-0"><b className="block truncate leading-tight">{last(p.name)}</b><span className="text-sm text-soft">{p.pos} {p.ht}</span></span>
              <span className="wide text-lg">{p.ovr ?? "–"}</span>
            </button>); })}
        </div>
      </div>
      <div className="space-y-5">
        <Groups title="Groups the model would try" list={best} by={by} pick={set} /><Groups title="Groups the coach has used most" list={used} by={by} pick={set} />
      </div>
    </div>
  );
}
function Groups({ title, list, by, pick }: { title: string; list: Unit[]; by: Map<number, Player>; pick: (f: number[]) => void }) {
  if (!list.length) return null;
  return (
    <div><h3 className="mb-1 font-bold">{title}</h3>
      <ul className="divide-y divide-line">{list.slice(0, 4).map((u, i) => (
        <li key={i}><button type="button" onClick={() => pick(u.players.filter((x) => by.has(x)))} className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-key">
          <span className="text-sm">{u.players.map((x) => last(by.get(x)?.name ?? "Unknown")).join(", ")}{u.poss > 0 && u.net !== null && <span className="block text-soft">{u.poss} possessions, {signed(u.net, 0)} so far</span>}</span>
          <b className={u.proj >= 0 ? "text-good" : "text-bad"}>{signed(u.proj)}</b></button></li>))}</ul></div>
  );
}

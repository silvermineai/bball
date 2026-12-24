"use client";
import { useMemo, useState } from "react";
import { Face } from "./pics";
import { COURT, FRESH, nextShot, pct, SPOTS, SPOT_LABELS, SPOT_PATHS, type Player, type ShotContext, type ShotModel } from "@shared/core";

/** Half court. Deeper red means more likely. */
export function Court({ p, fg, active, onPick }: { p: number[]; fg?: number[]; active?: number | null; onPick?: (i: number) => void }) {
  const top = Math.max(...p), best = p.indexOf(top);
  return (
    <svg viewBox="-25.5 -30.5 51 36.5" className="w-full rounded-lg" role="img" aria-label={`Shot map. ${SPOTS.map((s, i) => `${s} ${pct(p[i])}`).join(", ")}.`}>
      <rect x="-25.5" y="-30.5" width="51" height="36.5" fill="var(--court)" />
      <g transform="scale(1,-1)">
        {SPOT_PATHS.map((d, i) => <path key={i} d={d} className={`spot ${onPick ? "cursor-pointer" : ""}`} fill="#d6001c" fillOpacity={0.03 + 0.95 * (p[i] / top) ** 1.35} stroke={active === i ? "var(--ink)" : "var(--court-line)"} strokeWidth={active === i ? 0.6 : 0.16} onClick={onPick && (() => onPick(i))} />)}
        <g fill="none" stroke="var(--court-line)" strokeWidth=".18"><path d={`M-25,${COURT.base}H25`} /><circle cx="0" cy="13.750" r="6" /><path d="M-3,-1.250H3" strokeWidth=".5" /><circle cx="0" cy="0" r=".750" stroke="var(--ink)" strokeWidth=".35" /></g>
      </g>
      {SPOT_LABELS.map(([x, y], i) => {
        const on = p[i] / top > 0.6;
        return <g key={i} transform={`translate(${x},${-y})`} textAnchor="middle" fill={on ? "#fff" : "var(--ink)"} className="pointer-events-none">
          <text fontSize={i === 3 || i === 4 ? 2.1 : i === 0 ? 2.5 : i === best ? 4 : 3} fontWeight="800" className="num">{pct(p[i])}</text>
          {fg && i !== 3 && i !== 4 && <text y={i === 0 ? 4.7 : 2} fontSize="1.35" fontWeight="500">makes {Math.round(fg[i] * 100)}%</text>}
        </g>;
      })}
    </svg>
  );
}

const Toggle = ({ on, set, children }: { on: boolean; set: () => void; children: React.ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={set} className={`press h-10 shrink-0 rounded-full border-2 px-4 text-sm font-semibold ${on ? "border-ink bg-ink text-floor" : "border-line hover:border-ink"}`}>{children}</button>
);
/** What-if tool: change what just happened and watch the next shot move. */
export function NextShot({ player, model, allow, against }: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
  const [c, set] = useState<ShotContext>(FRESH);
  const s = player.shots!;
  const p = useMemo(() => nextShot(model, s.share, allow ?? null, c), [model, s, allow, c]);
  const best = p.indexOf(Math.max(...p)), value = p.reduce((a, v, i) => a + v * s.fg[i] * model.points[i], 0);
  const attempts = s.att.reduce((a, b) => a + b, 0);
  return (
    <div className="grid gap-6 md:grid-cols-[1.35fr_1fr] md:items-center">
      <Court p={p} fg={s.fg} active={c.last} onPick={(i) => set({ ...c, last: c.last === i ? null : i, made: c.last === i ? false : c.made })} />
      <div className="space-y-4">
        <div><p className="num text-7xl">{pct(p[best])}</p><h3 className="display mt-1 text-4xl">{SPOTS[best]}</h3></div>
        <p className="text-soft">{pct(p.slice(3).reduce((a, b) => a + b, 0))} of the time it’s a three. A shot is worth {value.toFixed(2)} points on average{against ? ` against ${against}` : ""}.</p>
        <fieldset><legend className="mb-2 font-semibold">What just happened?</legend>
          <div className="flex flex-wrap gap-2">
            <Toggle on={c.last === null} set={() => set({ ...c, last: null, made: false, hot: false })}>Hasn’t shot yet</Toggle>
            <Toggle on={c.last !== null && c.made} set={() => set({ ...c, last: c.last ?? best, made: true })}>Made the last one</Toggle>
            <Toggle on={c.last !== null && !c.made} set={() => set({ ...c, last: c.last ?? best, made: false, hot: false })}>Missed it</Toggle>
            <Toggle on={c.hot} set={() => set({ ...c, last: c.last ?? best, made: true, hot: !c.hot })}>Three straight makes</Toggle>
            <Toggle on={c.second} set={() => set({ ...c, second: !c.second })}>Second half</Toggle>
            <Toggle on={c.late} set={() => set({ ...c, late: !c.late })}>Last minute</Toggle>
          </div></fieldset>
        <p className="text-sm text-soft">{c.last === null ? "Tap a spot on the floor to say where the last shot came from." : `Last shot: ${SPOTS[c.last].toLowerCase()}.`} Based on {attempts} attempts this season, blended with last season and similar players when that’s thin.</p>
      </div>
    </div>
  );
}
export function ShotPicker({ players, model, allow, against }: { players: Player[]; model: ShotModel; allow: number[] | null; against: string }) {
  const list = players.filter((p) => p.shots), [i, set] = useState(0), p = list[i];
  if (!p) return <p className="text-soft">No shot locations recorded for this team yet.</p>;
  return (
    <div className="space-y-4">
      <div className="quiet -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:-mx-6 md:px-6" role="group" aria-label="Choose a player">{list.map((q, j) => <Toggle key={q.id} on={i === j} set={() => set(j)}><span className="flex items-center gap-2 whitespace-nowrap"><span className="-ml-2.5"><Face id={q.id} size={28} /></span>{q.name}</span></Toggle>)}</div>
      <NextShot key={p.id} player={p} model={model} allow={allow} against={against} />
    </div>
  );
}

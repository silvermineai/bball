"use client";
import { useEffect, useMemo, useState } from "react";
import { Face } from "./pics";
import { ARC_PATH, COURT, FRESH, HEAT, heat, hexPath, hexSizes, nextShot, pct, seasonName, SPOTS, SPOT_LABELS, SPOT_PATHS, type Player, type ShotContext, type ShotMap, type ShotModel } from "@shared/core";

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
type View = "next" | "heat";
/** Two ways to read the floor: a forecast of the next shot, or every shot already taken. */
export function NextShot(props: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
  const [view, set] = useState<View>("next"), id = props.player.id;
  const [maps, setMaps] = useState<ShotMap[] | null>(null), [error, setError] = useState(false), [season, setSeason] = useState<number | null>(null), [tries, retry] = useState(0);
  useEffect(() => {
    if (view !== "heat" || maps) return;
    const c = new AbortController(); setError(false);
    fetch(`/api/shots/${id}`, { signal: c.signal }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(setMaps).catch(() => { if (!c.signal.aborted) setError(true); });
    return () => c.abort();
  }, [view, id, maps, tries]);
  const map = maps?.find((m) => m.season === season) ?? maps?.[0];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Court view" className="flex rounded-full bg-floor p-1">{([["next", "Next shot"], ["heat", "Heat map"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => set(k)} className={`press h-9 rounded-full px-4 text-sm font-semibold ${view === k ? "bg-ink text-floor" : "text-soft hover:text-ink"}`}>{t}</button>)}</div>
        {view === "heat" && maps && maps.length > 0 && <div role="group" aria-label="Season" className="quiet flex max-w-full gap-1 overflow-x-auto">{maps.map((m) => <button key={m.season} type="button" aria-pressed={m === map} onClick={() => setSeason(m.season)} className={`press h-9 whitespace-nowrap rounded-full border-2 px-3.5 text-sm font-semibold ${m === map ? "border-ink" : "border-transparent text-soft hover:text-ink"}`}>{seasonName(m.season)}</button>)}</div>}
      </div>
      {view === "next" ? <Forecast {...props} /> : map ? <HeatMap key={map.season} map={map} name={props.player.name} /> : <div className="grid aspect-[51/36.5] place-items-center rounded-lg bg-floor p-6 text-center text-soft md:w-[57%]">
        {error ? <p role="alert">The heat map didn’t load. <button type="button" onClick={() => retry(tries + 1)} className="font-semibold text-vegas underline">Try again</button></p> : maps ? <p>No shot locations recorded for {props.player.name}.</p> : <p aria-live="polite">Loading every shot</p>}</div>}
    </div>
  );
}
const rate = (m: number, a: number) => (a ? `${Math.round((m / a) * 100)}%` : "–");
/** Every shot in a season, grouped into two-foot hexagons. Bigger means more tries, redder means better than the league from there. */
function HeatMap({ map: m, name }: { map: ShotMap; name: string }) {
  const size = useMemo(() => hexSizes(m), [m]), add = (v: number[], from: number, to: number) => v.slice(from, to).reduce((a, b) => a + b, 0);
  const total = add(m.att, 0, 8), twos = [add(m.made, 0, 3), add(m.att, 0, 3)], threes = [add(m.made, 3, 8), add(m.att, 3, 8)];
  return (
    <div className="grid gap-6 md:grid-cols-[1.35fr_1fr] md:items-start">
      <figure>
        <svg viewBox="-25.5 -30.5 51 36.5" className="w-full rounded-lg" role="img" aria-label={`${name}, ${seasonName(m.season)}: ${total} shots. ${SPOTS.map((s, i) => `${s} ${m.made[i]} of ${m.att[i]}`).join(", ")}.`}>
          <rect x="-25.5" y="-30.5" width="51" height="36.5" fill="var(--court)" />
          <g transform="scale(1,-1)">
            <g fill="none" stroke="var(--court-line)" strokeWidth=".18"><path d={`M-25,30V${COURT.base}H25V30`} /><path d={ARC_PATH} /><path d={`M-6,${COURT.base}V13.75H6V${COURT.base}`} /><circle cx="0" cy="13.750" r="6" /><path d="M-4,-1.250V0A4,4 0 0 0 4,0V-1.250" /></g>
            {m.hex.map(([i, n, d]) => <path key={i} d={hexPath(i, size(n))} fill={heat(d)}><title>{`${n} ${n === 1 ? "try" : "tries"} here. Around this spot: ${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d)} against the league`}</title></path>)}
            <g fill="none" className="pointer-events-none"><path d="M-3,-1.250H3" stroke="var(--ink)" strokeWidth=".4" /><circle cx="0" cy="0" r=".750" stroke="var(--ink)" strokeWidth=".35" /></g>
          </g>
        </svg>
        <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-soft">
          <span className="flex items-center gap-2">Below average<span className="flex">{HEAT.map((c) => <svg key={c} viewBox="-1.1 -1.200 2.200 2.400" className="size-5"><path d={hexPath(0, 0.95)} transform="translate(25,5.25)" fill={c} /></svg>)}</span>Above average</span>
          <span className="flex items-center gap-1.5">Fewer tries{[0.4, 0.65, 0.95].map((k) => <svg key={k} viewBox="-1.1 -1.200 2.200 2.400" className="size-5"><path d={hexPath(0, k)} transform="translate(25,5.25)" fill="var(--soft)" /></svg>)}More</span>
        </figcaption>
      </figure>
      <div>
        <dl className="grid grid-cols-3 gap-3">{([["Shots", String(total)], ["Twos", rate(twos[0], twos[1])], ["Threes", rate(threes[0], threes[1])]] as const).map(([k, v]) => <div key={k}><dd className="num text-4xl md:text-5xl">{v}</dd><dt className="mt-1 text-xs text-soft">{k}</dt></div>)}</dl>
        <table className="mt-4 w-full"><thead className="text-xs text-soft"><tr><th className="py-1.5 text-left font-normal">Spot</th><th className="text-right font-normal">Made</th><th className="text-right font-normal">Rate</th><th className="text-right font-normal">League</th></tr></thead>
          <tbody>{SPOTS.map((s, i) => { const p = m.att[i] ? m.made[i] / m.att[i] : null, d = p === null ? 0 : (p - m.league[i]) * 100; return <tr key={s} className="border-t border-line"><td className="py-2 font-semibold">{s}</td><td className="text-right text-soft">{m.made[i]}/{m.att[i]}</td><td className="num text-right text-2xl"><span className={m.att[i] >= 20 && Math.abs(d) >= 4 ? (d > 0 ? "text-good" : "text-bad") : ""}>{p === null ? "–" : `${Math.round(p * 100)}%`}</span></td><td className="text-right text-soft">{Math.round(m.league[i] * 100)}%</td></tr>; })}</tbody></table>
        <p className="mt-3 text-sm text-soft">Color compares the make rate around each spot with all of Division I. A few shots only move it a little.</p>
      </div>
    </div>
  );
}
/** What-if tool: change what just happened and watch the next shot move. */
function Forecast({ player, model, allow, against }: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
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

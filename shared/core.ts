// Types and math used by both the web app and the phone app. No dependencies.

export type Team = {
  id: number; name: string; abbr: string; mascot: string; color: string; alt: string; conf: string | null;
  /** 1, 2 or 3; 0 for schools outside the NCAA */
  div: number;
  w: number; l: number; cw: number; cl: number; rank: number | null; em: number | null;
};
/** value and rank in the division (1 is best) */
export type Factor = [number, number];
export type TeamDetail = Team & {
  off: number; def: number; tempo: number;
  /** teams in the division */
  of: number;
  ff: { o: Factor[]; d: Factor[] } | null;
  /** log ratio of shots allowed at each spot versus the league */
  allow: number[] | null;
};
export type Side = "home" | "away";
export type Game = {
  id: number; date: string; tip: string; tbd: boolean; home: Team; away: Team; neutral: boolean; conf: boolean; final: boolean;
  hs: number | null; as: number | null;
  /** predicted home margin, total, home win chance */
  model: number | null; total: number | null; win: number | null;
  /** true when the prediction was on file before tip */
  live: boolean;
  market: number | null; marketOpen: number | null; totalLine: number | null; marketWin: number | null;
  mlHome: number | null; mlAway: number | null; oddsDate: string | null; tv: string | null; venue: string | null; note: string | null;
  pick: Pick | null;
};
export type Pick = { side: Side; pays: number; won: boolean | null };
export type Shots = { att: number[]; made: number[]; share: number[]; fg: number[] };
export type Player = {
  id: number; team: number; name: string; pos: string; cls: string | null; ht: string | null; jersey: string | null;
  g: number; mpg: number; ppg: number; ovr: number | null;
  /** points per 100 possessions; only known where lineups are recorded, which is Division I */
  imp: number | null; val: number; proj: [number, number, number, number] | null; gs: number;
  pg: { reb: number; ast: number; stl: number; blk: number; tov: number };
  /** fgm fga tpm tpa ftm fta */
  sh: number[]; skill: number[] | null; shots: Shots | null; fit: number[] | null;
};
/** One season on the floor. season 0 is every season together. hex = [cell, tries, make rate against the league in points of a percent] */
export type ShotMap = { season: number; att: number[]; made: number[]; league: number[]; hex: [number, number, number][] };
export type Unit = { kind: "best" | "used"; players: number[]; proj: number; net: number | null; poss: number };
export type LineupModel = { centre: number; fitCoef: number[] };
export type ShotModel = { coef: number[][]; intercept: number[]; points: number[] };
export type Tally = { right: number; games: number };
export type Profile = {
  name: string; xp: number; level: number; title: string; next: number; floor: number; streak: number; best: number;
  open: number; you: Tally; model: Tally; vegas: Tally;
};
export type Line = {
  game: number; date: string; opp: string; oppId: number; at: boolean; won: boolean; min: number; pts: number; reb: number; ast: number;
  stl: number; blk: number; tov: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
};

export const SKILLS = ["Scoring", "Shooting", "Finishing", "Passing", "Rebounding", "Defense"];
export const DIVISIONS: Record<number, string> = { 1: "Division I", 2: "Division II", 3: "Division III" };
export const seasonName = (s: number) => (s ? `${s - 1}–${String(s).slice(2)}` : "All seasons");
export const SPOTS = ["At the rim", "In the paint", "Midrange", "Left corner", "Right corner", "Left wing", "Top of the key", "Right wing"];
export const FACTORS = ["Shooting", "Turnovers", "Offensive boards", "Free throws", "Threes taken"];

// ---------- picks and levels ----------
const TITLES = ["Walk-on", "Redshirt", "Sixth man", "Starter", "Captain", "All-Conference", "All-American", "Player of the Year", "Hall of Famer"];
/** Bigger underdogs pay more: 10 points divided by the chance of winning. */
export const pays = (p: number) => Math.min(100, Math.max(10, Math.round(10 / Math.max(p, 0.05))));
export function levelOf(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 40)) + 1;
  return { level, title: TITLES[Math.min(level - 1, TITLES.length - 1)], floor: 40 * (level - 1) ** 2, next: 40 * level ** 2 };
}

// ---------- words ----------
export const pct = (p: number) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
export const signed = (v: number, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d);
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
/** "Duke by 6.5" from an expected home margin */
export function spreadText(margin: number, home: Team, away: Team, d = 1) {
  const m = Math.abs(margin);
  return m < 0.05 ? "Even" : `${margin > 0 ? home.abbr : away.abbr} by ${Number.isInteger(m) ? m : m.toFixed(d)}`;
}
export function tipText(g: Pick2) {
  if (g.final) return "Final";
  if (g.tbd) return "Time TBD";
  const t = new Date(g.tip);
  if (t.getTime() < Date.now()) return "Score pending";
  return t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
type Pick2 = { final: boolean; tbd: boolean; tip: string };
export const started = (g: { tip: string; final: boolean }) => g.final || new Date(g.tip).getTime() <= Date.now();
export const dayText = (d: string, long = false) =>
  new Date(d + "T12:00:00").toLocaleDateString([], long ? { weekday: "long", month: "long", day: "numeric" } : { weekday: "short", month: "short", day: "numeric" });
export function shiftDay(d: string, n: number) {
  const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
/** Games are filed under their US Eastern date. */
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// ---------- colour ----------
const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const apart = (a: string, b: string) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const okHex = (h: string | null | undefined) => (h && /^[0-9a-f]{6}$/i.test(h) ? h : null);
/** Two school colours that can sit side by side, each dark enough for white text or light enough for ink. */
export function duel(home: { color?: string | null; alt?: string | null }, away: { color?: string | null; alt?: string | null }) {
  const usable = (h: string | null) => h && lum(h) < 0.72 ? h : null;
  const h = usable(okHex(home.color)) ?? usable(okHex(home.alt)) ?? "24355e";
  let a = usable(okHex(away.color)) ?? usable(okHex(away.alt)) ?? "7a3b2e";
  if (apart(h, a) < 90) a = [usable(okHex(away.alt)), "5f6b85", "b3541e"].find((c) => c && apart(h, c) >= 90) ?? "5f6b85";
  return { home: "#" + h, away: "#" + a, onHome: inkOn(h), onAway: inkOn(a) };
}
export const inkOn = (h: string) => (lum(h.replace("#", "")) > 0.36 ? "#0c0d0f" : "#ffffff");

// ---------- lineup lab ----------
/** Mirrors hoops/lineups.py fit_vector. fit = [ast, orb, drb, blk, threes, three pct] */
export function fitOf(five: Player[]) {
  const f = five.map((p) => p.fit ?? [2.2, 1.8, 4.4, 0.7, 5, 0]);
  const shooters = f.filter((x) => x[4] >= 3.5 && x[5] >= 0).length;
  const bigs = f.filter((x) => x[1] + x[2] + 2 * x[3] >= 11).length;
  const creators = f.filter((x) => x[0] >= 4).length;
  return { shooters, bigs, creators, vector: [shooters, bigs, creators, +(bigs === 0), +(creators >= 2)] };
}
export function rateFive(five: Player[], m: LineupModel) {
  return five.reduce((s, p) => s + p.val, 0) + fitOf(five).vector.reduce((s, v, i) => s + v * m.fitCoef[i], 0) - m.centre;
}

// ---------- next shot ----------
export type ShotContext = { last: number | null; made: boolean; late: boolean; second: boolean; hot: boolean };
export const FRESH: ShotContext = { last: null, made: false, late: false, second: false, hot: false };
/** Same multinomial logit as hoops/shots.py: player history, defense, last shot, clock. */
export function nextShot(m: ShotModel, share: number[], allow: number[] | null, c: ShotContext) {
  const x = [...share.map((p) => Math.log(p)), ...(allow ?? share.map(() => 0)), ...share.map((_, i) => +(c.last === i)),
    +(c.last === null), +(c.last !== null && c.made), +c.late, +c.second, +c.hot];
  const z = m.coef.map((w, i) => w.reduce((s, v, j) => s + v * x[j], m.intercept[i]));
  const top = Math.max(...z), e = z.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

/** Half court in feet. Hoop at (0, 0), baseline at y = -5.25, x right as you face the hoop's far side. */
export const COURT = { left: -25, right: 25, base: -5.25, top: 30, arc: 22.146, corner: 21.65, breakY: 4.66 };
const arcPoint = (r: number, x: number) => Math.sqrt(r * r - x * x);
const T = COURT, W = 8, wingY = arcPoint(T.arc, W);
/** SVG paths for the eight spots, in court feet with y pointing away from the baseline. */
export const SPOT_PATHS = [
  `M-4,${T.base}L4,${T.base}L4,0A4,4 0 0 1 -4,0Z`,
  `M-8,${T.base}L-4,${T.base}L-4,0A4,4 0 0 0 4,0L4,${T.base}L8,${T.base}L8,13.75L-8,13.75Z`,
  `M-${T.corner},${T.base}L-8,${T.base}L-8,13.75L8,13.75L8,${T.base}L${T.corner},${T.base}L${T.corner},${T.breakY}A${T.arc},${T.arc} 0 0 1 -${T.corner},${T.breakY}Z`,
  `M-25,${T.base}L-${T.corner},${T.base}L-${T.corner},${T.breakY}L-25,${T.breakY}Z`,
  `M25,${T.base}L${T.corner},${T.base}L${T.corner},${T.breakY}L25,${T.breakY}Z`,
  `M-25,${T.breakY}L-${T.corner},${T.breakY}A${T.arc},${T.arc} 0 0 0 -${W},${wingY}L-${W},${T.top}L-25,${T.top}Z`,
  `M-${W},${wingY}A${T.arc},${T.arc} 0 0 0 ${W},${wingY}L${W},${T.top}L-${W},${T.top}Z`,
  `M25,${T.breakY}L${T.corner},${T.breakY}A${T.arc},${T.arc} 0 0 1 ${W},${wingY}L${W},${T.top}L25,${T.top}Z`,
];
export const SPOT_LABELS: [number, number][] = [[0, 1.5], [0, 10.7], [-14.8, 7.5], [-23.3, -0.4], [23.3, -0.4], [-18, 19.5], [0, 26], [18, 19.5]];

/** Hexagon grid, two feet across. Mirrors _hexes in hoops/shots.py. */
export const hexAt = (i: number): [number, number] => { const r = Math.floor(i / 64), c = i % 64; return [c * 2 + (r % 2) - 25, r * Math.sqrt(3) - 5.25]; };
export const hexPath = (i: number, size: number) => { const [x, y] = hexAt(i), k = (2 / Math.sqrt(3)) * size; return `M${[0, 1, 2, 3, 4, 5].map((n) => `${(x + k * Math.sin((n * Math.PI) / 3)).toFixed(2)},${(y + k * Math.cos((n * Math.PI) / 3)).toFixed(2)}`).join("L")}Z`; };
/** Tries set the size. Anything at or above the player's busiest areas fills its cell. */
export function hexSizes(m: ShotMap) { const n = m.hex.map((h) => h[1]).sort((a, b) => a - b), full = Math.max(3, n[Math.floor(n.length * 0.93)] ?? 1); return (v: number) => Math.min(0.95, 0.34 + 0.61 * Math.sqrt(v / full)); }
/** Hot where the player beats the league from there, cold where they trail it, pale in between. */
export const HEAT = ["#3f6f9f", "#8fb0cd", "#c9ccd1", "#f0908f", "#d6001c"];
export const heat = (d: number) => HEAT[d <= -6 ? 0 : d <= -2 ? 1 : d < 2 ? 2 : d < 6 ? 3 : 4];
export const ARC_PATH = `M-${T.corner},${T.base}V${T.breakY}A${T.arc},${T.arc} 0 0 0 ${T.corner},${T.breakY}V${T.base}`;

// ---------- radar ----------
/** Corner n of a radar with the given number of sides, first corner at the top. */
export const radarPoint = (n: number, sides: number, r: number): [number, number] => { const a = (n / sides) * 2 * Math.PI; return [r * Math.sin(a), -r * Math.cos(a)]; };
export const radarPath = (values: number[], r: number) => `M${values.map((v, i) => radarPoint(i, values.length, (Math.max(v, 2) / 100) * r).map((c) => c.toFixed(1)).join()).join("L")}Z`;

// ---------- matchup ----------
export type LeagueBase = { base: number; edge: number; tempo: number };
/** Next-game stat line, nudged for this opponent's defense and the expected pace. */
export function projectLine(p: Player, opp: TeamDetail, own: TeamDetail, lg: LeagueBase) {
  if (!p.proj) return null;
  const [min, pts, reb, ast] = p.proj;
  const pace = 1 + opp.tempo / lg.tempo / 2, defense = 1 + opp.def / lg.base;
  return { min, pts: pts * pace * defense, reb: reb * pace, ast: ast * pace * defense };
}

export type Note = { title: string; body: string };
/** The scouting report: the three or four things that should shape practice this week. */
export function gamePlan(me: TeamDetail, opp: TeamDetail, oppPlayers: Player[], shot: ShotModel): Note[] {
  const out: (Note & { w: number })[] = [], n = 365, scale = n / me.of; // cut-offs below are written for 365 teams
  if (me.ff && opp.ff) {
    const verbs: [string, string][] = [
      ["Hunt good looks", "They defend shots poorly"], ["Pressure them", "They cough it up"], ["Crash the glass", "They give up second chances"],
      ["Get downhill", "They foul"], ["Let it fly", "They concede threes"]];
    me.ff.o.forEach(([v, r], i) => {
      if (i === 1) return;
      const [dv, dr] = opp.ff!.d[i];
      const edge = (dr - r) * scale;
      if (r * scale <= 140 && dr * scale >= 200) out.push({ w: edge, title: verbs[i][0], body: `You rank ${ordinal(r)} in ${FACTORS[i].toLowerCase()} (${v}) and they rank ${ordinal(dr)} at stopping it (${dv} allowed).` });
    });
    const [tv, tr] = opp.ff.o[1], [fv, fr] = me.ff.d[1];
    if (tr * scale >= 200 && fr * scale <= 180) out.push({ w: (tr - fr) * scale, title: "Pressure the ball", body: `They turn it over on ${tv}% of trips (${ordinal(tr)}). You force ${fv}% (${ordinal(fr)}).` });
    const [ov, or] = opp.ff.o[2], [dv, dr] = me.ff.d[2];
    if (or * scale <= 100 && dr * scale >= 150) out.push({ w: n + (dr - or) * scale - 150, title: "Box out", body: `They rebound ${ov}% of their misses (${ordinal(or)}) and you allow ${dv}% (${ordinal(dr)}).` });
    const [mv, mr] = me.ff.o[1], [pv, pr] = opp.ff.d[1];
    if (mr * scale >= 200 && pr * scale <= 120) out.push({ w: (mr - pr) * scale, title: "Protect the ball", body: `You lose it on ${mv}% of trips (${ordinal(mr)}) and they force ${pv}% (${ordinal(pr)}).` });
  }
  const star = oppPlayers.filter((p) => p.shots && p.proj && p.proj[0] >= 18).sort((a, b) => b.proj![1] - a.proj![1])[0];
  if (star?.shots) {
    const s = nextShot(shot, star.shots.share, me.allow, FRESH);
    const i = s.indexOf(Math.max(...s));
    const three = s.slice(3).reduce((a, b) => a + b, 0);
    out.push({ w: 400, title: `Take away ${star.name}'s spot`, body: `${pct(s[i])} of the next shots should come ${["at the rim", "in the paint", "from midrange", "from the left corner", "from the right corner", "from the left wing", "from the top", "from the right wing"][i]}, ${pct(three)} from three overall. Averaging ${star.ppg.toFixed(1)} a game.` });
  }
  const d = opp.tempo - me.tempo;
  if (Math.abs(d) >= 3) out.push({ w: Math.abs(d) * 25, title: d > 0 ? "Slow it down" : "Push the pace", body: `They play ${Math.abs(d).toFixed(1)} possessions ${d > 0 ? "faster" : "slower"} than you per 40 minutes.` });
  return out.sort((a, b) => b.w - a.w).slice(0, 4).map(({ title, body }) => ({ title, body }));
}

import "server-only";
import { DatabaseSync } from "node:sqlite";
import { statSync } from "node:fs";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { levelOf, pays, started, type Game, type LeagueBase, type Line, type LineupModel, type Pick, type Player, type Profile, type ShotMap, type ShotModel, type Side, type Team, type TeamDetail, type Unit } from "@shared/core";

export const DATA = process.env.HOOPS_DATA ?? path.join(process.cwd(), "../data");
const FILE = path.join(DATA, "hoops.sqlite3");
type Row = Record<string, any>;

// A refresh swaps the file in one move; reopen when it changes.
let open: { db: DatabaseSync; at: number; meta: Map<string, any> } | null = null;
function store() {
  const at = statSync(FILE).mtimeMs;
  if (open?.at !== at) {
    const db = new DatabaseSync(FILE, { readOnly: true });
    db.exec("PRAGMA mmap_size=33554432");
    open = { db, at, meta: new Map() };
  }
  return open;
}
const all = (sql: string, ...a: (string | number)[]) => store().db.prepare(sql).all(...a) as Row[];
const one = (sql: string, ...a: (string | number)[]) => store().db.prepare(sql).get(...a) as Row | undefined;
export function meta<T = any>(key: string): T {
  const s = store();
  if (!s.meta.has(key)) s.meta.set(key, JSON.parse(one("SELECT json FROM meta WHERE key=?", key)!.json));
  return s.meta.get(key);
}

/** Front-page pieces that are the same for everyone, rebuilt each minute and whenever the data changes. */
function shared<T>(name: string, make: () => T): T {
  const m = store().meta, key = `:${name}`, now = Math.floor(Date.now() / 6e4), hit = m.get(key);
  if (hit?.now === now) return hit.v;
  const v = make(); m.set(key, { now, v });
  return v;
}

/** The same, for answers that only change when the data does. Callers must not alter what they get. */
function fixed<T>(name: string, make: () => T): T {
  const m = store().meta, key = `=${name}`;
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}

let picksDb: DatabaseSync | null = null;
function picks() {
  if (!picksDb) {
    picksDb = new DatabaseSync(path.join(DATA, "picks.sqlite3"));
    picksDb.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS picks(user TEXT, game INTEGER, side TEXT NOT NULL, pays INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user, game)) WITHOUT ROWID`);
  }
  return picksDb;
}

/** Tailscale Serve adds these headers and strips forged ones; the app only listens on localhost. */
export async function who() {
  const h = await headers();
  const id = h.get("tailscale-user-login") ?? "local";
  const name = h.get("tailscale-user-name");
  return { id, name: name && !name.startsWith("=?") ? name.split(" ")[0] : id === "local" ? "Coach" : id.split("@")[0] };
}

const T = "id name abbr mascot color alt conf div w l cw cl rank em".split(" ");
const teamCols = (p: string) => T.map((c) => `${p}.${c} ${p}_${c}`).join(",");
const team = (r: Row, p = ""): Team => {
  const t = Object.fromEntries(T.map((c) => [c, r[p + c]])) as any;
  t.abbr ??= t.name; t.color ??= "24355e"; t.alt ??= "ffffff";
  return t;
};
const GAME = `SELECT g.*, ${teamCols("h")}, ${teamCols("a")} FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away`;
function game(r: Row, mine: Map<number, Pick>): Game {
  const home = team(r, "h_"), away = team(r, "a_");
  if (home.div !== away.div) (home.div === 1 ? away : away.div === 1 ? home : home.div ? away : home).rank = null; // two rank lists never share a scoreboard
  return {
    id: r.id, date: r.date, tip: r.tip, tbd: !!r.tbd, home, away, neutral: !!r.neutral, conf: !!r.conf, final: !!r.final,
    hs: r.hs, as: r.as_, model: r.model, total: r.total, win: r.win, live: !!r.live, market: r.market, marketOpen: r.market_open, totalLine: r.total_line,
    marketWin: r.market_win, mlHome: r.ml_home, mlAway: r.ml_away, oddsDate: r.odds_date, tv: r.tv, venue: r.venue, note: r.note, pick: mine.get(r.id) ?? null,
  };
}

function userPicks(user: string, ids?: number[]) {
  const rows = (ids
    ? ids.length ? picks().prepare(`SELECT * FROM picks WHERE user=? AND game IN (${ids.map(() => "?").join()})`).all(user, ...ids) : []
    : picks().prepare("SELECT * FROM picks WHERE user=?").all(user)) as Row[];
  if (!rows.length) return { map: new Map<number, Pick>(), rows: [] as Row[] };
  const results = new Map(all(`SELECT id, tip, final, hs, as_, win, market_win FROM games WHERE id IN (${rows.map(() => "?").join()})`, ...rows.map((r) => r.game)).map((g) => [g.id, g]));
  const map = new Map<number, Pick>();
  const joined = rows.map((r): Row => {
    const g = results.get(r.game);
    const won = g?.final ? (g.hs > g.as_) === (r.side === "home") : null;
    map.set(r.game, { side: r.side, pays: r.pays, won });
    return { ...g, side: r.side, pays: r.pays, won };
  });
  return { map, rows: joined };
}

export function profile(user: { id: string; name: string }): Profile {
  const rows = userPicks(user.id).rows.filter((r) => r.tip).sort((a, b) => (a.tip < b.tip ? -1 : 1));
  const done = rows.filter((r) => r.won !== null);
  let streak = 0, best = 0, xp = 0;
  const tally = () => ({ right: 0, games: 0 });
  const you = tally(), model = tally(), vegas = tally();
  for (const r of done) {
    const home = r.hs > r.as_;
    streak = r.won ? streak + 1 : 0; best = Math.max(best, streak);
    xp += r.won ? r.pays : 0;
    you.games++; you.right += +r.won;
    if (r.win !== null) { model.games++; model.right += +(r.win > 0.5 === home); }
    if (r.market_win !== null) { vegas.games++; vegas.right += +(r.market_win > 0.5 === home); }
  }
  return { name: user.name, xp, ...levelOf(xp), streak, best, open: rows.length - done.length, you, model, vegas };
}

export function savePick(user: string, id: number, side: Side | null) {
  const g = one("SELECT id, tip, final, win, market_win FROM games WHERE id=?", id);
  if (!g) return { error: "That game is no longer on the schedule.", status: 404 };
  if (started({ tip: g.tip, final: !!g.final })) return { error: "Picks lock at tip-off.", status: 409 };
  if (side === null) { picks().prepare("DELETE FROM picks WHERE user=? AND game=?").run(user, id); return { pick: null, status: 200 }; }
  const home = g.market_win ?? g.win ?? 0.5, worth = pays(side === "home" ? home : 1 - home);
  picks().prepare("INSERT INTO picks VALUES (?,?,?,?,?) ON CONFLICT(user, game) DO UPDATE SET side=excluded.side, pays=excluded.pays, at=excluded.at").run(user, id, side, worth, new Date().toISOString());
  return { pick: { side, pays: worth, won: null } as Pick, status: 200 };
}

function games(user: string, where: string, ...a: (string | number)[]) {
  const rows = all(`${GAME} ${where}`, ...a);
  return rows.map((r) => game(r, userPicks_(user, rows)));
}
function userPicks_(user: string, rows: Row[]) {
  const cache = rows as Row[] & { picks?: Map<number, Pick> };
  return (cache.picks ??= userPicks(user, rows.map((r) => r.id)).map);
}

/** Every date a division plays on. `open` marks days with a predicted game still to come. */
type Day = { date: string; n: number; open: string | null };
const days = (div: number) => fixed(`days${div}`, () => all(`SELECT g.date, count(*) n, max(CASE WHEN g.win IS NOT NULL AND g.final=0 THEN g.tip END) open
  FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away WHERE h.div=? OR a.div=? GROUP BY g.date ORDER BY g.date`, div, div) as Day[]);
export function day(user: string, date: string, div: number) {
  const list = games(user, "WHERE g.date=? AND (h.div=? OR a.div=?) ORDER BY g.tip, g.id", date, div, div), d = days(div);
  return { date, games: list, previous: d.findLast((x) => x.date < date)?.date ?? null, next: d.find((x) => x.date > date)?.date ?? null };
}
/** The next date with games when today is empty. */
export const nearestDay = (d: string, div: number) => (days(div).find((x) => x.date >= d) ?? days(div).at(-1)!).date;
/** The division the reader last chose. Pages read the cookie; the phone app sends ?div=. */
export const asDivision = (v: unknown) => (v === "2" ? 2 : v === "3" ? 3 : 1);
export const division = async () => asDivision((await cookies()).get("div")?.value);

function detail(id: number): TeamDetail | null {
  const r = one("SELECT * FROM teams WHERE id=?", id);
  if (!r) return null;
  const d = r.data ? JSON.parse(r.data) : { off: 0, def: 0, tempo: 0, of: 1, ff: null, allow: null };
  return { ...team(r), ...d };
}
const player = (r: Row): Player => { const { data, ...p } = r; return { ...p, ...JSON.parse(data) } as Player; };
const roster = (t: number) => all("SELECT * FROM players WHERE team=? ORDER BY mpg*g DESC", t).map(player);
const units = (t: number): Unit[] => all("SELECT * FROM units WHERE team=? ORDER BY kind, n", t).map((u) => ({ kind: u.kind, players: JSON.parse(u.p), proj: u.proj, net: u.net, poss: u.poss }));
export const shotModel = (): ShotModel => { const m = meta("shots"); return { coef: m.coef, intercept: m.intercept, points: m.points }; };
export const league = () => meta<LeagueBase>("league");
const lineupModel = (t: number): LineupModel => ({ centre: meta("centre")[t] ?? 0, fitCoef: meta("lineups").fit_coef });

/** Colour and initials for a stand-in image, or null when the id is not ours. */
export function imageOwner(id: number, isTeam: boolean) {
  const r = isTeam ? one("SELECT abbr, name, color, slug FROM teams WHERE id=?", id) : one("SELECT '' abbr, name, '' color, NULL slug FROM players WHERE id=?", id);
  return r ? { abbr: (r.abbr ?? r.name) as string, name: r.name as string, color: (r.color ?? "24355e") as string, slug: r.slug as string | null } : null;
}
export type Star = { id: number; name: string; ppg: number; reb: number; ast: number; pts: number | null };
const star = (t: number): Star | null => {
  const p = roster(t).filter((x) => x.proj && x.g >= 3).sort((a, b) => b.proj![1] - a.proj![1])[0];
  return p ? { id: p.id, name: p.name, ppg: p.ppg, reb: p.pg.reb, ast: p.pg.ast, pts: p.proj![1] } : null;
};
export const stars = (g: Game) => ({ home: star(g.home.id), away: star(g.away.id) });
/** The best game of the coming days: two strong teams, close, and soon. */
export function featured(user: string, from: string, div: number) {
  const list = games(user, "WHERE g.final=0 AND g.win IS NOT NULL AND g.date>=? AND g.date<=date(?, '+10 days') AND h.div=? AND a.div=? AND h.rank<=80 AND a.rank<=80 ORDER BY g.date", from, from, div, div).filter((g) => !started(g));
  const cost = (g: Game) => Math.min(g.home.rank!, 60) + Math.min(g.away.rank!, 60) + Math.abs(g.win! - 0.5) * 70 + (Date.parse(g.date) - Date.parse(from)) / 864e5 * 2;
  return list.sort((a, b) => cost(a) - cost(b))[0] ?? null;
}
/** Where the front page opens: today if it has a game worth predicting, otherwise the next day that does. */
export const openingDay = (d: string, div: number) => { const now = new Date().toISOString().slice(0, 16); return days(div).find((x) => x.date >= d && x.open && x.open > now)?.date ?? nearestDay(d, div); };
export function rail(date: string, div: number) {
  const d = days(div), at = d.findIndex((x) => x.date >= date), i = at < 0 ? d.length : at;
  return d.slice(Math.max(0, i - 3), i + 4);
}
const lastFinal = (div: number) => fixed(`last${div}`, () => (one("SELECT max(g.date) d FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away WHERE g.final=1 AND h.div=? AND a.div=?", div, div)?.d ?? "") as string);
/** Latest finals, then what is next, best teams first. */
export const strip = (div: number) => shared(`strip${div}`, () => {
  const last = lastFinal(div), today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }), next = openingDay(last > today ? last : today, div);
  const pull = (d: string, final: number) => all(`${GAME} WHERE g.date=? AND g.final=? AND h.div=? AND a.div=? ORDER BY min(h.rank,a.rank) LIMIT 9`, d, final, div, div).map((r) => game(r, new Map()));
  return { last: { date: last, games: pull(last, 1) }, next: { date: next, games: pull(next, 0) } };
});
export type Story = { kind: "upset" | "star" | "close"; game: Game; player?: { id: number; name: string; team: number; pts: number; reb: number; ast: number } };
/** What happened on the latest finished day: the upset, the best night and the closest finish. */
export const stories = (div: number) => fixed(`stories${div}`, () => buildStories("", div));
function buildStories(user: string, div: number): { date: string; list: Story[] } {
  const date = lastFinal(div);
  const list = games(user, "WHERE g.date=? AND g.final=1 AND h.div=? AND a.div=?", date, div, div), out: Story[] = [];
  const known = list.filter((g) => g.win !== null), odds = (g: Game) => (g.hs! > g.as! ? g.win! : 1 - g.win!);
  const upset = [...known].sort((a, b) => odds(a) - odds(b))[0];
  if (upset && odds(upset) < 0.4) out.push({ kind: "upset", game: upset });
  const top = one("SELECT x.*, p.name FROM player_games x JOIN players p ON p.id=x.player JOIN games g ON g.id=x.game JOIN teams t ON t.id=x.team WHERE g.date=? AND t.div=? ORDER BY x.pts + 0.7*x.reb + 0.7*x.ast DESC LIMIT 1", date, div);
  const at = top && list.find((g) => g.id === top.game);
  if (at) out.push({ kind: "star", game: at, player: { id: top.player, name: top.name, team: top.team, pts: top.pts, reb: top.reb, ast: top.ast } });
  const weight = (g: Game) => Math.abs(g.hs! - g.as!) * 25 + Math.min(g.home.rank ?? 400, g.away.rank ?? 400);
  const close = list.filter((g) => !out.some((o) => o.game.id === g.id)).sort((a, b) => weight(a) - weight(b))[0];
  if (close) out.push({ kind: "close", game: close });
  return { date, list: out };
}
export const top = (n: number, div: number) => fixed(`top${n}/${div}`, () => all("SELECT * FROM teams WHERE div=? ORDER BY rank LIMIT ?", div, n).map((r) => team(r)));
export const scorers = (n: number, div: number) => fixed(`scorers${n}/${div}`, () => all("SELECT p.id, p.name, t.id team, t.name school, p.ppg FROM players p JOIN teams t ON t.id=p.team WHERE t.div=? AND p.g>=6 AND p.mpg>=20 ORDER BY p.ppg DESC LIMIT ?", div, n) as { id: number; name: string; team: number; school: string; ppg: number }[]);

export function matchup(user: string, id: number) {
  const g = games(user, "WHERE g.id=?", id)[0];
  if (!g) return null;
  const side = (t: Team) => ({ team: detail(t.id)!, players: roster(t.id).filter((p) => p.proj && p.proj[0] >= 8).sort((a, b) => b.proj![0] - a.proj![0]).slice(0, 9), units: units(t.id), form: form(user, t.id) });
  const meetings = games(user, "WHERE g.final=1 AND g.id<>? AND ((g.home=? AND g.away=?) OR (g.home=? AND g.away=?)) ORDER BY g.date", id, g.home.id, g.away.id, g.away.id, g.home.id);
  const low = g.home.div > 1 ? meta("lower")[g.home.div] : null;
  return { game: g, home: side(g.home), away: side(g.away), meetings, league: (low?.league ?? league()) as LeagueBase, shot: shotModel(), half80: (low ?? meta("game_model")).half80 as number };
}
const form = (user: string, t: number) => games(user, "WHERE g.final=1 AND (g.home=? OR g.away=?) ORDER BY g.date DESC LIMIT 5", t, t);

export const teams = (div: number) => fixed(`teams${div}`, () => all("SELECT * FROM teams WHERE div=? ORDER BY rank", div).map((r) => { const { off, def, tempo } = JSON.parse(r.data); return { ...team(r), off, def, tempo } as Team & { off: number; def: number; tempo: number }; }));
export function teamPage(user: string, id: number) {
  const t = detail(id);
  if (!t?.div) return null;
  return { team: t, players: roster(id), units: units(id), lineup: lineupModel(id), shot: shotModel(), games: games(user, "WHERE g.home=? OR g.away=? ORDER BY g.date", id, id) };
}
export function playerPage(id: number) {
  const r = one("SELECT * FROM players WHERE id=?", id);
  if (!r) return null;
  const log = all(`SELECT pg.*, g.date, g.home, g.away, g.hs, g.as_, t.name opp, t.id opp_id FROM player_games pg JOIN games g ON g.id=pg.game
    JOIN teams t ON t.id=CASE WHEN g.home=pg.team THEN g.away ELSE g.home END WHERE pg.player=? ORDER BY g.date DESC`, id)
    .map((x): Line => ({ game: x.game, date: x.date, opp: x.opp, oppId: x.opp_id, at: x.away === x.team, won: (x.hs > x.as_) === (x.home === x.team), min: x.min, pts: x.pts, reb: x.reb, ast: x.ast,
      stl: x.stl, blk: x.blk, tov: x.tov, fgm: x.fgm, fga: x.fga, tpm: x.tpm, tpa: x.tpa, ftm: x.ftm, fta: x.fta }));
  return { player: player(r), team: detail(r.team)!, log, shot: shotModel() };
}
/** Where a player has shot from, newest season first, then every season together when there is more than one. */
export function shotMaps(id: number): ShotMap[] {
  const league = meta<Record<string, number[]>>("shot_league"), nums = (s: string) => s.split(",").map(Number);
  const list = all("SELECT * FROM shot_maps WHERE player=? ORDER BY season DESC", id).map((r): ShotMap => {
    const b = r.hexes as Uint8Array, v = new DataView(b.buffer, b.byteOffset, b.byteLength), hex: ShotMap["hex"] = [];
    for (let i = 0; i < b.byteLength; i += 4) hex.push([v.getUint16(i, true), v.getUint8(i + 2), v.getInt8(i + 3)]);
    return { season: r.season, att: nums(r.att), made: nums(r.made), league: league[r.season], hex };
  });
  if (list.length < 2) return list;
  const add = (k: "att" | "made") => list[0][k].map((_, i) => list.reduce((s, m) => s + m[k][i], 0)), att = add("att"), cells = new Map<number, [number, number]>();
  for (const m of list) for (const [i, n, d] of m.hex) { const c = cells.get(i) ?? [0, 0]; cells.set(i, [c[0] + n, c[1] + n * d]); }
  return [...list, { season: 0, att, made: add("made"), league: att.map((n, i) => (n ? list.reduce((s, m) => s + m.league[i] * m.att[i], 0) / n : list[0].league[i])), hex: [...cells].map(([i, [n, d]]) => [i, n, Math.round(d / n)]) }];
}
export const leaders = (div: number) => fixed(`leaders${div}`, () => buildLeaders(div));
function buildLeaders(div: number) {
  const q = (expr: string, where = "") => all(`SELECT p.id, p.name, t.name team, t.id tid, t.color, t.alt, ${expr} v FROM players p JOIN teams t ON t.id=p.team WHERE t.div=${div} AND p.g>=6 AND p.mpg>=20 ${where} ORDER BY v DESC LIMIT 5`);
  const single = (c: string) => all(`SELECT p.id, p.name, t.name team, t.id tid, t.color, t.alt, x.${c} v, g.date FROM player_games x JOIN players p ON p.id=x.player JOIN teams t ON t.id=p.team JOIN games g ON g.id=x.game WHERE t.div=${div} ORDER BY x.${c} DESC LIMIT 5`);
  const j = (k: string) => `json_extract(p.data,'$.pg.${k}')`;
  return {
    season: [["Impact rating", q("p.ovr")], ["Points", q("round(p.ppg,1)")], ["Rebounds", q(j("reb"))], ["Assists", q(j("ast"))], ["Steals", q(j("stl"))], ["Blocks", q(j("blk"))]] as [string, Row[]][],
    game: [["Points in a game", single("pts")], ["Rebounds in a game", single("reb")], ["Assists in a game", single("ast")]] as [string, Row[]][],
  };
}
/** Every division, with the reader's own first. */
export function search(q: string, div: number) {
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  return {
    teams: all("SELECT id, name, mascot, color, rank, div FROM teams WHERE div>0 AND (name LIKE ? ESCAPE '\\' OR mascot LIKE ? ESCAPE '\\' OR abbr LIKE ? ESCAPE '\\') ORDER BY div<>?, name NOT LIKE ? ESCAPE '\\', rank LIMIT 6", like, like, like, div, like.slice(1)),
    players: all("SELECT p.id, p.name, t.name team, t.div, p.ovr FROM players p JOIN teams t ON t.id=p.team WHERE p.name LIKE ? ESCAPE '\\' ORDER BY t.div<>?, p.ovr DESC LIMIT 8", like, div),
  };
}
export const report = () => ({ lower: meta("lower"), scoreboard: meta("scoreboard"), weekly: meta("weekly"), shots: slim(meta("shots")), lineups: meta("lineups"), players: meta("players"), previous: meta("previous_model"), updated: meta("updated") as string, through: meta("scores_through") as string });
function slim(s: any) { const { coef, intercept, ...rest } = s; return rest; }

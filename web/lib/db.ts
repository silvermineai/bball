import "server-only";
import { DatabaseSync } from "node:sqlite";
import { statSync } from "node:fs";
import path from "node:path";
import { headers } from "next/headers";
import { levelOf, pays, started, type Game, type LeagueBase, type Line, type LineupModel, type Pick, type Player, type Profile, type ShotModel, type Side, type Team, type TeamDetail, type Unit } from "@shared/core";

const DATA = process.env.HOOPS_DATA ?? path.join(process.cwd(), "../data");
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

const T = "id name abbr mascot color alt conf d1 w l cw cl rank em".split(" ");
const teamCols = (p: string) => T.map((c) => `${p}.${c} ${p}_${c}`).join(",");
const team = (r: Row, p = ""): Team => {
  const t = Object.fromEntries(T.map((c) => [c, r[p + c]])) as any;
  t.d1 = !!t.d1; t.abbr ??= t.name; t.color ??= "24355e"; t.alt ??= "ffffff";
  return t;
};
const GAME = `SELECT g.*, ${teamCols("h")}, ${teamCols("a")} FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away`;
function game(r: Row, mine: Map<number, Pick>): Game {
  return {
    id: r.id, date: r.date, tip: r.tip, tbd: !!r.tbd, home: team(r, "h_"), away: team(r, "a_"), neutral: !!r.neutral, conf: !!r.conf, final: !!r.final,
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

export function day(user: string, date: string) {
  const list = games(user, "WHERE g.date=? AND (h.d1 OR a.d1) ORDER BY g.tip, g.id", date);
  const near = (op: string, dir: string) => one(`SELECT date FROM games WHERE date ${op} ? ORDER BY date ${dir} LIMIT 1`, date)?.date as string | undefined;
  return { date, games: list, previous: near("<", "DESC") ?? null, next: near(">", "ASC") ?? null };
}
/** The next date with games when today is empty. */
export const nearestDay = (d: string) => (one("SELECT date FROM games WHERE date>=? ORDER BY date LIMIT 1", d)?.date ?? one("SELECT max(date) date FROM games")!.date) as string;

function detail(id: number): TeamDetail | null {
  const r = one("SELECT * FROM teams WHERE id=?", id);
  if (!r) return null;
  const d = r.data ? JSON.parse(r.data) : { off: 0, def: 0, tempo: 0, ff: null, allow: null };
  return { ...team(r), ...d };
}
const player = (r: Row): Player => { const { data, ...p } = r; return { ...p, ...JSON.parse(data) } as Player; };
const roster = (t: number) => all("SELECT * FROM players WHERE team=? ORDER BY mpg*g DESC", t).map(player);
const units = (t: number): Unit[] => all("SELECT * FROM units WHERE team=? ORDER BY kind, n", t).map((u) => ({ kind: u.kind, players: JSON.parse(u.p), proj: u.proj, net: u.net, poss: u.poss }));
export const shotModel = (): ShotModel => { const m = meta("shots"); return { coef: m.coef, intercept: m.intercept, points: m.points }; };
export const league = () => meta<LeagueBase>("league");
const lineupModel = (t: number): LineupModel => ({ centre: meta("centre")[t] ?? 0, fitCoef: meta("lineups").fit_coef });

export function matchup(user: string, id: number) {
  const g = games(user, "WHERE g.id=?", id)[0];
  if (!g) return null;
  const side = (t: Team) => ({ team: detail(t.id)!, players: roster(t.id).filter((p) => p.proj && p.proj[0] >= 8).sort((a, b) => b.proj![0] - a.proj![0]).slice(0, 9), units: units(t.id), form: form(user, t.id) });
  const meetings = games(user, "WHERE g.final=1 AND g.id<>? AND ((g.home=? AND g.away=?) OR (g.home=? AND g.away=?)) ORDER BY g.date", id, g.home.id, g.away.id, g.away.id, g.home.id);
  return { game: g, home: side(g.home), away: side(g.away), meetings, league: league(), shot: shotModel(), half80: meta("game_model").half80 as number };
}
const form = (user: string, t: number) => games(user, "WHERE g.final=1 AND (g.home=? OR g.away=?) ORDER BY g.date DESC LIMIT 5", t, t);

export const teams = () => all("SELECT * FROM teams WHERE d1=1 ORDER BY rank").map((r) => { const { off, def, tempo } = JSON.parse(r.data); return { ...team(r), off, def, tempo } as Team & { off: number; def: number; tempo: number }; });
export function teamPage(user: string, id: number) {
  const t = detail(id);
  if (!t?.d1) return null;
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
export function leaders() {
  const q = (expr: string, where = "") => all(`SELECT p.id, p.name, t.name team, t.color, ${expr} v FROM players p JOIN teams t ON t.id=p.team WHERE p.g>=6 AND p.mpg>=20 ${where} ORDER BY v DESC LIMIT 5`);
  const single = (c: string) => all(`SELECT p.id, p.name, t.name team, t.color, x.${c} v, g.date FROM player_games x JOIN players p ON p.id=x.player JOIN teams t ON t.id=p.team JOIN games g ON g.id=x.game ORDER BY x.${c} DESC LIMIT 5`);
  const j = (k: string) => `json_extract(p.data,'$.pg.${k}')`;
  return {
    season: [["Impact rating", q("p.ovr")], ["Points", q("round(p.ppg,1)")], ["Rebounds", q(j("reb"))], ["Assists", q(j("ast"))], ["Steals", q(j("stl"))], ["Blocks", q(j("blk"))]] as [string, Row[]][],
    game: [["Points in a game", single("pts")], ["Rebounds in a game", single("reb")], ["Assists in a game", single("ast")]] as [string, Row[]][],
  };
}
export function search(q: string) {
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  return {
    teams: all("SELECT id, name, mascot, color, rank FROM teams WHERE d1=1 AND (name LIKE ? ESCAPE '\\' OR mascot LIKE ? ESCAPE '\\' OR abbr LIKE ? ESCAPE '\\') ORDER BY rank LIMIT 6", like, like, like),
    players: all("SELECT p.id, p.name, t.name team, p.ovr FROM players p JOIN teams t ON t.id=p.team WHERE p.name LIKE ? ESCAPE '\\' ORDER BY p.ovr DESC LIMIT 8", like),
  };
}
export const report = () => ({ scoreboard: meta("scoreboard"), weekly: meta("weekly"), shots: slim(meta("shots")), lineups: meta("lineups"), players: meta("players"), previous: meta("previous_model"), updated: meta("updated") as string, through: meta("scores_through") as string });
function slim(s: any) { const { coef, intercept, ...rest } = s; return rest; }

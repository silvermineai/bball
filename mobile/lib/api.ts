import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Game, LeagueBase, Line, LineupModel, Pick, Player, Profile, ShotModel, Side, Team, TeamDetail, Unit } from "@shared/core";

export type Day = { date: string; games: Game[]; previous: string | null; next: string | null; profile: Profile };
export type SideInfo = { team: TeamDetail; players: Player[]; units: Unit[]; form: Game[] };
export type Matchup = { game: Game; home: SideInfo; away: SideInfo; meetings: Game[]; league: LeagueBase; shot: ShotModel; half80: number };
export type TeamPage = { team: TeamDetail; players: Player[]; units: Unit[]; lineup: LineupModel; shot: ShotModel; games: Game[] };
export type PlayerPage = { player: Player; team: TeamDetail; log: Line[]; shot: ShotModel };
export type TeamRow = Team & { off: number; def: number; tempo: number };

// Set by scripts/mobile.sh from this machine's tailnet name; can be changed in Settings.
let base = process.env.EXPO_PUBLIC_HOOPS_URL ?? "";
export const server = () => base;
export async function loadServer() { base = (await AsyncStorage.getItem("server")) ?? base; div = Number(await AsyncStorage.getItem("div")) || 1; }

// Division I, II or III, shared by every screen and remembered on the phone.
let div = 1;
const watchers = new Set<() => void>();
export const setDivision = (d: number) => { div = d; watchers.forEach((f) => f()); AsyncStorage.setItem("div", String(d)).catch(() => {}); };
export const useDivision = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, () => div, () => div);
export async function saveServer(url: string) {
  const clean = url.trim().replace(/\/+$/, "");
  await fetch(`${clean}/api/search?q=a`).then((r) => { if (!r.ok) throw new Error(); });
  base = clean; await AsyncStorage.setItem("server", clean);
}

const memory = new Map<string, { etag: string; data: unknown }>();
const LIMIT = 60; // saved screens
async function remember(path: string, entry: { etag: string; data: unknown }) {
  memory.set(path, entry);
  await AsyncStorage.setItem("c:" + path, JSON.stringify(entry));
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith("c:"));
  if (keys.length > LIMIT) await Promise.all(keys.filter((k) => !memory.has(k.slice(2))).slice(0, keys.length - LIMIT).map((k) => AsyncStorage.removeItem(k)));
}

/** Show the saved copy at once, then ask the server only whether it changed. Works offline. */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(() => (memory.get(path)?.data as T) ?? null), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const current = useRef(path); current.current = path;
  const load = useCallback(async () => {
    setLoading(true);
    let hit = memory.get(path);
    if (!hit) {
      const saved = await AsyncStorage.getItem("c:" + path).catch(() => null);
      if (saved) { hit = JSON.parse(saved) as { etag: string; data: unknown }; memory.set(path, hit); }
    }
    if (current.current !== path) return;
    setData((hit?.data as T) ?? null);
    try {
      const r = await fetch(base + path, { headers: hit ? { "If-None-Match": hit.etag } : {} });
      if (r.status !== 304) {
        if (!r.ok) throw new Error(r.status === 404 ? "This isn’t in this season’s data." : "The server had a problem. Pull down to try again.");
        const entry = { etag: r.headers.get("etag") ?? "", data: await r.json() };
        remember(path, entry).catch(() => {});
        if (current.current === path) setData(entry.data as T);
      }
      if (current.current === path) setError("");
    } catch (e) {
      if (current.current === path) setError(e instanceof TypeError || !(e instanceof Error) ? "Can’t reach the server. Check that Tailscale is on." : e.message);
    } finally { if (current.current === path) setLoading(false); }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load };
}

export async function sendPick(game: number, side: Side | null): Promise<{ pick: Pick | null; profile: Profile }> {
  const r = await fetch(base + "/api/pick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game, side }) });
  const b = await r.json();
  if (!r.ok) throw new Error(b.error);
  return b;
}

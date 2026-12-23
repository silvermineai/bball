import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { duel, pays, pct, started, type Game, type Pick, type Profile, type Side } from "@shared/core";
import { sendPick } from "@/lib/api";
import { T } from "./ui";

/** Same control as the web app: split at the model's win chance, pointers at Vegas, tap a side to pick it. */
export function Tug({ game: g, big, onProfile }: { game: Game; big?: boolean; onProfile?: (p: Profile) => void }) {
  const [pick, setPick] = useState<Pick | null>(g.pick), [error, setError] = useState("");
  useEffect(() => setPick(g.pick), [g.pick?.side, g.pick?.won]);
  if (g.win === null) return <T tone="soft" size={14}>No prediction. One of these teams is outside Division I.</T>;
  const c = duel(g.home, g.away), locked = started(g), away = 1 - g.win, share = Math.min(0.78, Math.max(0.22, away)), chance = g.marketWin ?? g.win, h = big ? 84 : 58;
  async function choose(side: Side) {
    const next = pick?.side === side ? null : side, before = pick;
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setError(""); setPick(next && { side: next, pays: pays(next === "home" ? chance : 1 - chance), won: null });
    try { const r = await sendPick(g.id, next); setPick(r.pick); onProfile?.(r.profile); }
    catch (e) { setPick(before); setError(e instanceof TypeError || !(e instanceof Error) ? "Your pick didn’t save. Check that Tailscale is on, then tap again." : e.message); }
  }
  const half = (side: Side) => {
    const t = side === "home" ? g.home : g.away, mine = pick?.side === side, p = side === "home" ? g.win! : away, ink = side === "home" ? c.onHome : c.onAway;
    return (
      <Pressable key={side} disabled={locked} onPress={() => choose(side)} accessibilityRole="button" accessibilityState={{ selected: mine, disabled: locked }} accessibilityLabel={`Pick ${t.name}, ${pct(p)} to win`}
        style={({ pressed }) => ({ flex: side === "home" ? 1 - share : share, backgroundColor: c[side], justifyContent: "center", alignItems: side === "home" ? "flex-end" : "flex-start", paddingHorizontal: 12, opacity: pressed ? 0.8 : 1 })}>
        <T w="wide" size={big ? 30 : 20} style={{ color: ink }}>{pct(p)}</T>
        {mine && <T w="bold" size={12} lines={1} style={{ color: ink }}>{pick!.won === null ? `Picked, +${pick!.pays}` : pick!.won ? `Hit, +${pick!.pays}` : "Missed"}</T>}
      </Pressable>);
  };
  const n = g.marketWin === null ? null : Math.min(0.97, Math.max(0.03, 1 - g.marketWin));
  const at = n === null ? null : n <= away ? (n / away) * share : share + ((n - away) / (1 - away)) * (1 - share);
  return (
    <View><View style={{ flexDirection: "row", height: h, borderRadius: 6, overflow: "hidden" }}>{half("away")}{half("home")}
      {at !== null && <View pointerEvents="none" style={{ position: "absolute", top: 0, left: `${at * 100}%`, marginLeft: -7 }}><Svg width={14} height={h}><Path d={`M0,0H14L7,11ZM0,${h}H14L7,${h - 11}Z`} fill="#fff" stroke="#141a33" strokeWidth={1.2} /></Svg></View>}</View>
      {!!error && <T tone="bad" size={14}>{error}</T>}</View>);
}

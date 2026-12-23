import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { fitOf, rateFive, signed, type LineupModel, type Player, type Unit } from "@shared/core";
import { useTheme } from "@/lib/theme";
import { Chip, Row, T } from "./ui";

const last = (n: string) => { const w = n.replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" "); return w.slice(1).join(" ") || n; };
export function LineupLab({ players, units, model }: { players: Player[]; units: Unit[]; model: LineupModel }) {
  const c = useTheme(), by = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]), best = units.filter((u) => u.kind === "best"), used = units.filter((u) => u.kind === "used");
  const [five, set] = useState(() => (used[0]?.players ?? players.slice(0, 5).map((p) => p.id)).filter((i) => by.has(i)));
  const on = five.map((i) => by.get(i)!), rating = on.length === 5 ? rateFive(on, model) : null, fit = fitOf(on);
  return (
    <View style={{ gap: 14 }}>
      <Row><View>{rating === null ? <T w="bold" size={20}>Pick {5 - on.length} more</T> : <T w="wide" size={44} tone={rating >= 0 ? "good" : "bad"}>{signed(rating)}</T>}<T tone="soft" size={14}>per 100 possessions</T></View>{best[0] && <Chip on onPress={() => set(best[0].players.filter((i) => by.has(i)))}>Show the model’s five</Chip>}</Row>
      <T tone="soft" size={14}>{best[0] && rating !== null ? (rating >= best[0].proj - 0.05 ? "Matches or beats the best five the model found. " : `The model’s best five rates ${signed(best[0].proj)}. `) : ""}{fit.shooters} {fit.shooters === 1 ? "shooter" : "shooters"}, {fit.bigs} {fit.bigs === 1 ? "big" : "bigs"}, {fit.creators} {fit.creators === 1 ? "creator" : "creators"}.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{players.filter((p) => p.mpg >= 6).slice(0, 12).map((p) => { const sel = five.includes(p.id), off = !sel && five.length === 5; return (
        <Pressable key={p.id} disabled={off} accessibilityRole="button" accessibilityLabel={p.name} accessibilityState={{ selected: sel, disabled: off }} onPress={() => set(sel ? five.filter((x) => x !== p.id) : [...five, p.id])}
          style={{ width: "48.5%", minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, borderRadius: 8, borderWidth: 2, borderColor: sel ? c.key : c.line, backgroundColor: sel ? c.keySoft : "transparent", opacity: off ? 0.45 : 1 }}>
          <View style={{ flex: 1 }}><T w="bold" lines={1}>{last(p.name)}</T><T tone="soft" size={13}>{p.pos} {p.ht}</T></View><T w="wide" size={18}>{p.ovr ?? "–"}</T></Pressable>); })}</View>
      {([["Groups the model would try", best], ["Groups the coach has used most", used]] as const).map(([h, l]) => l.length > 0 && <View key={h}><T w="bold">{h}</T>{l.slice(0, 3).map((u, i) => <Pressable key={i} accessibilityRole="button" onPress={() => set(u.players.filter((x) => by.has(x)))} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}><Row><T size={15} style={{ flex: 1 }}>{u.players.map((x) => last(by.get(x)?.name ?? "Unknown")).join(", ")}</T><T w="bold" tone={u.proj >= 0 ? "good" : "bad"}>{signed(u.proj)}</T></Row></Pressable>)}</View>)}
    </View>);
}

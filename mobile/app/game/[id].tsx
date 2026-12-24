import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { dayText, duel, FACTORS, gamePlan, ordinal, projectLine, signed, spreadText, tipText } from "@shared/core";
import { Result } from "@/components/game";
import { ShotPicker } from "@/components/court";
import { Tug } from "@/components/tug";
import { Bar, Card, Chip, Link, Row, Screen, Section, T } from "@/components/ui";
import { useApi, type Matchup } from "@/lib/api";
import { useState } from "react";
export default function Game() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useApi<Matchup>(`/api/game/${id}`), m = q.data, [side, setSide] = useState<"home" | "away">("home");
  if (!m) return <><Stack.Screen options={{ title: "Matchup" }} /><Screen q={q}>{null}</Screen></>;
  const g = m.game, me = m[side], opp = m[side === "home" ? "away" : "home"], c = duel(g.home, g.away), known = g.model !== null && g.total !== null;
  const pts = (h: boolean) => (g.final ? (h ? g.hs : g.as) : known ? Math.round((g.total! + (h ? 1 : -1) * g.model!) / 2) : "");
  const unit = me.units.find((u) => u.kind === "best"), names = new Map(me.players.map((p) => [p.id, p.name]));
  return <Screen q={q}><Stack.Screen options={{ title: `${g.away.abbr} ${g.neutral ? "vs" : "at"} ${g.home.abbr}` }} />
    <Card><T tone="soft" size={14} style={{ textAlign: "center" }}>{dayText(g.date, true)}, {tipText(g)}{g.tv ? `, ${g.tv}` : ""}</T>
      <View style={{ flexDirection: "row", gap: 12 }}>{([g.away, g.home] as const).map((t, i) => <View key={t.id} style={{ flex: 1 }}><T w="bold" size={19} style={i ? { textAlign: "right" } : undefined}>{t.name}</T><T w="wide" size={52} style={i ? { textAlign: "right" } : undefined}>{pts(!!i)}</T></View>)}</View>
      <Tug game={g} big />
      {known && <><Row><T>Model <T w="bold">{spreadText(g.model!, g.home, g.away)}</T></T><T>{g.market === null ? (g.home.div > 1 ? "No betting lines" : "No Vegas line yet") : `Vegas ${spreadText(g.market, g.home, g.away)}`}</T></Row><Row><T tone="soft" size={14}>Total {g.total!.toFixed(0)}{g.totalLine !== null ? `, Vegas ${g.totalLine}` : ""}</T><T tone="soft" size={14}>Usually within {m.half80.toFixed(0)}</T></Row></>}</Card>
    {known && <><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Chip on={side === "home"} onPress={() => setSide("home")}>{`Coach ${g.home.name}`}</Chip><Chip on={side === "away"} onPress={() => setSide("away")}>{`Coach ${g.away.name}`}</Chip></View>
      <Section title="Game plan">{gamePlan(me.team, opp.team, opp.players, m.shot).map((n) => <View key={n.title} style={{ borderLeftWidth: 4, borderColor: c[side], paddingLeft: 12 }}><T w="bold">{n.title}</T><T tone="soft">{n.body}</T></View>)}</Section>
      {me.team.ff && opp.team.ff && <Section title={`When ${me.team.name} has the ball`} sub="Your offense against their defense, by rank.">{FACTORS.map((f, i) => { const o = me.team.ff!.o[i], d = opp.team.ff!.d[i]; return <View key={f} style={{ gap: 4 }}><Row><T size={14}>{ordinal(o[1])}</T><T size={14} w="bold">{f}</T><T size={14}>{ordinal(d[1])}</T></Row><View style={{ flexDirection: "row", gap: 4 }}><View style={{ flex: 1, transform: [{ scaleX: -1 }], flexDirection: "row" }}><Bar v={(me.team.of + 1 - o[1]) / me.team.of} color={c[side]} /></View><Bar v={(opp.team.of + 1 - d[1]) / opp.team.of} color={c[side === "home" ? "away" : "home"]} /></View></View>; })}</Section>}
      <Section title="Who to watch" sub={`Expected lines for ${opp.team.name}: points, rebounds, assists.`}><View>{opp.players.slice(0, 7).map((p) => { const l = projectLine(p, me.team, opp.team, m.league)!; return <Link key={p.id} to={`/player/${p.id}`}><Row><T w="bold" style={{ flex: 1 }}>{p.name}</T>{[l.pts, l.reb, l.ast].map((v, i) => <T key={i} style={{ width: 40, textAlign: "right" }}>{v.toFixed(1)}</T>)}</Row></Link>; })}</View></Section>
      {opp.players.some((p) => p.shots) && <Section title="Where’s their next shot?" sub={`Against ${me.team.name}’s defense.`}><ShotPicker key={side} players={opp.players} model={m.shot} allow={me.team.allow} against={me.team.name} /></Section>}
      {unit && <Section title="Best group to play"><Card><T w="wide" size={24} tone="good">{signed(unit.proj)}</T><T>{unit.players.map((i) => names.get(i) ?? "Reserve").join(", ")}</T><Link to={`/team/${me.team.id}`}><T w="bold" tone="key">Build your own five</T></Link></Card></Section>}</>}
    <Section title={`Lately for ${me.team.name}`}><View>{me.form.map((x) => <Result key={x.id} g={x} t={me.team.id} />)}</View></Section></Screen>;
}

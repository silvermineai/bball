import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { dayText, DIVISIONS, duel } from "@shared/core";
import { NextShot } from "@/components/court";
import { Radar } from "@/components/radar";
import { Card, Link, Row, Screen, Section, T } from "@/components/ui";
import { useApi, type PlayerPage } from "@/lib/api";
export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useApi<PlayerPage>(`/api/player/${id}`), d = q.data;
  if (!d) return <><Stack.Screen options={{ title: "Player" }} /><Screen q={q}>{null}</Screen></>;
  const { player: p, team: t } = d, c = duel(t, { color: "5f6b85" }), ink = { color: c.onHome };
  return <Screen q={q}><Stack.Screen options={{ title: t.name }} />
    <View style={{ backgroundColor: c.home, borderRadius: 12, padding: 18, gap: 16 }}><Row style={{ alignItems: "flex-start" }}><View style={{ flex: 1 }}><T w="wide" size={28} style={ink}>{p.name}</T><T style={ink}>{[p.pos, p.ht, p.cls].filter(Boolean).join(" ")}</T></View>{p.ovr !== null && <T w="wide" size={52} style={ink}>{p.ovr}</T>}</Row>
      <Row>{([["Pts", p.ppg], ["Reb", p.pg.reb], ["Ast", p.pg.ast], ["Stl", p.pg.stl], ["Blk", p.pg.blk]] as const).map(([k, v]) => <View key={k}><T w="wide" size={20} style={ink}>{v.toFixed(1)}</T><T size={13} style={ink}>{k}</T></View>)}</Row></View>
    {p.skill && <Section title="Skill set" sub={`Out of 100 against ${DIVISIONS[t.div]} rotation players. The dashed ring marks 50.`}><Card><Radar skill={p.skill} color={c.home} name={p.name} /></Card></Section>}
    {p.proj && <Section title="Next game"><Card><Row>{["Min", "Pts", "Reb", "Ast"].map((k, i) => <View key={k}><T tone="soft" size={14}>{k}</T><T w="wide" size={24}>{p.proj![i].toFixed(i ? 1 : 0)}</T></View>)}</Row></Card></Section>}
    {p.shots && <Section title="Where’s the next shot?"><NextShot player={p} model={d.shot} /></Section>}
    <Section title="Game by game" sub="Points, rebounds, assists."><View>{d.log.map((l) => <Link key={l.game} to={`/game/${l.game}`}><Row><View style={{ flex: 1 }}><T>{l.at ? "at" : "vs"} {l.opp}</T><T tone="soft" size={13}>{dayText(l.date)}, {l.min} min</T></View><T w="bold">{l.pts}</T><T style={{ width: 28, textAlign: "right" }}>{l.reb}</T><T style={{ width: 28, textAlign: "right" }}>{l.ast}</T></Row></Link>)}</View></Section></Screen>;
}

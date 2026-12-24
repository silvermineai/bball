import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { dayText, duel, pct, signed } from "@shared/core";
import { Result } from "@/components/game";
import { LineupLab } from "@/components/lab";
import { Link, Row, Screen, Section, T } from "@/components/ui";
import { useApi, type TeamPage } from "@/lib/api";
export default function Team() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = useApi<TeamPage>(`/api/team/${id}`), d = q.data;
  if (!d) return <><Stack.Screen options={{ title: "Team" }} /><Screen q={q}>{null}</Screen></>;
  const t = d.team, c = duel(t, { color: "5f6b85" }), ink = { color: c.onHome };
  return <Screen q={q}><Stack.Screen options={{ title: t.name }} />
    <View style={{ backgroundColor: c.home, borderRadius: 12, padding: 18, gap: 12 }}><T w="wide" size={32} style={ink}>{t.name}</T><Row>{[["Record", `${t.w}–${t.l}`], [t.div > 1 ? `D${t.div} rank` : "Rank", String(t.rank)], ["Offense", signed(t.off)], ["Defense", signed(-t.def)]].map(([k, v]) => <View key={k}><T size={13} style={ink}>{k}</T><T w="wide" size={20} style={ink}>{v}</T></View>)}</Row></View>
    {d.units.length > 0 && <Section title="Lineup lab" sub="Tap players to build a five. Trust the order more than the exact size."><LineupLab key={id} players={d.players} units={d.units} model={d.lineup} /></Section>}
    <Section title="Roster"><View>{d.players.map((p) => <Link key={p.id} to={`/player/${p.id}`}><Row><View style={{ flex: 1 }}><T w="bold">{p.name}</T><T tone="soft" size={13}>{p.pos} {p.ht} {p.cls}</T></View><T>{p.ppg.toFixed(1)} pts</T><T w="wide" size={18} style={{ width: 34, textAlign: "right" }}>{p.ovr ?? "–"}</T></Row></Link>)}</View></Section>
    <Section title="Coming up"><View>{d.games.filter((g) => !g.final).slice(0, 8).map((g) => { const h = g.home.id === t.id; return <Link key={g.id} to={`/game/${g.id}`}><Row><T style={{ flex: 1 }}>{g.neutral || h ? "vs" : "at"} <T w="bold">{(h ? g.away : g.home).name}</T></T><T tone="soft" size={14}>{dayText(g.date)}</T><T style={{ width: 48, textAlign: "right" }}>{g.win === null ? "" : pct(h ? g.win : 1 - g.win)}</T></Row></Link>; })}</View></Section>
    <Section title="Results"><View>{d.games.filter((g) => g.final).reverse().map((g) => <Result key={g.id} g={g} t={t.id} />)}</View></Section></Screen>;
}

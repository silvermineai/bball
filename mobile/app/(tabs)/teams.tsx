import { useMemo, useState } from "react";
import { FlatList, TextInput, View } from "react-native";
import { signed } from "@shared/core";
import { Divisions, Link, Problem, Row, T } from "@/components/ui";
import { useApi, useDivision, type TeamRow } from "@/lib/api";
import { font, useTheme } from "@/lib/theme";
type Hits = { teams: unknown[]; players: { id: number; name: string; team: string; div: number; ovr: number | null }[] };
export default function Teams() {
  const div = useDivision(), q = useApi<TeamRow[]>(`/api/teams?div=${div}`), [s, set] = useState(""), c = useTheme();
  const list = useMemo(() => (q.data ?? []).filter((t) => `${t.name} ${t.mascot} ${t.conf}`.toLowerCase().includes(s.trim().toLowerCase())), [q.data, s]);
  return (
    <FlatList data={list} keyExtractor={(t) => String(t.id)} keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.floor }} contentContainerStyle={{ padding: 16 }} initialNumToRender={16}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 6 }}><Divisions /><TextInput value={s} onChangeText={set} placeholder="Find a team, conference or player" placeholderTextColor={c.soft} accessibilityLabel="Find a team, conference or player" autoCorrect={false} clearButtonMode="while-editing" style={{ height: 48, borderRadius: 24, paddingHorizontal: 18, fontSize: 16, fontFamily: font.body, backgroundColor: c.card, color: c.ink }} /><Problem q={q} />{s.trim().length > 1 && <Players q={s.trim()} />}<T tone="soft" size={14}>{div === 1 ? "Strength is points better than an average team per 100 possessions." : "Strength is points a game better than an average team in the division."}</T></View>}
      renderItem={({ item: t }) => <Link to={`/team/${t.id}`}><Row><T tone="soft" style={{ width: 34 }}>{t.rank}</T><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: `#${t.color}` }} /><View style={{ flex: 1 }}><T w="bold">{t.name}</T><T tone="soft" size={13}>{t.w}–{t.l}{t.conf ? `, ${t.conf}` : ""}</T></View><T w="wide" size={18}>{signed(t.em!)}</T></Row></Link>} />);
}
function Players({ q }: { q: string }) {
  const div = useDivision(), { data } = useApi<Hits>(`/api/search?q=${encodeURIComponent(q)}&div=${div}`);
  return data?.players.length ? <View><T w="bold">Players</T>{data.players.map((p) => <Link key={p.id} to={`/player/${p.id}`}><Row><View><T w="bold">{p.name}</T><T tone="soft" size={13}>{p.team}{p.div > 1 ? `, D${p.div}` : ""}</T></View><T w="wide" size={18}>{p.ovr ?? "–"}</T></Row></Link>)}</View> : null;
}

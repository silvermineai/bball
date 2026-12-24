import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { dayText, type Game, type Profile } from "@shared/core";
import { GameCard, Race } from "@/components/game";
import { Chip, Chips, Divisions, Problem, T } from "@/components/ui";
import { useApi, useDivision, type Day } from "@/lib/api";
import { useTheme } from "@/lib/theme";

const gap = (g: Game) => (g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : -1);
const SORTS: [string, ((a: Game, b: Game) => number) | null][] = [["By tip time", null], ["Closest", (a, b) => Math.abs((a.win ?? 9) - 0.5) - Math.abs((b.win ?? 9) - 0.5)], ["Best teams", (a, b) => (a.home.rank ?? 400) + (a.away.rank ?? 400) - (b.home.rank ?? 400) - (b.away.rank ?? 400)], ["Biggest gaps", (a, b) => gap(b) - gap(a)]];
export default function Games() {
  const [date, setDate] = useState<string | null>(null), [sort, setSort] = useState(0), [profile, setProfile] = useState<Profile | null>(null), c = useTheme();
  const div = useDivision(), q = useApi<Day>(`/api/day?div=${div}${date ? `&date=${date}` : ""}`), d = q.data;
  useEffect(() => setDate(null), [div]);
  useEffect(() => { if (d) setProfile(d.profile); }, [d]);
  const list = useMemo(() => (d ? (SORTS[sort][1] ? [...d.games].sort(SORTS[sort][1]!) : d.games) : []), [d, sort]);
  return (
    <FlatList data={list} keyExtractor={(g) => String(g.id)} initialNumToRender={5} windowSize={7} style={{ backgroundColor: c.floor }} contentContainerStyle={{ padding: 16, gap: 14 }}
      refreshControl={<RefreshControl refreshing={q.loading && !!d} onRefresh={q.reload} tintColor={c.key} />}
      ListHeaderComponent={<View style={{ gap: 14 }}><Divisions /><Problem q={q} />{profile && <Race p={profile} />}{d && <><View><T w="wide" size={24}>{dayText(d.date, true)}</T><T tone="soft" size={14}>Each bar splits at the model’s win chance.{div === 1 ? " The white pointers mark Vegas." : ""}</T></View>
        <View style={{ flexDirection: "row", gap: 8 }}>{d.previous && <Chip on={false} onPress={() => setDate(d.previous)}>{`‹ ${dayText(d.previous)}`}</Chip>}{d.next && <Chip on={false} onPress={() => setDate(d.next)}>{`${dayText(d.next)} ›`}</Chip>}</View>
        <Chips>{SORTS.slice(0, div === 1 ? 4 : 3).map(([t], i) => <Chip key={t} on={i === sort} onPress={() => setSort(i)}>{t}</Chip>)}</Chips></>}</View>}
      renderItem={({ item }) => <GameCard g={item} onProfile={setProfile} />} />);
}

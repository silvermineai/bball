import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { spreadText, tipText, type Game, type Profile, type Tally, type Team } from "@shared/core";
import { Tug } from "./tug";
import { Bar, Card, Link, Row, T } from "./ui";

const Name = ({ t, r }: { t: Team; r?: boolean }) => <View style={{ flex: 1 }}><T w="bold" size={17} style={r && { textAlign: "right" }}>{t.name}</T><T tone="soft" size={14} style={r && { textAlign: "right" }}>{t.rank ? `No. ${t.rank}, ` : ""}{t.w}–{t.l}</T></View>;
export function GameCard({ g, onProfile }: { g: Game; onProfile: (p: Profile) => void }) {
  const router = useRouter(), gap = g.model !== null && g.market !== null ? Math.abs(g.model - g.market) : 0;
  return (
    <Card>
      <Pressable accessibilityRole="link" accessibilityLabel={`${g.away.name} ${g.neutral ? "versus" : "at"} ${g.home.name} matchup`} onPress={() => router.push(`/game/${g.id}` as never)} style={{ flexDirection: "row", gap: 8 }}>
        <Name t={g.away} /><View style={{ alignItems: "center" }}>{g.final ? <T w="wide" size={18}>{g.as}–{g.hs}</T> : <T w="bold" size={14}>{tipText(g)}</T>}<T tone="soft" size={13}>{g.final ? "Final" : g.neutral ? "Neutral" : g.tv ?? ""}</T></View><Name t={g.home} r />
      </Pressable>
      <Tug game={g} onProfile={onProfile} />
      {g.model !== null && <Row><T size={14}>Model <T size={14} w="bold">{spreadText(g.model, g.home, g.away)}</T></T><T size={14} tone={g.market === null ? "soft" : gap >= 3 ? "ball" : "ink"}>{g.market === null ? (g.home.div > 1 ? "" : "No Vegas line yet") : `Vegas ${spreadText(g.market, g.home, g.away)}`}</T></Row>}
    </Card>);
}
const Rec = ({ who, t, you }: { who: string; t: Tally; you?: boolean }) => <View><T tone="soft" size={14}>{who}</T><T w="wide" size={24} tone={you ? "key" : "ink"}>{t.right}–{t.games - t.right}</T></View>;
export const Race = ({ p }: { p: Profile }) => (
  <Card><Row><T w="wide" size={19}>{p.title}</T><T tone="soft" size={14}>{p.next - p.xp} points to level {p.level + 1}</T></Row><View style={{ flexDirection: "row" }}><Bar v={(p.xp - p.floor) / (p.next - p.floor)} /></View>
    <T tone="soft" size={14}>{p.you.games + p.open === 0 ? "Tap a team’s side of the bar to pick it. Underdogs pay more. Picks lock at tip." : `${p.streak > 1 ? `${p.streak} straight correct. ` : ""}${p.open ? `${p.open} waiting on a result. ` : ""}${p.xp} points this season.`}</T>
    <Row style={{ paddingRight: 24 }}><Rec who="You" t={p.you} you /><Rec who="Model" t={p.model} /><Rec who="Vegas" t={p.vegas} /></Row></Card>);
export function Result({ g, t }: { g: Game; t: number }) {
  const h = g.home.id === t, o = h ? g.away : g.home, w = g.hs! > g.as! === h;
  return <Link to={`/game/${g.id}`}><Row><T style={{ flex: 1 }}><T w="bold" tone={w ? "good" : "bad"}>{w ? "Won" : "Lost"}</T> {g.neutral || h ? "vs" : "at"} {o.name}</T><T>{Math.max(g.hs!, g.as!)}–{Math.min(g.hs!, g.as!)}</T></Row></Link>;
}

import { View } from "react-native";
import { type Profile } from "@shared/core";
import { Race } from "@/components/game";
import { Bar, Card, Row, Screen, Section, T } from "@/components/ui";
import { useApi } from "@/lib/api";
const P = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
export default function Vegas() {
  const q = useApi<any>("/api/report"), r = q.data;
  return <Screen q={q}>{r && <><Section title={r.scoreboard["2027"].vs.model_mae < r.scoreboard["2027"].vs.market_mae ? "The model is beating Vegas" : "Vegas is still ahead"} sub="Average miss on the final margin. Lower is better. Every prediction uses only games played before it.">
    {(["2027", "2026"] as const).map((y) => { const v = r.scoreboard[y].vs; return <Card key={y}><T w="bold">{y === "2027" ? "This season" : "Last season"}, {v.games.toLocaleString()} games</T><Row><View style={{ flex: 1 }}><T tone="soft" size={14}>Model</T><T w="wide" size={32} tone="key">{v.model_mae.toFixed(2)}</T><T size={14}>{P(v.model_accuracy, 1)} of winners</T></View><View style={{ flex: 1 }}><T tone="soft" size={14}>Vegas</T><T w="wide" size={32}>{v.market_mae.toFixed(2)}</T><T size={14}>{P(v.market_accuracy, 1)} of winners</T></View></Row><T tone="soft" size={14}>The model’s side covered {P(v.ats, 1)} of the time. Breaking even takes {P(v.break_even, 1)}.</T></Card>; })}</Section>
    <Race p={r.profile as Profile} />
    <Section title="Do big disagreements pay?" sub="How often the model’s side covered this season, by its distance from the line. Small groups swing a lot.">{r.scoreboard["2027"].vs.buckets.map((b: any) => <Row key={b.lo}><T style={{ width: 92 }}>{b.hi > 50 ? `${b.lo}+ points` : `${b.lo} to ${b.hi}`}</T><Bar v={b.rate} /><T w="bold" style={{ width: 92, textAlign: "right" }}>{P(b.rate)} <T tone="soft" size={13}>of {b.games}</T></T></Row>)}<T>Nothing here shows a dependable betting edge.</T></Section>
    <Section title="The other models"><T><T w="bold">Next shot: </T>right on the exact spot {P(r.shots.model.top1, 1)} of the time, against {P(r.shots.league_average.top1, 1)} for guessing the most common one.</T><T><T w="bold">Lineups: </T>groups it liked were {r.lineups.model.gap.toFixed(1)} points per 100 better (likely range {r.lineups.model.gap_low.toFixed(1)} to {r.lineups.model.gap_high.toFixed(1)}).</T><T><T w="bold">Player points: </T>off by {r.players.pts.model.toFixed(2)}, against {r.players.pts.season_average.toFixed(2)} for the season average.</T></Section></>}</Screen>;
}

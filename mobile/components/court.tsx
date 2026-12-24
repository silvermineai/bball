import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import { ARC_PATH, COURT, FRESH, HEAT, heat, hexPath, hexSizes, nextShot, pct, seasonName, SPOTS, SPOT_LABELS, SPOT_PATHS, type Player, type ShotContext, type ShotMap, type ShotModel } from "@shared/core";
import { font, useTheme } from "@/lib/theme";
import { Chip, Chips, Problem, Row, T } from "./ui";
import { useApi } from "@/lib/api";

/** Forecast of the next shot, or every shot already taken in any season we have. */
export function NextShot(props: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
  const [heatOn, set] = useState(false);
  return <View style={{ gap: 12 }}><Chips><Chip on={!heatOn} onPress={() => set(false)}>Next shot</Chip><Chip on={heatOn} onPress={() => set(true)}>Heat map</Chip></Chips>{heatOn ? <HeatMap player={props.player} /> : <Forecast {...props} />}</View>;
}
function HeatMap({ player }: { player: Player }) {
  const q = useApi<ShotMap[]>(`/api/shots/${player.id}`), [season, set] = useState<number | null>(null), th = useTheme();
  const m = q.data?.find((x) => x.season === season) ?? q.data?.[0], size = useMemo(() => (m ? hexSizes(m) : () => 0), [m]);
  if (!m) return q.data ? <T tone="soft">No shot locations recorded for {player.name}.</T> : <Problem q={q} />;
  const total = m.att.reduce((a, b) => a + b, 0);
  return (
    <View style={{ gap: 12 }}>
      <Chips>{q.data!.map((x) => <Chip key={x.season} on={x === m} onPress={() => set(x.season)}>{seasonName(x.season)}</Chip>)}</Chips>
      <View accessible accessibilityRole="image" accessibilityLabel={`${player.name}, ${seasonName(m.season)}: ${total} shots.`} style={{ aspectRatio: 51 / 36.5, borderRadius: 8, overflow: "hidden" }}>
        <Svg viewBox="-25.5 -30.5 51 36.5" width="100%" height="100%"><Rect x="-25.5" y="-30.5" width="51" height="36.5" fill={th.maple} />
          <G transform="scale(1,-1)">
            <Path d={`M-25,30V${COURT.base}H25V30${ARC_PATH}M-6,${COURT.base}V13.75H6V${COURT.base}`} fill="none" stroke={th.soft} strokeWidth={0.2} /><Circle cx="0" cy="13.75" r="6" fill="none" stroke={th.soft} strokeWidth={0.2} />
            {m.hex.map(([i, n, d]) => <Path key={i} d={hexPath(i, size(n))} fill={heat(d)} />)}
            <Path d="M-3,-1.25H3" stroke={th.ink} strokeWidth={0.4} /><Circle cx="0" cy="0" r="0.75" fill="none" stroke={th.ink} strokeWidth={0.35} />
          </G></Svg></View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><T tone="soft" size={13}>Below average</T>{HEAT.map((h) => <View key={h} style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: h }} />)}<T tone="soft" size={13}>Above average</T></View>
      <T tone="soft" size={14}>{total} shots. Bigger means more tries. Color compares the make rate with all of Division I from there.</T>
      <View>{SPOTS.map((s, i) => <Row key={s}><T w="bold" size={15} style={{ flex: 1 }}>{s}</T><T tone="soft" size={14}>{m.made[i]}/{m.att[i]}</T><T w="bold" style={{ width: 52, textAlign: "right" }}>{m.att[i] ? `${Math.round((m.made[i] / m.att[i]) * 100)}%` : "–"}</T><T tone="soft" size={14} style={{ width: 82, textAlign: "right" }}>League {Math.round(m.league[i] * 100)}%</T></Row>)}</View>
    </View>);
}
function Forecast({ player, model, allow, against }: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
  const [c, set] = useState<ShotContext>(FRESH), th = useTheme(), s = player.shots!;
  const p = useMemo(() => nextShot(model, s.share, allow ?? null, c), [model, s, allow, c]);
  const top = Math.max(...p), best = p.indexOf(top), value = p.reduce((a, v, i) => a + v * s.fg[i] * model.points[i], 0);
  return (
    <View style={{ gap: 12 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Shot map. ${SPOTS.map((n, i) => `${n} ${pct(p[i])}`).join(", ")}.`} style={{ aspectRatio: 51 / 36.5, borderRadius: 8, overflow: "hidden" }}>
        <Svg viewBox="-25.5 -30.5 51 36.5" width="100%" height="100%"><Rect x="-25.5" y="-30.5" width="51" height="36.5" fill={th.maple} />
          <G transform="scale(1,-1)">{SPOT_PATHS.map((d, i) => <Path key={i} d={d} fill="#d6001c" fillOpacity={0.03 + 0.95 * (p[i] / top) ** 1.35} stroke={c.last === i ? th.ink : th.soft} strokeWidth={c.last === i ? 0.7 : 0.22} onPress={() => set({ ...c, last: c.last === i ? null : i, made: c.last === i ? false : c.made })} />)}
            <Path d={`M-25,${COURT.base}H25`} stroke={th.soft} strokeWidth={0.3} /><Circle cx="0" cy="13.75" r="6" fill="none" stroke={th.soft} strokeWidth={0.3} /><Path d="M-3,-1.25H3" stroke={th.soft} strokeWidth={0.5} /><Circle cx="0" cy="0" r="0.75" fill="none" stroke={th.ink} strokeWidth={0.4} /></G>
          {SPOT_LABELS.map(([x, y], i) => <SvgText key={i} x={x} y={-y} textAnchor="middle" fontFamily={font.wide} fontSize={i === 3 || i === 4 ? 1.8 : i === 0 ? 2.2 : 2.8} fill={p[i] / top > 0.6 ? "#fff" : th.ink} pointerEvents="none">{pct(p[i])}</SvgText>)}
        </Svg></View>
      <T size={17}>Next shot: <T size={17} w="bold">{SPOTS[best].toLowerCase()}</T>, {pct(p[best])}. {pct(p.slice(3).reduce((a, b) => a + b, 0))} from three. Worth {value.toFixed(2)} points on average{against ? ` against ${against}` : ""}.</T>
      <T w="bold">What just happened?</T>
      <Chips>
        <Chip on={c.last === null} onPress={() => set({ ...c, last: null, made: false, hot: false })}>Hasn’t shot yet</Chip>
        <Chip on={c.last !== null && c.made} onPress={() => set({ ...c, last: c.last ?? best, made: true })}>Made the last one</Chip>
        <Chip on={c.last !== null && !c.made} onPress={() => set({ ...c, last: c.last ?? best, made: false, hot: false })}>Missed it</Chip>
        <Chip on={c.hot} onPress={() => set({ ...c, last: c.last ?? best, made: true, hot: !c.hot })}>Three straight makes</Chip>
        <Chip on={c.second} onPress={() => set({ ...c, second: !c.second })}>Second half</Chip><Chip on={c.late} onPress={() => set({ ...c, late: !c.late })}>Last minute</Chip>
      </Chips>
      <T tone="soft" size={14}>{c.last === null ? "Tap a spot on the floor to say where the last shot came from." : `Last shot: ${SPOTS[c.last].toLowerCase()}.`}</T>
    </View>);
}
export function ShotPicker({ players, ...rest }: { players: Player[]; model: ShotModel; allow: number[] | null; against: string }) {
  const list = players.filter((p) => p.shots), [i, set] = useState(0), p = list[i];
  return p ? <View style={{ gap: 12 }}><Chips>{list.map((q, j) => <Chip key={q.id} on={i === j} onPress={() => set(j)}>{q.name}</Chip>)}</Chips><NextShot key={p.id} player={p} {...rest} /></View> : <T tone="soft">No shot locations recorded for this team yet.</T>;
}

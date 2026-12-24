import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import { COURT, FRESH, nextShot, pct, SPOTS, SPOT_LABELS, SPOT_PATHS, type Player, type ShotContext, type ShotModel } from "@shared/core";
import { font, useTheme } from "@/lib/theme";
import { Chip, Chips, T } from "./ui";

export function NextShot({ player, model, allow, against }: { player: Player; model: ShotModel; allow?: number[] | null; against?: string }) {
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

import { View } from "react-native";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";
import { radarPath, radarPoint, SKILLS } from "@shared/core";
import { font, useTheme } from "@/lib/theme";

/** Same radar as the web app: six skills, each out of 100. */
export function Radar({ skill, color, name }: { skill: number[]; color: string; name: string }) {
  const c = useTheme(), R = 100, n = skill.length, ring = (v: number) => radarPath(skill.map(() => v), R);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${name} out of 100: ${skill.map((v, i) => `${SKILLS[i]} ${v}`).join(", ")}.`} style={{ aspectRatio: 344 / 318 }}>
      <Svg viewBox="-172 -156 344 318" width="100%" height="100%">
        {[100, 75, 25].map((v) => <Path key={v} d={ring(v)} fill={v === 100 ? c.floor : "none"} stroke={c.line} strokeWidth={1.2} />)}
        {skill.map((_, i) => { const [x, y] = radarPoint(i, n, R); return <Path key={i} d={`M0,0L${x},${y}`} stroke={c.line} />; })}
        <Path d={ring(50)} fill="none" stroke={c.soft} strokeDasharray="3 4" />
        <Path d={radarPath(skill, R)} fill={color} fillOpacity={0.4} stroke={c.ink} strokeWidth={2.5} strokeLinejoin="round" />
        {skill.map((v, i) => { const [x, y] = radarPoint(i, n, (Math.max(v, 2) / 100) * R); return <Circle key={i} cx={x} cy={y} r={4} fill={c.ink} stroke={c.card} strokeWidth={1.5} />; })}
        {skill.map((v, i) => { const [x, y] = radarPoint(i, n, R + 12), side = Math.abs(x) < 1 ? "middle" : x > 0 ? "start" : "end", dy = side === "middle" ? (y < 0 ? -18 : 20) : 0;
          return <G key={i}><SvgText x={x} y={y + dy} textAnchor={side} fontFamily={font.wide} fontSize={24} fill={c.ink}>{v}</SvgText><SvgText x={x} y={y + dy + 14} textAnchor={side} fontFamily={font.body} fontSize={12} fill={c.soft}>{SKILLS[i]}</SvgText></G>; })}
      </Svg>
    </View>);
}

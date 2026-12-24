import { DIVISIONS } from "@shared/core";
import { setDivision, useDivision } from "@/lib/api";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { font, useTheme } from "@/lib/theme";

type Tone = "ink" | "soft" | "key" | "good" | "bad" | "ball";
export function T({ children, size = 16, w = "body", tone = "ink", style, lines }: { children: ReactNode; size?: number; w?: keyof typeof font; tone?: Tone; style?: StyleProp<TextStyle>; lines?: number }) {
  const c = useTheme();
  return <Text numberOfLines={lines} maxFontSizeMultiplier={1.6} style={[{ color: c[tone], fontSize: size, lineHeight: size * (size > 24 ? 1.1 : 1.35), fontFamily: font[w], fontVariant: ["tabular-nums"] }, style]}>{children}</Text>;
}
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) { const c = useTheme(); return <View style={[{ backgroundColor: c.card, borderRadius: 12, padding: 16, gap: 12 }, style]}>{children}</View>; }
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }, style]}>{children}</View>;
export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return <View style={{ gap: 12 }}><View><T w="wide" size={22}>{title}</T>{sub && <T tone="soft" size={15}>{sub}</T>}</View>{children}</View>;
}
export function Chip({ on, onPress, children }: { on: boolean; onPress: () => void; children: string }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 22, backgroundColor: on ? c.key : c.card, opacity: pressed ? 0.7 : 1 })}><Text style={{ fontFamily: font.bold, fontSize: 14, color: on ? c.floor : c.ink }}>{children}</Text></Pressable>;
}
export const Chips = ({ children }: { children: ReactNode }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>{children}</ScrollView>;
/** Which division every screen shows. */
export function Divisions() { const d = useDivision(); return <View style={{ flexDirection: "row", gap: 8 }}>{[1, 2, 3].map((n) => <Chip key={n} on={n === d} onPress={() => setDivision(n)}>{DIVISIONS[n]}</Chip>)}</View>; }
export function Bar({ v, color }: { v: number; color?: string }) { const c = useTheme(); return <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.line, overflow: "hidden" }}><View style={{ width: `${Math.max(2, Math.min(100, v * 100))}%`, height: 10, backgroundColor: color ?? c.key }} /></View>; }
export function Link({ to, children, label }: { to: `/${string}`; children: ReactNode; label?: string }) {
  const r = useRouter(), c = useTheme();
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => r.push(to as never)} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>{children}</Pressable>;
}
/** Scrolling screen with pull to refresh, and honest loading and error states. */
export function Screen({ q, children }: { q: { data: unknown; error: string; loading: boolean; reload: () => void }; children: ReactNode }) {
  const c = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.floor }} contentContainerStyle={{ padding: 16, gap: 28, paddingBottom: 48 }} refreshControl={<RefreshControl refreshing={q.loading && !!q.data} onRefresh={q.reload} tintColor={c.key} />}>
      <Problem q={q} />{q.data ? children : null}
    </ScrollView>);
}
export function Problem({ q }: { q: { data: unknown; error: string; loading: boolean; reload: () => void } }) {
  const c = useTheme();
  if (q.error) return <Card><T>{q.data ? `${q.error} Showing the last saved copy.` : q.error}</T><Chip on onPress={q.reload}>Try again</Chip></Card>;
  return !q.data && q.loading ? <ActivityIndicator accessibilityLabel="Loading" color={c.key} style={{ marginTop: 60 }} /> : null;
}

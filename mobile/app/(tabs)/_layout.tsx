import { Tabs } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { font, useTheme } from "@/lib/theme";
const ICONS: Record<string, string> = { index: "M3 7h18v10H3zM12 7v10", teams: "M8 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5-3q-4 4-8 0z", vegas: "M4 19V5M4 19h16M7 14l4-4 3 3 5-6", settings: "M4 7h16M4 12h16M4 17h16" };
export default function Layout() {
  const c = useTheme();
  const tab = (name: string, title: string) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"><Path d={ICONS[name]} />{name === "settings" && <Circle cx="9" cy="7" r="2" fill={color} />}</Svg> }} />;
  return <Tabs screenOptions={{ tabBarActiveTintColor: c.key, tabBarInactiveTintColor: c.soft, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line }, tabBarLabelStyle: { fontFamily: font.bold }, headerStyle: { backgroundColor: c.floor }, headerShadowVisible: false, headerTitleStyle: { fontFamily: font.wide, fontSize: 20, color: c.ink }, headerTitleAlign: "left", sceneStyle: { backgroundColor: c.floor } }}>{tab("index", "Games")}{tab("teams", "Teams")}{tab("vegas", "Vs Vegas")}{tab("settings", "Settings")}</Tabs>;
}

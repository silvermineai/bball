import { Archivo_400Regular, Archivo_700Bold, Archivo_900Black, useFonts } from "@expo-google-fonts/archivo";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { loadServer } from "@/lib/api";
import { font, useTheme } from "@/lib/theme";

export default function Layout() {
  const [ready, failed] = useFonts({ Archivo_400Regular, Archivo_700Bold, Archivo_900Black }), [server, set] = useState(false), c = useTheme();
  useEffect(() => { loadServer().finally(() => set(true)); }, []);
  if ((!ready && !failed) || !server) return null;
  return <><StatusBar style="auto" /><Stack screenOptions={{ headerStyle: { backgroundColor: c.floor }, headerTintColor: c.key, headerTitleStyle: { fontFamily: font.bold, color: c.ink }, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: c.floor } }}><Stack.Screen name="(tabs)" options={{ headerShown: false }} /></Stack></>;
}

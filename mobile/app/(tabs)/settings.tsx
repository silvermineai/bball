import { useState } from "react";
import { ScrollView, TextInput } from "react-native";
import { Card, Chip, T } from "@/components/ui";
import { saveServer, server } from "@/lib/api";
import { font, useTheme } from "@/lib/theme";
export default function Settings() {
  const [url, set] = useState(server()), [msg, say] = useState(""), c = useTheme();
  const save = () => { say("Checking"); saveServer(url).then(() => say("Connected. Pull down on any screen to refresh."), () => say("That address didn’t answer. Check that Tailscale is on and the address starts with https.")); };
  return <ScrollView style={{ backgroundColor: c.floor }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled"><Card><T w="bold">Server address</T><T tone="soft" size={14}>The computer running Hoops on your tailnet.</T><TextInput value={url} onChangeText={set} autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="Server address" placeholder="https://your-mac.your-tailnet.ts.net:8444" placeholderTextColor={c.soft} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: 12, fontSize: 16, fontFamily: font.body, color: c.ink }} /><Chip on onPress={save}>Save address</Chip>{!!msg && <T>{msg}</T>}</Card></ScrollView>;
}

import { useColorScheme } from "react-native";
const light = { floor: "#eaeef7", card: "#ffffff", ink: "#141a33", soft: "#56607f", line: "#d5dcec", key: "#3a2ed0", keySoft: "#e5e3fb", ball: "#e85d0c", good: "#087a50", bad: "#bd2745", maple: "#e8c08a" };
const dark: typeof light = { floor: "#151a31", card: "#1f2645", ink: "#eef1fc", soft: "#a9b2d2", line: "#343d63", key: "#a59eff", keySoft: "#2f2f66", ball: "#ff8a47", good: "#4fd39d", bad: "#ff8397", maple: "#c9985e" };
export const useTheme = () => (useColorScheme() === "dark" ? dark : light);
export const font = { body: "Archivo_400Regular", bold: "Archivo_700Bold", wide: "Archivo_900Black" };

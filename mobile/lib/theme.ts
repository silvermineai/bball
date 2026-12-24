import { useColorScheme } from "react-native";
const light = { floor: "#f1f2f4", card: "#ffffff", ink: "#0c0d0f", soft: "#5a5f68", line: "#dcdfe4", key: "#d6001c", keySoft: "#fde7e9", ball: "#0a5be0", good: "#0a7a3f", bad: "#b3261e", maple: "#f1f2f4" };
const dark: typeof light = { floor: "#000000", card: "#151618", ink: "#f6f6f7", soft: "#a2a7b0", line: "#2c2e33", key: "#ff3347", keySoft: "#3b1015", ball: "#5c9dff", good: "#45c37d", bad: "#ff7b70", maple: "#202226" };
export const useTheme = () => (useColorScheme() === "dark" ? dark : light);
export const font = { body: "Archivo_400Regular", bold: "Archivo_700Bold", wide: "Archivo_900Black" };

import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider } from "react-native-paper";

import { AvisoActualizacion } from "@/components/aviso-actualizacion";
import { theme } from "@/constants/theme";
// Android may wake the app only to deliver location points: the task must exist before any screen.
import "@/services/seguimiento";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PaperProvider theme={theme}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.onSurface,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen
            name="index"
            options={{ title: "Purifreze", headerShown: false }}
          />
          <Stack.Screen
            name="login"
            options={{ title: "Login", headerShown: false }}
          />
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false, title: "Tecnicos App" }}
          />
          <Stack.Screen name="servicio/[id]" options={{ title: "Servicio" }} />
          <Stack.Screen name="+not-found" options={{ title: "No encontrado" }} />
        </Stack>
        <AvisoActualizacion />
      </PaperProvider>
    </GestureHandlerRootView>
  );
}

import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#ffffff" },
          headerTintColor: "#172033",
          contentStyle: { backgroundColor: "#f5f8fc" },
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
    </GestureHandlerRootView>
  );
}

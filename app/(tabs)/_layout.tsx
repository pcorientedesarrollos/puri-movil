import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/tabs";
import { BottomNavigation } from "react-native-paper";

import { AvisoBorrador } from "@/components/aviso-borrador";
import { EnviosPendientes } from "@/components/envios-pendientes";
import { SeguimientoVisitas } from "@/components/seguimiento-visitas";
import { theme } from "@/constants/theme";

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const ICONOS: Record<string, { activo: IconName; inactivo: IconName }> = {
  rutas: { activo: "map-marker-path", inactivo: "map-marker-path" },
  servicios: { activo: "clipboard-text", inactivo: "clipboard-text-outline" },
  perfil: { activo: "account-circle", inactivo: "account-circle-outline" },
};

export default function AppLayout() {
  return (
    <>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.onSurface,
          headerShadowVisible: false,
        }}
        tabBar={({ state, descriptors, emitter, navigateToTab, insets }) => (
          <BottomNavigation.Bar
            navigationState={state}
            safeAreaInsets={insets}
            onTabPress={({ route, preventDefault }) => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (event.defaultPrevented) preventDefault();
              else navigateToTab(route.key);
            }}
            renderIcon={({ route, focused, color }) => {
              const icono = ICONOS[route.name];
              if (!icono) return null;
              return (
                <MaterialCommunityIcons
                  color={color}
                  name={focused ? icono.activo : icono.inactivo}
                  size={24}
                />
              );
            }}
            getLabelText={({ route }) => descriptors[route.key].options.title}
          />
        )}
      >
        <Tabs.Screen name="rutas" options={{ title: "Rutas", headerTitle: "Mis rutas" }} />
        <Tabs.Screen name="servicios" options={{ title: "Servicios" }} />
        <Tabs.Screen name="perfil" options={{ title: "Perfil" }} />
      </Tabs>
      <AvisoBorrador />
      <EnviosPendientes />
      <SeguimientoVisitas />
    </>
  );
}

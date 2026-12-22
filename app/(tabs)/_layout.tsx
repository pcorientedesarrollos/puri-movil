import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/tabs";
import { useEffect, useState } from "react";
import { BottomNavigation } from "react-native-paper";

import { AvisoBorrador } from "@/components/aviso-borrador";
import { EnviosPendientes } from "@/components/envios-pendientes";
import { SeguimientoVisitas } from "@/components/seguimiento-visitas";
import { theme } from "@/constants/theme";
import { esAdmin } from "@/services/auth";

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const ICONOS: Record<string, { activo: IconName; inactivo: IconName }> = {
  tecnicos: { activo: "account-group", inactivo: "account-group-outline" },
  rutas: { activo: "map-marker-path", inactivo: "map-marker-path" },
  servicios: { activo: "clipboard-text", inactivo: "clipboard-text-outline" },
  perfil: { activo: "account-circle", inactivo: "account-circle-outline" },
};

export default function AppLayout() {
  const [admin, setAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    esAdmin()
      .then(setAdmin)
      .catch(() => setAdmin(false));
  }, []);

  // Wait to know the profile: a technician's tracking prompts must never flash for an admin.
  if (admin === null) return null;

  return (
    <>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.onSurface,
          headerShadowVisible: false,
        }}
        tabBar={({ state, descriptors, emitter, navigateToTab, insets }) => {
          // The custom bar ignores href: null, so the tabs of the other profile are dropped here.
          const ocultas = admin ? [] : ["tecnicos"];
          const visibles = state.routes.filter((route) => !ocultas.includes(route.name));
          const enfocada = visibles.findIndex(
            (route) => route.key === state.routes[state.index].key,
          );
          return (
            <BottomNavigation.Bar
              navigationState={{
                ...state,
                routes: visibles,
                index: Math.max(enfocada, 0),
              }}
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
          );
        }}
      >
        <Tabs.Screen
          name="tecnicos"
          options={{
            title: "Técnicos",
            headerTitle: "Técnicos",
            href: admin ? undefined : null,
          }}
        />
        <Tabs.Screen
          name="rutas"
          options={{
            title: "Rutas",
            headerTitle: admin ? "Rutas" : "Mis rutas",
          }}
        />
        <Tabs.Screen name="servicios" options={{ title: "Servicios" }} />
        <Tabs.Screen name="perfil" options={{ title: "Perfil" }} />
      </Tabs>
      {/* Drafts live on the phone, not per user: an admin must not be nagged about a technician's. */}
      {admin ? null : <AvisoBorrador />}
      <EnviosPendientes />
      {admin ? null : <SeguimientoVisitas />}
    </>
  );
}

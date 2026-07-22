import { Ionicons } from "@expo/vector-icons";
import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
  DrawerItemList,
} from "@react-navigation/drawer";
import { Drawer } from "expo-router/drawer";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { logout } from "@/services/auth";

export default function AppLayout() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await logout();
    } catch (error) {
      console.log("Logout error", error);
    } finally {
      setIsLoggingOut(false);
      router.replace("/login");
    }
  }

  return (
    <Drawer
      drawerContent={(props) => <DrawerMenuContent {...props} />}
      screenOptions={{
        drawerActiveBackgroundColor: "#eef6ff",
        drawerActiveTintColor: "#0984e3",
        drawerInactiveTintColor: "#617089",
        drawerStyle: {
          backgroundColor: "#ffffff",
          width: 280,
        },
        headerStyle: { backgroundColor: "#ffffff" },
        headerTintColor: "#172033",
        headerRight: () => (
          <Pressable
            accessibilityLabel="Cerrar sesion"
            accessibilityRole="button"
            disabled={isLoggingOut}
            hitSlop={12}
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && styles.pressed,
              isLoggingOut && styles.disabled,
            ]}
          >
            <Ionicons color="#172033" name="log-out-outline" size={24} />
          </Pressable>
        ),
      }}
    >
      <Drawer.Screen
        name="servicios"
        options={{
          title: "Servicios",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="clipboard-outline" size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="rutas"
        options={{
          title: "Rutas",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="map-outline" size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="inventario"
        options={{
          title: "Inventario",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="cube-outline" size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="reportes"
        options={{
          title: "Reportes",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="document-text-outline" size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="pagos"
        options={{
          title: "Pagos",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="card-outline" size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="perfil"
        options={{
          title: "Perfil",
          drawerIcon: ({ color, size }) => (
            <Ionicons color={color} name="person-circle-outline" size={size} />
          ),
        }}
      />
    </Drawer>
  );
}

function DrawerMenuContent(props: DrawerContentComponentProps) {
  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={styles.drawerContent}
    >
      <View style={styles.drawerHeader}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons color="#ffffff" name="snow-outline" size={22} />
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={styles.brandTitle}>Purifreze</Text>
            <Text style={styles.brandSubtitle}>Panel tecnico</Text>
          </View>
        </View>

        <View style={styles.drawerStatus}>
          <Ionicons color="#0984e3" name="briefcase-outline" size={15} />
          <Text style={styles.drawerStatusText}>Servicios en ruta</Text>
        </View>
      </View>

      <View style={styles.drawerItems}>
        <DrawerItemList {...props} />
      </View>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  drawerContent: {
    flexGrow: 1,
    paddingTop: 0,
  },
  drawerHeader: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    backgroundColor: "#f5f8fc",
    borderBottomWidth: 1,
    borderBottomColor: "#d8e2ee",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  brandMark: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0984e3",
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  brandTitle: {
    color: "#172033",
    fontSize: 20,
    fontWeight: "900",
  },
  brandSubtitle: {
    marginTop: 2,
    color: "#617089",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  drawerStatus: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: "#eef6ff",
  },
  drawerStatusText: {
    color: "#0984e3",
    fontSize: 12,
    fontWeight: "900",
  },
  drawerItems: {
    paddingTop: 10,
  },
  logoutButton: {
    marginRight: 16,
    padding: 4,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.45,
  },
});

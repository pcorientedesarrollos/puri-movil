import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Card, Screen, colors, radius, spacing } from "@/design-system";
import { getSesionInfo, logout, SesionInfo } from "@/services/auth";

function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function roleLabel(info: SesionInfo) {
  if (info.isAdmin) return "Administrador";
  if (info.tipoUsuario === "INTERNO") return "Tecnico interno";
  if (info.tipoUsuario === "EXTERNO") return "Tecnico externo";
  return info.tipoUsuario ?? "Tecnico";
}

export default function PerfilScreen() {
  const [info, setInfo] = useState<SesionInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    (async () => {
      const data = await getSesionInfo();
      setInfo(data);
      setIsLoading(false);
    })();
  }, []);

  const handleLogout = useCallback(async () => {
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
  }, [isLoggingOut]);

  if (isLoading) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const nombre = info?.usuario ?? "Sin sesion";

  return (
    <Screen>
      <Card style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(info?.usuario)}</Text>
        </View>
        <Text style={styles.name}>{nombre}</Text>
        {info ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{roleLabel(info)}</Text>
          </View>
        ) : null}
      </Card>

      <Pressable
        disabled={isLoggingOut}
        onPress={handleLogout}
        style={({ pressed }) => [
          styles.logoutBtn,
          pressed && styles.pressed,
          isLoggingOut && styles.disabled,
        ]}
      >
        <Ionicons name="log-out-outline" size={20} color={colors.dangerText} />
        <Text style={styles.logoutText}>Cerrar sesion</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerCard: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.white,
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: 1,
  },
  name: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  rolePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceMuted,
  },
  roleText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.dangerBg,
  },
  logoutText: {
    color: colors.dangerText,
    fontWeight: "800",
    fontSize: 15,
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.5,
  },
});

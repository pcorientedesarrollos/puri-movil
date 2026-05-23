import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Card, Screen, colors, spacing } from "@/design-system";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "No encontrado" }} />
      <Screen scroll={false}>
        <View style={styles.container}>
          <Card>
            <Text style={styles.title}>Pantalla no encontrada</Text>
            <Text style={styles.subtitle}>
              La ruta que intentaste abrir no existe en Purifreze Movil.
            </Text>
            <Link href="/" style={styles.button}>
              Volver al inicio
            </Link>
          </Card>
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "900",
  },
  subtitle: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  button: {
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: colors.primary,
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
    paddingVertical: 14,
    textAlign: "center",
  },
});

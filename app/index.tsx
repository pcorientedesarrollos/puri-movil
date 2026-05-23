import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Button, Card, Screen, colors, spacing } from "@/design-system";

export default function WelcomeScreen() {
  return (
    <Screen scroll={false}>
      <View style={styles.hero}>
        <View style={styles.mark}>
          <Text style={styles.markText}>P</Text>
        </View>
        <Text style={styles.kicker}>Purifreze ERP Movil</Text>
        <Text style={styles.title}>Operacion tecnica en campo</Text>
        <Text style={styles.subtitle}>
          Consulta servicios, rutas, inventario, reportes y pagos con la misma
          identidad visual del ERP.
        </Text>
      </View>

      <Card>
        <Text style={styles.cardTitle}>Sistema listo para crecer</Text>
        <Text style={styles.cardText}>
          Esta base usa los colores oficiales de Purifreze y componentes
          reutilizables para mantener consistencia entre pantallas.
        </Text>
        <Button label="Iniciar sesion" onPress={() => router.push("/login")} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    justifyContent: "center",
  },
  mark: {
    alignItems: "center",
    justifyContent: "center",
    width: 72,
    height: 72,
    marginBottom: spacing.xl,
    borderRadius: 20,
    backgroundColor: colors.primary,
  },
  markText: {
    color: colors.white,
    fontSize: 34,
    fontWeight: "900",
  },
  kicker: {
    marginBottom: spacing.sm,
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 40,
    fontWeight: "900",
    lineHeight: 45,
  },
  subtitle: {
    marginTop: spacing.md,
    color: colors.textMuted,
    fontSize: 17,
    lineHeight: 25,
  },
  cardTitle: {
    marginBottom: spacing.sm,
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
  },
  cardText: {
    marginBottom: spacing.lg,
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
});

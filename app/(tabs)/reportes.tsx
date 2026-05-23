import { StyleSheet, Text } from "react-native";

import { Badge, Card, Screen, colors, spacing } from "@/design-system";

export default function ReportsScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Reportes</Text>
      <Card>
        <Badge label="Borrador" />
        <Text style={styles.cardTitle}>Reporte de servicio</Text>
        <Text style={styles.cardText}>Captura evidencias, notas y firma del cliente.</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
  },
  cardTitle: {
    marginTop: spacing.md,
    color: colors.text,
    fontSize: 19,
    fontWeight: "900",
  },
  cardText: {
    marginTop: spacing.xs,
    color: colors.textMuted,
    fontSize: 15,
  },
});

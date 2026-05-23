import { StyleSheet, Text } from "react-native";

import { Badge, Card, Screen, colors, spacing } from "@/design-system";

export default function InventoryScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Inventario</Text>
      <Card>
        <Badge label="Disponible" tone="success" />
        <Text style={styles.cardTitle}>Refacciones asignadas</Text>
        <Text style={styles.cardText}>Filtros: 8 unidades</Text>
        <Text style={styles.cardText}>Sensores: 3 unidades</Text>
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

import { StyleSheet, Text } from "react-native";

import { Badge, Card, Screen, colors, spacing } from "@/design-system";

export default function RoutesScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Rutas</Text>
      <Card>
        <Badge label="Ruta activa" tone="success" />
        <Text style={styles.cardTitle}>Ruta Monterrey Centro</Text>
        <Text style={styles.cardText}>4 paradas programadas</Text>
        <Text style={styles.cardText}>Distancia estimada: 28 km</Text>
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

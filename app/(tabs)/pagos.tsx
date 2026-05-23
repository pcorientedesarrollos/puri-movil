import { StyleSheet, Text } from "react-native";

import { Badge, Card, Screen, colors, spacing } from "@/design-system";

export default function PaymentsScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Pagos</Text>
      <Card>
        <Badge label="Por cobrar" tone="warning" />
        <Text style={styles.cardTitle}>Saldo pendiente</Text>
        <Text style={styles.amount}>$2,450.00</Text>
        <Text style={styles.cardText}>Cliente: Sucursal Centro</Text>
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
  amount: {
    marginTop: spacing.sm,
    color: colors.primary,
    fontSize: 34,
    fontWeight: "900",
  },
  cardText: {
    marginTop: spacing.xs,
    color: colors.textMuted,
    fontSize: 15,
  },
});

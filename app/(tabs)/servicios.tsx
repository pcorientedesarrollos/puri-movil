import { StyleSheet, Text, View } from "react-native";

import { Badge, Card, Screen, colors, spacing } from "@/design-system";

export default function ServicesScreen() {
  return (
    <Screen>
      <View>
        <Text style={styles.kicker}>Hoy</Text>
        <Text style={styles.title}>Servicios por realizar</Text>
        <Text style={styles.subtitle}>Resumen de trabajo asignado al tecnico.</Text>
      </View>

      <Card>
        <Badge label="Pendiente" tone="warning" />
        <Text style={styles.cardTitle}>Mantenimiento preventivo</Text>
        <Text style={styles.cardText}>Cliente: Planta Norte</Text>
        <Text style={styles.cardText}>Horario: 10:30 AM</Text>
      </Card>

      <Card>
        <Badge label="En ruta" />
        <Text style={styles.cardTitle}>Revision de congelador</Text>
        <Text style={styles.cardText}>Cliente: Sucursal Centro</Text>
        <Text style={styles.cardText}>Horario: 1:00 PM</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    marginTop: spacing.sm,
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
  },
  subtitle: {
    marginTop: spacing.sm,
    color: colors.textMuted,
    fontSize: 16,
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

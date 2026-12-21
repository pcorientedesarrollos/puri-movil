import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button, Dialog, Divider, Portal, Text, TouchableRipple, useTheme } from "react-native-paper";

import { serviciosConBorrador, type ServicioConBorrador } from "@/services/borrador";
import { fechaLarga, tipoServicioTexto } from "@/services/rutas";

// Once per app launch: returning to the tabs from the report must not ask again.
let revisado = false;

/** Takes the technician back to a report that was closed before being sent. */
export function AvisoBorrador() {
  const [pendientes, setPendientes] = useState<ServicioConBorrador[]>(() => {
    if (revisado) return [];
    revisado = true;
    return serviciosConBorrador();
  });

  function abrir(idServicio: string) {
    setPendientes([]);
    router.push(`/servicio/${idServicio}/reporte`);
  }

  const uno = pendientes.length === 1;

  return (
    <Portal>
      <Dialog onDismiss={() => setPendientes([])} visible={pendientes.length > 0}>
        <Dialog.Title>
          {uno ? "Tienes un reporte sin terminar" : `Tienes ${pendientes.length} reportes sin terminar`}
        </Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          <ScrollView>
            {pendientes.map((p, i) => (
              <Pendiente
                key={p.idServicio}
                onPress={uno ? undefined : () => abrir(p.idServicio)}
                separador={i > 0}
                servicio={p}
              />
            ))}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={() => setPendientes([])}>Después</Button>
          {uno ? (
            <Button mode="contained" onPress={() => abrir(pendientes[0].idServicio)}>
              Continuar
            </Button>
          ) : null}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function Pendiente({
  servicio,
  separador,
  onPress,
}: {
  servicio: ServicioConBorrador;
  separador: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const { resumen } = servicio;
  const detalle = resumen
    ? [tipoServicioTexto(resumen.tipoServicio), resumen.fechaServicio ? fechaLarga(resumen.fechaServicio.slice(0, 10)) : null]
        .filter(Boolean)
        .join(" · ")
    : null;
  return (
    <>
      {separador ? <Divider /> : null}
      <TouchableRipple disabled={!onPress} onPress={onPress} style={styles.fila}>
        <View>
          <Text variant="titleMedium">{resumen?.cliente ?? `Servicio #${servicio.idServicio}`}</Text>
          {detalle ? (
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
              {detalle}
            </Text>
          ) : null}
        </View>
      </TouchableRipple>
    </>
  );
}

const styles = StyleSheet.create({
  area: {
    maxHeight: 320,
    paddingHorizontal: 0,
  },
  fila: {
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
});

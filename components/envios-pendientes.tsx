import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { Button, Dialog, Portal, Snackbar, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { alCambiarEnvios, enviarPendientes, enviosPendientes } from "@/services/envios";

const REINTENTO_MS = 30_000;
// Clears the bottom navigation bar.
const ALTO_BARRA_INFERIOR = 88;

/**
 * Sends the reports finished without signal as soon as the server answers again, and tells the
 * technician about the ones it refused so they can be corrected.
 */
export function EnviosPendientes() {
  const insets = useSafeAreaInsets();
  const [envios, setEnvios] = useState(enviosPendientes);
  const [descartados, setDescartados] = useState<string[]>([]);

  useEffect(() => {
    const quitar = alCambiarEnvios(() => setEnvios(enviosPendientes()));
    enviarPendientes();
    const reintento = setInterval(() => {
      if (enviosPendientes().some((e) => e.rechazo === null)) enviarPendientes();
    }, REINTENTO_MS);
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") enviarPendientes();
    });
    return () => {
      quitar();
      clearInterval(reintento);
      suscripcion.remove();
    };
  }, []);

  const enEspera = envios.filter((e) => e.rechazo === null).length;
  const rechazado = envios.find((e) => e.rechazo !== null && !descartados.includes(e.idServicio)) ?? null;

  function corregir() {
    if (!rechazado) return;
    setDescartados((d) => [...d, rechazado.idServicio]);
    router.push(`/servicio/${rechazado.idServicio}/reporte`);
  }

  return (
    <>
      <Snackbar
        action={{ label: "Reintentar", onPress: () => enviarPendientes() }}
        duration={Number.POSITIVE_INFINITY}
        onDismiss={() => undefined}
        visible={enEspera > 0}
        wrapperStyle={{ bottom: insets.bottom + ALTO_BARRA_INFERIOR }}
      >
        {enEspera === 1 ? "1 reporte pendiente de envío" : `${enEspera} reportes pendientes de envío`}
      </Snackbar>
      <Portal>
        <Dialog dismissable={false} visible={rechazado !== null}>
          <Dialog.Title>No se pudo enviar el reporte</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyLarge">{rechazado?.cliente}</Text>
            <Text variant="bodyMedium">{rechazado?.rechazo}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => rechazado && setDescartados((d) => [...d, rechazado.idServicio])}>
              Más tarde
            </Button>
            <Button mode="contained" onPress={corregir}>
              Corregir
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

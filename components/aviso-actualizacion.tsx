import * as Updates from "expo-updates";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { Snackbar } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Clears the bottom navigation bar and the report's action bar.
const ALTO_BARRA_INFERIOR = 88;

function buscarYDescargar() {
  if (__DEV__ || !Updates.isEnabled) return;
  Updates.checkForUpdateAsync()
    .then((resultado) => (resultado.isAvailable ? Updates.fetchUpdateAsync() : null))
    .catch(() => undefined);
}

/**
 * The launch check alone applies a new version only on the next cold start; this also checks when
 * the app returns to the foreground and lets the technician apply it with one tap. It never reloads
 * on its own so a report in progress is not lost.
 */
export function AvisoActualizacion() {
  const { isUpdatePending } = Updates.useUpdates();
  const insets = useSafeAreaInsets();
  const [descartado, setDescartado] = useState(false);

  useEffect(() => {
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") {
        setDescartado(false);
        buscarYDescargar();
      }
    });
    return () => suscripcion.remove();
  }, []);

  return (
    <Snackbar
      action={{ label: "Actualizar", onPress: () => Updates.reloadAsync() }}
      duration={Number.POSITIVE_INFINITY}
      onDismiss={() => setDescartado(true)}
      visible={isUpdatePending && !descartado}
      wrapperStyle={{ bottom: insets.bottom + ALTO_BARRA_INFERIOR }}
    >
      Hay una versión nueva de la app
    </Snackbar>
  );
}

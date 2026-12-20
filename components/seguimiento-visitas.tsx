import { useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { Button, Dialog, Portal, Text } from "react-native-paper";

import { alCambiarEnvios } from "@/services/envios";
import {
  Bloqueo,
  encenderUbicacion,
  pedirPermisos,
  revisarBloqueo,
  sincronizarSeguimiento,
} from "@/services/seguimiento";

/** The permission can be taken away from Settings at any moment. */
const REVISION_PERMISO_MS = 60_000;
/** Today's services can change while the app is open (the office confirms one). */
const REVISION_SERVICIOS_MS = 5 * 60_000;

/**
 * Tracking is mandatory: without location "all the time", or with location turned off, the app
 * stays blocked behind a dialog that can't be dismissed.
 */
export function SeguimientoVisitas() {
  const [bloqueo, setBloqueo] = useState<Bloqueo | null>(null);

  useEffect(() => {
    const revisarPermiso = () => {
      revisarBloqueo()
        .then(setBloqueo)
        .catch(() => undefined);
    };
    const sincronizar = () => {
      sincronizarSeguimiento().catch(() => undefined);
    };
    const revisarTodo = () => {
      revisarPermiso();
      sincronizar();
    };

    revisarTodo();
    const permiso = setInterval(revisarPermiso, REVISION_PERMISO_MS);
    const servicios = setInterval(sincronizar, REVISION_SERVICIOS_MS);
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") revisarTodo();
    });
    // A report finished or sent changes whether anything is left to do today.
    const quitar = alCambiarEnvios(sincronizar);
    return () => {
      clearInterval(permiso);
      clearInterval(servicios);
      suscripcion.remove();
      quitar();
    };
  }, []);

  async function resolver() {
    if (bloqueo === "ubicacion-apagada") {
      await encenderUbicacion().catch(() => undefined);
    } else {
      const concedido = await pedirPermisos().catch(() => false);
      // Android stops showing its dialog after two refusals; only Settings is left.
      if (!concedido) await Linking.openSettings().catch(() => undefined);
    }
    const restante = await revisarBloqueo().catch(() => bloqueo);
    setBloqueo(restante);
    if (restante === null) sincronizarSeguimiento().catch(() => undefined);
  }

  return (
    <Portal>
      <Dialog dismissable={false} dismissableBackButton={false} visible={bloqueo === "falta-permiso"}>
        <Dialog.Title>Permitir acceso a la ubicación</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">
            Purifreze usa tu ubicación para registrar tu llegada y salida de los clientes, incluso cuando la app está
            cerrada o no se está usando.
          </Text>
          <Text style={{ marginTop: 12 }} variant="bodyMedium">
            En la siguiente pantalla, elige &quot;Permitir todo el tiempo&quot;.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button mode="contained" onPress={resolver}>
            Continuar
          </Button>
        </Dialog.Actions>
      </Dialog>
      <Dialog dismissable={false} dismissableBackButton={false} visible={bloqueo === "ubicacion-apagada"}>
        <Dialog.Title>Ubicación desactivada</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">Activa la ubicación del teléfono para continuar.</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button mode="contained" onPress={resolver}>
            Activar
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

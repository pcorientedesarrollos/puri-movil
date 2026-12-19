import { router } from "expo-router";
import { useState } from "react";
import { Button, Dialog, Portal, Text } from "react-native-paper";

import { servicioConBorrador } from "@/services/borrador";

// Once per app launch: returning to the tabs from the report must not ask again.
let revisado = false;

/** Takes the technician back to a report that was closed before being sent. */
export function AvisoBorrador() {
  const [idServicio, setIdServicio] = useState(() => {
    if (revisado) return null;
    revisado = true;
    return servicioConBorrador();
  });

  function continuar() {
    const id = idServicio;
    setIdServicio(null);
    router.push(`/servicio/${id}/reporte`);
  }

  return (
    <Portal>
      <Dialog dismissable={false} visible={idServicio !== null}>
        <Dialog.Content>
          <Text variant="titleMedium">Tienes un reporte sin terminar</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button mode="contained" onPress={continuar}>
            Continuar
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

import { useFocusEffect, useNavigation } from "expo-router";
import { useCallback } from "react";

import { getNombreTecnicoVisto } from "@/services/auth";

/** For an admin, the header says whose data the screen shows: "Rutas · Manuel". */
export function useTituloDelTecnico(base: string) {
  const navigation = useNavigation();

  useFocusEffect(
    useCallback(() => {
      getNombreTecnicoVisto()
        .then((nombre) => navigation.setOptions({ headerTitle: nombre ? `${base} · ${nombre}` : undefined }))
        .catch(() => undefined);
    }, [base, navigation])
  );
}

import { StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";

export type PiezaTrabajada = {
  clave: string;
  nombre: string;
  cantidad: number | null;
  cambio?: boolean;
  limpieza?: boolean;
  verificacion?: boolean;
  retirar?: boolean;
  nueva?: boolean;
};

export type EquipoTrabajado = {
  idEquipoSerie: number;
  nombre: string;
  serie: string;
  /** Its place in the contract, on the screens that number the units. */
  numero?: number;
  piezas: PiezaTrabajada[];
};

export const VERDE = { color: "#1B6D2F", fondo: "#D4F0DA" };

export function EquipoCabecera({ numero, nombre, serie }: { numero?: number; nombre: string; serie: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.equipoNombre}>
      <Text variant="titleSmall">{numero ? `${numero}. ${nombre}` : nombre}</Text>
      {serie ? (
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
          {`Serie ${serie}`}
        </Text>
      ) : null}
    </View>
  );
}

/** A colored tag that says what was done, so it reads before the part's name. */
export function Etiqueta({ texto, color, fondo }: { texto: string; color: string; fondo: string }) {
  return (
    <View style={[styles.etiqueta, { backgroundColor: fondo }]}>
      <Text style={{ color }} variant="labelMedium">
        {texto}
      </Text>
    </View>
  );
}

/** Each unit in its own box, with what was done to each of its parts. */
export function EquiposTrabajados({ equipos }: { equipos: EquipoTrabajado[] }) {
  const { colors } = useTheme();
  const acciones = [
    { clave: "cambio", texto: "Cambio", color: colors.onPrimaryContainer, fondo: colors.primaryContainer },
    { clave: "limpieza", texto: "Limpieza", color: "#00504F", fondo: "#CDEBEA" },
    {
      clave: "verificacion",
      texto: "Verificación",
      color: colors.onTertiaryContainer,
      fondo: colors.tertiaryContainer,
    },
    { clave: "retirar", texto: "Desinstalada", color: colors.onErrorContainer, fondo: colors.errorContainer },
    { clave: "nueva", texto: "Nueva", ...VERDE },
  ] as const;
  const conTrabajo = equipos.filter((e) => e.piezas.length > 0);

  if (conTrabajo.length === 0) return <Text variant="bodyLarge">Ninguna</Text>;
  return (
    <View style={styles.grupos}>
      {conTrabajo.map((equipo) => (
        <View key={equipo.idEquipoSerie} style={[styles.equipoCaja, { borderColor: colors.outlineVariant }]}>
          <View style={styles.equipoCabecera}>
            <EquipoCabecera nombre={equipo.nombre} numero={equipo.numero} serie={equipo.serie} />
          </View>
          <Divider />
          <View style={styles.partes}>
            {equipo.piezas.map((p) => (
              <View key={p.clave} style={styles.parte}>
                <View style={styles.etiquetas}>
                  {acciones
                    .filter((a) => p[a.clave])
                    .map((a) => (
                      <Etiqueta color={a.color} fondo={a.fondo} key={a.clave} texto={a.texto} />
                    ))}
                </View>
                <Text style={styles.parteNombre} variant="bodyMedium">
                  {(p.cambio || p.nueva) && p.cantidad !== null ? `${p.cantidad}× ${p.nombre}` : p.nombre}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function ResumenInsumos({
  insumos,
}: {
  insumos: { idRefaccion: number; nombre: string; cantidad: number }[];
}) {
  const { colors } = useTheme();
  if (insumos.length === 0) return <Text variant="bodyLarge">Ninguno</Text>;
  return (
    <View style={styles.partes}>
      {insumos.map((i) => (
        <View key={i.idRefaccion} style={styles.insumo}>
          <View style={[styles.insumoCantidad, { backgroundColor: colors.surfaceVariant }]}>
            <Text variant="titleSmall">{`${i.cantidad}×`}</Text>
          </View>
          <Text style={styles.parteNombre} variant="bodyMedium">
            {i.nombre}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Free text set apart on a tinted block, with an optional caption when there are several. */
export function Nota({ titulo, children }: { titulo?: string; children: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.nota}>
      {titulo ? (
        <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
          {titulo}
        </Text>
      ) : null}
      <View style={[styles.notaTexto, { backgroundColor: colors.elevation.level1 }]}>
        <Text variant="bodyMedium">{children}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grupos: {
    gap: 12,
  },
  equipoCaja: {
    borderWidth: 1,
    borderRadius: 12,
  },
  equipoCabecera: {
    padding: 12,
  },
  equipoNombre: {
    gap: 2,
  },
  partes: {
    gap: 10,
    padding: 12,
  },
  parte: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  etiquetas: {
    gap: 4,
  },
  etiqueta: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  parteNombre: {
    flex: 1,
  },
  insumo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  insumoCantidad: {
    minWidth: 44,
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  nota: {
    gap: 6,
  },
  notaTexto: {
    borderRadius: 10,
    padding: 12,
  },
});

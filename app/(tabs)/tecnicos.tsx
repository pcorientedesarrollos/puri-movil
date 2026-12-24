import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Card, Divider, Text, useTheme } from "react-native-paper";

import { estadoDe } from "@/constants/estados";
import { elegirTecnico, getTecnicosParaAdmin, TecnicoResumen } from "@/services/auth";
import { fechaLarga, hoyKey, tipoServicioTexto } from "@/services/rutas";
import { getServiciosDeHoyPorTecnico, ServicioResumen } from "@/services/servicios";

/** Admin home: one card per technician with today's services; opening one shows all of that technician's services. */
export default function TecnicosScreen() {
  const { colors } = useTheme();
  const [tecnicos, setTecnicos] = useState<TecnicoResumen[] | null>(null);
  /** undefined while loading; null when it failed, which must not read as "no services". */
  const [deHoy, setDeHoy] = useState<Map<number, ServicioResumen[]> | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);

  const cargar = useCallback(
    () =>
      Promise.all([
        getTecnicosParaAdmin()
          .then((data) => {
            setTecnicos(data);
            setError(null);
          })
          .catch(() => setError("No se pudieron cargar los técnicos.")),
        getServiciosDeHoyPorTecnico()
          .then(setDeHoy)
          .catch(() => setDeHoy(null)),
      ]),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar]),
  );

  function recargar() {
    setRecargando(true);
    cargar().finally(() => setRecargando(false));
  }

  async function abrir(tecnico: TecnicoResumen) {
    await elegirTecnico(tecnico);
    router.navigate("/servicios");
  }

  if (tecnicos === null && !error) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator />
      </View>
    );
  }

  if (tecnicos === null) {
    return (
      <View style={styles.centro}>
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
          {error}
        </Text>
        <Button mode="contained-tonal" onPress={recargar} style={styles.reintentar}>
          Reintentar
        </Button>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      style={{ backgroundColor: colors.background }}
    >
      <Text style={[styles.dia, { color: colors.primary }]} variant="labelLarge">
        Hoy · {fechaLarga(hoyKey())}
      </Text>
      {tecnicos.map((tecnico) => {
        const servicios = deHoy?.get(tecnico.idTecnico) ?? [];
        return (
          <Card key={tecnico.idTecnico} mode="elevated" onPress={() => abrir(tecnico)}>
            <View style={styles.encabezado}>
              <MaterialCommunityIcons color={colors.primary} name="account-circle" size={40} />
              <View style={styles.texto}>
                <Text numberOfLines={2} variant="titleMedium">
                  {tecnico.nombreTecnico}
                </Text>
                <Text style={{ color: deHoy === null ? colors.error : colors.onSurfaceVariant }} variant="bodyMedium">
                  {deHoy === undefined
                    ? "Cargando servicios…"
                    : deHoy === null
                      ? "No se pudieron cargar los servicios de hoy"
                      : resumenDelDia(servicios)}
                </Text>
              </View>
              <MaterialCommunityIcons color={colors.onSurfaceVariant} name="chevron-right" size={22} />
            </View>
            {servicios.length > 0 ? (
              // Card passes props to its direct children, which a fragment rejects.
              <View>
                <Divider />
                <View style={styles.servicios}>
                  {servicios.map((servicio) => (
                    <FilaServicio key={servicio.idServicioEquipo} servicio={servicio} />
                  ))}
                </View>
              </View>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}

function resumenDelDia(servicios: ServicioResumen[]) {
  if (servicios.length === 0) return "Sin servicios hoy";
  const realizados = servicios.filter((s) => s.status === "REALIZADO").length;
  return `${realizados} de ${servicios.length} ${servicios.length === 1 ? "realizado" : "realizados"}`;
}

function FilaServicio({ servicio }: { servicio: ServicioResumen }) {
  const { colors } = useTheme();
  const estado = estadoDe(servicio.status);
  return (
    <View style={styles.fila}>
      <Text style={styles.hora} variant="titleSmall">
        {servicio.hora ? servicio.hora.slice(0, 5) : "--:--"}
      </Text>
      <View style={styles.texto}>
        <Text numberOfLines={1} variant="titleSmall">
          {servicio.cliente}
        </Text>
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
          {tipoServicioTexto(servicio.tipoServicio)}
          {"  ·  "}
          <Text style={{ color: estado.color }}>{estado.nombre}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  reintentar: { marginTop: 16 },
  contenido: { padding: 16, paddingBottom: 32, gap: 12 },
  dia: { marginLeft: 4 },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  texto: { flex: 1, minWidth: 0 },
  servicios: { gap: 12, padding: 16 },
  fila: { flexDirection: "row", gap: 12 },
  hora: { fontVariant: ["tabular-nums"], minWidth: 48 },
});

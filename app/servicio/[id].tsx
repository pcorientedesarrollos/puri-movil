import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AxiosError } from "axios";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Divider,
  Surface,
  Text,
  useTheme,
} from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { estadoDe } from "@/constants/estados";
import { fechaLarga, tipoServicioTexto } from "@/services/rutas";
import { Antiguedad, getOrden, OrdenServicio } from "@/services/servicios";

type ApiErrorResponse = { message?: string };

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function aNumero(valor?: string): number | null {
  if (!valor) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** "hace 1 año 3 meses · mar 2025" */
function haceCuanto(antiguedad: Antiguedad | null) {
  if (!antiguedad) return "sin registro";
  const { meses, dias, fecha } = antiguedad;
  let tiempo: string;
  if (meses >= 12) {
    const anios = Math.floor(meses / 12);
    const resto = meses % 12;
    tiempo = plural(anios, "año", "años") + (resto > 0 ? ` ${plural(resto, "mes", "meses")}` : "");
  } else if (meses > 0) {
    tiempo = plural(meses, "mes", "meses");
  } else {
    tiempo = plural(dias, "día", "días");
  }
  if (!fecha) return `hace ${tiempo}`;
  const [anio, mes] = fecha.split("-").map(Number);
  return `hace ${tiempo} · ${MESES_CORTOS[mes - 1]} ${anio}`;
}

function comoLlegar(direccion: string | null, lat: number | null, lng: number | null) {
  const destino = lat !== null && lng !== null ? `${lat},${lng}` : direccion;
  if (!destino) return;
  Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destino)}`
  );
}

export default function ServicioDetalleScreen() {
  const { id, lat, lng } = useLocalSearchParams<{ id: string; lat?: string; lng?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [orden, setOrden] = useState<OrdenServicio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  /** Units (by position) showing every part, not just the Status global ones. */
  const [desplegados, setDesplegados] = useState<number[]>([]);

  const cargar = useCallback(
    () =>
      getOrden(id)
        .then((data) => {
          setOrden(data);
          setError(null);
        })
        .catch((err: AxiosError<ApiErrorResponse>) =>
          setError(err.response?.data?.message ?? "No se pudo cargar el servicio.")
        ),
    [id]
  );

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  function recargar() {
    setRecargando(true);
    cargar().finally(() => setRecargando(false));
  }

  const titulo = `Servicio #${id}`;

  if (!orden) {
    return (
      <View style={styles.centro}>
        <Stack.Screen options={{ title: titulo }} />
        {error ? (
          <>
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
              {error}
            </Text>
            <Button mode="contained-tonal" onPress={recargar} style={styles.reintentar}>
              Reintentar
            </Button>
          </>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const latitud = aNumero(lat);
  const longitud = aNumero(lng);
  const pendiente = orden.status === "CONFIRMADO";
  // The server only finalizes these types; uninstallations still need the ERP's workflow.
  const reportable = ["MANTENIMIENTO", "REPORTE_FALLA", "INSTALACION"].includes(
    String(orden.tipoServicio ?? "").toUpperCase()
  );
  const estado = estadoDe(orden.status);
  const telefono = orden.contacto?.telefono ?? null;
  const puedeLlegar = Boolean(orden.direccion) || (latitud !== null && longitud !== null);

  const avisos = [
    orden.motivoReprogramacion ? { titulo: "Visita anterior no exitosa", texto: orden.motivoReprogramacion } : null,
    orden.observacionesAntes ? { titulo: "Del servicio", texto: orden.observacionesAntes } : null,
    orden.contacto?.observacion ? { titulo: "Del contacto", texto: orden.contacto.observacion } : null,
  ].filter((aviso): aviso is { titulo: string; texto: string } => aviso !== null);

  const cuando = [
    tipoServicioTexto(orden.tipoServicio),
    orden.fechaServicio ? fechaLarga(orden.fechaServicio) : null,
    orden.hora ? orden.hora.slice(0, 5) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: titulo }} />
      <ScrollView
        contentContainerStyle={styles.contenido}
        refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      >
        <View style={styles.encabezado}>
          <Chip
            compact
            icon={pendiente ? "clock-outline" : "check"}
            style={[styles.estado, { backgroundColor: estado.fondo }]}
            textStyle={{ color: estado.color }}
          >
            {estado.nombre}
          </Chip>
          <Text variant="headlineSmall">{orden.cliente}</Text>
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
            {cuando}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
            Contrato {orden.idContrato}
            {orden.tipoContrato ? ` · ${orden.tipoContrato}` : ""}
          </Text>
        </View>

        {puedeLlegar ? (
          <View style={styles.accionesRapidas}>
            <Button
              contentStyle={styles.botonContenido}
              icon="navigation-variant"
              mode="contained-tonal"
              onPress={() => comoLlegar(orden.direccion, latitud, longitud)}
              style={styles.botonRapido}
            >
              Cómo llegar
            </Button>
          </View>
        ) : null}

        {avisos.length > 0 ? (
          <Card mode="contained" style={[styles.card, { backgroundColor: colors.tertiaryContainer }]}>
            <Card.Content style={styles.avisos}>
              {avisos.map((aviso) => (
                <View key={aviso.titulo}>
                  <Text style={{ color: colors.onTertiaryContainer }} variant="labelLarge">
                    {aviso.titulo}
                  </Text>
                  <Text style={{ color: colors.onTertiaryContainer }} variant="bodyMedium">
                    {aviso.texto}
                  </Text>
                </View>
              ))}
            </Card.Content>
          </Card>
        ) : null}

        {orden.contacto || orden.direccion ? (
          <Card mode="outlined" style={styles.card}>
            <Card.Content style={styles.bloques}>
              {orden.contacto ? (
                <Dato icono="account-outline" titulo="Contacto">
                  {orden.contacto.nombre}
                  {telefono ? `\n${telefono}` : ""}
                </Dato>
              ) : null}
              {orden.direccion ? (
                <Dato icono="map-marker-outline" titulo="Dirección">
                  {orden.direccion}
                </Dato>
              ) : null}
            </Card.Content>
          </Card>
        ) : null}

        <Text style={styles.seccion} variant="titleMedium">
          {orden.equipos.length === 1 ? "Equipo" : `Equipos (${orden.equipos.length})`}
        </Text>
        {orden.equipos.length === 0 ? (
          <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyMedium">
            Sin equipos asignados
          </Text>
        ) : null}
        {orden.equipos.map((equipo, index) => {
          // Older servers don't send `visible`: those parts count as Status global.
          const principales = equipo.refacciones.filter((r) => r.visible !== false);
          const resto = equipo.refacciones.filter((r) => r.visible === false);
          const desplegado = desplegados.includes(index);
          const mostradas = desplegado ? [...principales, ...resto] : principales;
          return (
            <Card key={`${equipo.noSerie}-${index}`} mode="outlined" style={styles.card}>
              <Card.Content>
                <Text variant="titleMedium">{equipo.nombreEquipo}</Text>
                <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                  {equipo.noSerie ? `Serie ${equipo.noSerie} · ` : ""}Instalado {haceCuanto(equipo.instalacion)}
                </Text>
              </Card.Content>
              {equipo.refacciones.length > 0 ? (
                <View>
                  <Divider style={styles.divisor} />
                  {mostradas.map((refaccion, j) => (
                    <View key={j} style={styles.renglon}>
                      <View style={styles.renglonTexto}>
                        <Text variant="bodyLarge">{refaccion.pieza}</Text>
                        <Text style={{ color: colors.error, fontWeight: "bold" }} variant="bodySmall">
                          Último cambio {haceCuanto(refaccion.ultimoCambio)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                        × {refaccion.cantidad ?? "—"}
                      </Text>
                    </View>
                  ))}
                  {resto.length > 0 ? (
                    <Button
                      icon={desplegado ? "chevron-up" : "chevron-down"}
                      onPress={() =>
                        setDesplegados((actual) =>
                          desplegado ? actual.filter((x) => x !== index) : [...actual, index]
                        )
                      }
                      style={styles.verMas}
                    >
                      {desplegado
                        ? "Ver menos"
                        : principales.length === 0
                          ? `Ver refacciones (${resto.length})`
                          : `Ver ${resto.length} más`}
                    </Button>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })}

        {orden.insumos.length > 0 ? (
          <View>
            <Text style={styles.seccion} variant="titleMedium">
              Insumos
            </Text>
            <Card mode="outlined" style={styles.card}>
              <View>
                {orden.insumos.map((insumo, index) => (
                  <View key={index}>
                    {index > 0 ? <Divider /> : null}
                    <View style={styles.renglon}>
                      <Text style={styles.renglonTexto} variant="bodyLarge">
                        {insumo.pieza}
                      </Text>
                      <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                        × {insumo.cantidad ?? "—"}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        ) : null}

        {!pendiente && orden.observacionesDespues ? (
          <View>
            <Text style={styles.seccion} variant="titleMedium">
              Observaciones del reporte
            </Text>
            <Card mode="outlined" style={styles.card}>
              <Card.Content>
                <Text variant="bodyMedium">{orden.observacionesDespues}</Text>
              </Card.Content>
            </Card>
          </View>
        ) : null}
      </ScrollView>

      {pendiente ? (
        <Surface elevation={2} style={[styles.barraAccion, { paddingBottom: insets.bottom + 12 }]}>
          {reportable ? (
            <Button
              contentStyle={styles.botonContenido}
              icon="clipboard-check-outline"
              mode="contained"
              onPress={() => router.push(`/servicio/${id}/reporte`)}
            >
              Hacer reporte
            </Button>
          ) : (
            <View style={styles.avisoOficina}>
              <MaterialCommunityIcons color={colors.onSurfaceVariant} name="office-building-outline" size={24} />
              <Text style={{ color: colors.onSurfaceVariant, flex: 1 }} variant="bodyLarge">
                Este servicio se registra en oficina
              </Text>
            </View>
          )}
        </Surface>
      ) : null}
    </View>
  );
}

function Dato({
  icono,
  titulo,
  children,
}: {
  icono: keyof typeof MaterialCommunityIcons.glyphMap;
  titulo: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.dato}>
      <MaterialCommunityIcons color={colors.onSurfaceVariant} name={icono} size={24} />
      <View style={styles.datoTexto}>
        <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
          {titulo}
        </Text>
        <Text variant="bodyLarge">{children}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  reintentar: {
    marginTop: 16,
  },
  avisoOficina: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
  },
  pantalla: {
    flex: 1,
  },
  contenido: {
    padding: 16,
    paddingBottom: 32,
  },
  encabezado: {
    gap: 4,
    marginBottom: 16,
  },
  estado: {
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  accionesRapidas: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  botonRapido: {
    flex: 1,
  },
  botonContenido: {
    height: 48,
  },
  card: {
    marginBottom: 12,
  },
  avisos: {
    gap: 12,
  },
  bloques: {
    gap: 16,
  },
  dato: {
    flexDirection: "row",
    gap: 16,
  },
  datoTexto: {
    flex: 1,
  },
  seccion: {
    marginTop: 12,
    marginBottom: 8,
    marginLeft: 4,
  },
  vacio: {
    marginLeft: 4,
    marginBottom: 12,
  },
  divisor: {
    marginTop: 16,
  },
  verMas: {
    alignSelf: "flex-start",
    marginHorizontal: 8,
    marginBottom: 8,
  },
  renglon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  renglonTexto: {
    flex: 1,
  },
  barraAccion: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AxiosError } from "axios";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  IconButton,
  Portal,
  Surface,
  Text,
  useTheme,
} from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { VerReporte } from "@/components/ver-reporte";
import { estadoDe } from "@/constants/estados";
import { tieneBorrador } from "@/services/borrador";
import { tipoServicioTexto } from "@/services/rutas";
import { Antiguedad, getOrden, OrdenServicio, pesos } from "@/services/servicios";

type ApiErrorResponse = { message?: string };

const NARANJA = "#e65100";
const FONDO_AVISO = "#ffe8cc";
const TEXTO_AVISO = "#5c2a00";

const COLOR_TIPO: Record<string, string> = {
  MANTENIMIENTO: "#0061a8",
  INSTALACION: "#248a3d",
  REPORTE_FALLA: "#c62828",
};

function colorTipo(tipo: string | null) {
  return (
    COLOR_TIPO[
      String(tipo ?? "")
        .trim()
        .toUpperCase()
    ] ?? "#6a1b9a"
  );
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function aNumero(valor?: string): number | null {
  if (!valor) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

function antiguedadTexto(antiguedad: Antiguedad | null) {
  if (!antiguedad) return { tiempo: "sin registro", fecha: null };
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
  if (!fecha) return { tiempo, fecha: null };
  const [anio, mes] = fecha.split("-").map(Number);
  return { tiempo, fecha: `${MESES_CORTOS[mes - 1]}/${anio}` };
}

function textoInstalacion(antiguedad: Antiguedad | null) {
  const { tiempo, fecha } = antiguedadTexto(antiguedad);
  return `Instalación: ${tiempo}${fecha ? `  ·  Fecha: ${fecha}` : ""}`;
}

function fechaCorta(fecha: string) {
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");
  return `${dia}/${MESES_CORTOS[Number(mes) - 1]}/${anio.slice(2)}`;
}

function capitalizar(texto: string) {
  const minusculas = texto.trim().toLowerCase();
  return minusculas.charAt(0).toUpperCase() + minusculas.slice(1);
}

function comoLlegar(direccion: string | null, lat: number | null, lng: number | null) {
  const destino = lat !== null && lng !== null ? `${lat},${lng}` : direccion;
  if (!destino) return;
  Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destino)}`,
  );
}

export default function ServicioDetalleScreen() {
  const { id, lat, lng } = useLocalSearchParams<{
    id: string;
    lat?: string;
    lng?: string;
  }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [orden, setOrden] = useState<OrdenServicio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  /** Units (by position) showing every part, not just the Status global ones. */
  const [desplegados, setDesplegados] = useState<number[]>([]);
  const [verObservaciones, setVerObservaciones] = useState(false);
  const [verVenta, setVerVenta] = useState(false);
  const [verReporte, setVerReporte] = useState(false);

  const cargar = useCallback(
    () =>
      getOrden(id)
        .then((data) => {
          setOrden(data);
          setError(null);
        })
        .catch((err: AxiosError<ApiErrorResponse>) =>
          setError(err.response?.data?.message ?? "No se pudo cargar el servicio."),
        ),
    [id],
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
  const realizado = orden.status === "REALIZADO";
  const porConfirmar = orden.status === "POR_CONFIRMAR";
  // The server only finalizes these types; uninstallations still need the ERP's workflow.
  const reportable = ["MANTENIMIENTO", "REPORTE_FALLA", "INSTALACION"].includes(
    String(orden.tipoServicio ?? "").toUpperCase(),
  );
  const estado = estadoDe(orden.status);
  const telefono = orden.contacto?.telefono ?? null;
  const puedeLlegar = Boolean(orden.direccion) || (latitud !== null && longitud !== null);

  const avisos = [
    orden.motivoReprogramacion
      ? {
          titulo: "Visita anterior no exitosa",
          texto: orden.motivoReprogramacion,
        }
      : null,
    orden.observacionesAntes ? { titulo: "Del servicio", texto: orden.observacionesAntes } : null,
    orden.contacto?.observacion ? { titulo: "Del contacto", texto: orden.contacto.observacion } : null,
  ].filter((aviso): aviso is { titulo: string; texto: string } => aviso !== null);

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
            icon={realizado ? "check" : "clock-outline"}
            style={[styles.estado, { backgroundColor: estado.fondo }]}
            textStyle={{ color: estado.color }}
          >
            {estado.nombre}
          </Chip>
          <Text variant="titleLarge">{orden.cliente}</Text>
          <View style={styles.resumen}>
            <View style={styles.resumenTexto}>
              <Text variant="bodyLarge">
                <Etiqueta>Contrato: </Etiqueta>
                {orden.idContrato}
                {orden.tipoContrato ? (
                  <>
                    <Etiqueta>{"  ·  "}Tipo: </Etiqueta>
                    {capitalizar(orden.tipoContrato)}
                  </>
                ) : null}
              </Text>
              <Text variant="bodyLarge">
                <Etiqueta>Servicio: </Etiqueta>
                <Text
                  style={{
                    color: colorTipo(orden.tipoServicio),
                    fontWeight: "bold",
                  }}
                >
                  {tipoServicioTexto(orden.tipoServicio)}
                </Text>
              </Text>
              <Text variant="bodyLarge">
                <Etiqueta>Fecha: </Etiqueta>
                {orden.fechaServicio ? fechaCorta(orden.fechaServicio) : "—"}
                <Etiqueta>{"  ·  "}Hora: </Etiqueta>
                {orden.hora ? orden.hora.slice(0, 5) : "—"}
              </Text>
            </View>
            {puedeLlegar ? (
              <IconButton
                accessibilityLabel="Cómo llegar"
                icon="map-marker"
                mode="contained"
                onPress={() => comoLlegar(orden.direccion, latitud, longitud)}
                size={28}
              />
            ) : null}
          </View>
        </View>

        {orden.venta ? (
          <Button compact icon="receipt-text-outline" onPress={() => setVerVenta(true)} style={styles.verVenta}>
            Ver venta
          </Button>
        ) : null}

        {avisos.length > 0 ? (
          <Card mode="contained" style={[styles.card, { backgroundColor: FONDO_AVISO }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: verObservaciones }}
              onPress={() => setVerObservaciones((actual) => !actual)}
              style={styles.avisosEncabezado}
            >
              <MaterialCommunityIcons color={NARANJA} name="alert-outline" size={22} />
              <Text style={[styles.avisosTitulo, { color: NARANJA }]} variant="titleMedium">
                Observaciones ({avisos.length})
              </Text>
              <MaterialCommunityIcons
                color={NARANJA}
                name={verObservaciones ? "chevron-up" : "chevron-down"}
                size={26}
              />
            </Pressable>
            {verObservaciones ? (
              <Card.Content style={styles.avisos}>
                {avisos.map((aviso) => (
                  <View key={aviso.titulo}>
                    <Text style={{ color: NARANJA }} variant="labelLarge">
                      {aviso.titulo}
                    </Text>
                    <Text style={{ color: TEXTO_AVISO }} variant="bodyMedium">
                      {aviso.texto}
                    </Text>
                  </View>
                ))}
              </Card.Content>
            ) : null}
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
          const instalacion = antiguedadTexto(equipo.instalacion);
          return (
            <Card key={`${equipo.noSerie}-${index}`} mode="outlined" style={styles.card}>
              <Card.Content>
                <Text variant="titleMedium">{equipo.nombreEquipo}</Text>
                {equipo.noSerie ? (
                  <Text variant="bodyMedium">
                    <Etiqueta>Serie: </Etiqueta>
                    {equipo.noSerie}
                  </Text>
                ) : null}
                <Text variant="bodyMedium">
                  <Etiqueta>Instalación: </Etiqueta>
                  {instalacion.tiempo}
                  {instalacion.fecha ? (
                    <>
                      <Etiqueta>{"  ·  "}Fecha: </Etiqueta>
                      {instalacion.fecha}
                    </>
                  ) : null}
                </Text>
              </Card.Content>
              {equipo.refacciones.length > 0 ? (
                <View>
                  <Divider style={styles.divisor} />
                  {mostradas.map((refaccion, j) => (
                    <View key={j} style={styles.renglon}>
                      <View style={styles.renglonTexto}>
                        <Text variant="bodyLarge">{refaccion.pieza}</Text>
                        <Text style={{ color: NARANJA, fontWeight: "bold" }} variant="bodySmall">
                          {textoInstalacion(refaccion.ultimoCambio)}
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
                          desplegado ? actual.filter((x) => x !== index) : [...actual, index],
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

        {orden.venta ? (
          <Portal>
            <Dialog onDismiss={() => setVerVenta(false)} visible={verVenta}>
              <Dialog.Title>Venta #{orden.venta.idVenta}</Dialog.Title>
              <Dialog.ScrollArea style={styles.ventaContenido}>
                <ScrollView>
                  {orden.venta.conceptos.map((c, index) => (
                    <View key={index}>
                      {index > 0 ? <Divider /> : null}
                      <View style={styles.renglon}>
                        <View style={styles.renglonTexto}>
                          <Text variant="bodyLarge">{c.nombre}</Text>
                          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                            {c.cantidad} × {pesos(c.precio)}
                          </Text>
                        </View>
                        <Text variant="bodyLarge">{pesos(c.total)}</Text>
                      </View>
                    </View>
                  ))}
                  <Divider />
                  {[
                    ["Subtotal", orden.venta.subtotal],
                    ["IVA", orden.venta.iva],
                    ["Total", orden.venta.total],
                  ].map(([etiqueta, monto]) => (
                    <View key={etiqueta} style={styles.renglon}>
                      <Text style={[styles.renglonTexto, { color: colors.onSurfaceVariant }]} variant="bodyMedium">
                        {etiqueta}
                      </Text>
                      <Text variant={etiqueta === "Total" ? "titleMedium" : "bodyLarge"}>{pesos(Number(monto))}</Text>
                    </View>
                  ))}
                </ScrollView>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={() => setVerVenta(false)}>Cerrar</Button>
              </Dialog.Actions>
            </Dialog>
          </Portal>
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

      {porConfirmar ? (
        <Surface elevation={2} style={[styles.barraAccion, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.avisoOficina}>
            <MaterialCommunityIcons color={estado.color} name="calendar-clock" size={24} />
            <Text style={{ color: colors.onSurfaceVariant, flex: 1 }} variant="bodyLarge">
              {orden.motivoReprogramacion ? "Reprogramado." : "Por confirmar."} Podrás hacer el reporte cuando oficina
              lo confirme.
            </Text>
          </View>
        </Surface>
      ) : null}
      {pendiente || (realizado && reportable) ? (
        <Surface elevation={2} style={[styles.barraAccion, { paddingBottom: insets.bottom + 12 }]}>
          {reportable ? (
            <View style={styles.botones}>
              {realizado ? (
                <Button
                  compact
                  contentStyle={styles.botonContenido}
                  icon="eye-outline"
                  mode="outlined"
                  onPress={() => setVerReporte(true)}
                  style={styles.boton}
                >
                  Ver reporte
                </Button>
              ) : null}
              <Button
                compact={realizado}
                contentStyle={styles.botonContenido}
                icon={realizado ? "pencil-outline" : "clipboard-check-outline"}
                mode={realizado ? "contained-tonal" : "contained"}
                onPress={() => router.push(`/servicio/${id}/reporte`)}
                style={styles.boton}
              >
                {realizado ? "Editar reporte" : tieneBorrador(String(id)) ? "Continuar reporte" : "Hacer reporte"}
              </Button>
            </View>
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
      {verReporte ? <VerReporte idServicio={id} onCerrar={() => setVerReporte(false)} /> : null}
    </View>
  );
}

function Etiqueta({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.onSurfaceVariant }}>{children}</Text>;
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
  verVenta: {
    alignSelf: "flex-start",
  },
  ventaContenido: {
    maxHeight: 420,
    paddingHorizontal: 0,
  },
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
    alignSelf: "flex-end",
    marginBottom: 8,
  },
  resumen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  resumenTexto: {
    flex: 1,
    gap: 2,
  },
  botones: {
    flexDirection: "row",
    gap: 8,
  },
  boton: {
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
    paddingBottom: 16,
  },
  avisosEncabezado: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  avisosTitulo: {
    flex: 1,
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

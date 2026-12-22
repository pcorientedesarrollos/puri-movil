import * as Application from "expo-application";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Avatar,
  Button,
  Divider,
  Searchbar,
  Text,
  useTheme,
} from "react-native-paper";

import { normalizar } from "@/components/reporte";
import { esAdmin, getSesionInfo, logout, SesionInfo } from "@/services/auth";
import { detenerSeguimiento } from "@/services/seguimiento";
import { getMiInventario, PiezaInventario } from "@/services/inventario";

const ABREVIATURAS: Record<string, string> = {
  PIEZA: "pz",
  METRO: "m",
  GRAMO: "g",
  MLT: "ml",
};
// An OTA changes the first number without touching the installed APK.
const VERSION = `Versión ${Constants.expoConfig?.version ?? "desconocida"} (APK ${Application.nativeApplicationVersion ?? "desconocido"})`;
const VARIOS = "VARIOS";
const POR_REVISAR = "Por revisar";

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function capitalizar(texto: string) {
  return texto.charAt(0) + texto.slice(1).toLowerCase();
}

function cantidadTexto(pieza: PiezaInventario) {
  const unidad = pieza.unidad ? ABREVIATURAS[pieza.unidad] ?? "" : "";
  return unidad ? `${pieza.cantidad} ${unidad}` : String(pieza.cantidad);
}

type Seccion = { titulo: string; data: PiezaInventario[] };

/** Groups by classification, largest first and "Varios" last; negative stock goes to its own section. */
function agrupar(piezas: PiezaInventario[]): Seccion[] {
  const grupos = new Map<string, PiezaInventario[]>();
  const negativas: PiezaInventario[] = [];
  for (const pieza of piezas) {
    if (pieza.cantidad < 0) {
      negativas.push(pieza);
      continue;
    }
    const lista = grupos.get(pieza.clasificacion) ?? [];
    lista.push(pieza);
    grupos.set(pieza.clasificacion, lista);
  }
  const secciones = [...grupos.entries()]
    .map(([titulo, data]) => ({ titulo, data }))
    .sort((a, b) => {
      if (a.titulo === VARIOS) return 1;
      if (b.titulo === VARIOS) return -1;
      return b.data.length - a.data.length;
    });
  if (negativas.length > 0) secciones.push({ titulo: POR_REVISAR, data: negativas });
  return secciones;
}

export default function PerfilScreen() {
  const { colors } = useTheme();
  const [info, setInfo] = useState<SesionInfo | null>(null);
  const [inventario, setInventario] = useState<PiezaInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [saliendo, setSaliendo] = useState(false);

  const cargar = useCallback(
    () =>
      Promise.all([
        getSesionInfo().then(setInfo),
        getMiInventario()
          .then((piezas) => {
            setInventario(piezas);
            setError(null);
          })
          .catch(() => setError("No se pudo cargar tu inventario.")),
      ]),
    []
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

  function cerrarSesion() {
    if (saliendo) return;
    setSaliendo(true);
    // Stops before the token is gone, so the last points still reach the server.
    // An admin never tracked, so there is nothing to flush.
    esAdmin()
      .then((admin) => (admin ? undefined : detenerSeguimiento()))
      .catch(() => undefined)
      .then(() => logout())
      .catch(() => undefined)
      .finally(() => router.replace("/login"));
  }

  const todas = useMemo(() => agrupar(inventario ?? []), [inventario]);

  const sinFiltro = busqueda.trim() === "";

  const secciones = useMemo(() => {
    const palabras = normalizar(busqueda.trim()).split(/\s+/).filter(Boolean);
    if (palabras.length === 0) return [];
    return todas
      .map((seccion) => ({
        ...seccion,
        data: seccion.data.filter((pieza) => {
          const nombrePieza = normalizar(pieza.pieza);
          return palabras.every((palabra) => nombrePieza.includes(palabra));
        }),
      }))
      .filter((seccion) => seccion.data.length > 0);
  }, [todas, busqueda]);

  const totalPiezas = (inventario ?? []).filter((pieza) => pieza.cantidad > 0).length;
  const nombre = info?.nombreTecnico || info?.usuario || "";

  const encabezado = (
    <View>
      <Button
        compact
        disabled={saliendo}
        mode="outlined"
        onPress={cerrarSesion}
        style={styles.salir}
        textColor={colors.error}
      >
        Cerrar sesión
      </Button>

      <View style={styles.perfil}>
        <Avatar.Text label={iniciales(nombre)} size={56} />
        <View style={styles.perfilTexto}>
          <Text style={styles.nombre} variant="titleMedium">
            {nombre}
          </Text>
          {info?.usuario ? (
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
              {info.usuario}
            </Text>
          ) : null}
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
            {VERSION}
          </Text>
        </View>
      </View>

      <View style={styles.tituloInventario}>
        <Text variant="titleMedium">Inventario General</Text>
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
          {totalPiezas} refacciones
        </Text>
      </View>

      <Searchbar
        onChangeText={setBusqueda}
        placeholder="Buscar refacción"
        style={styles.buscador}
        value={busqueda}
      />
    </View>
  );

  if (inventario === null && !error) {
    return (
      <View style={[styles.centro, { backgroundColor: colors.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <SectionList
      ItemSeparatorComponent={Divider}
      ListEmptyComponent={
        error || inventario?.length === 0 || !sinFiltro ? (
          <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
            {error ?? (inventario?.length === 0 ? "Tu inventario está vacío" : "Sin resultados")}
          </Text>
        ) : undefined
      }
      ListHeaderComponent={encabezado}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(pieza) => String(pieza.id)}
      refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      renderItem={({ item }) => (
        <View style={styles.fila}>
          <Text numberOfLines={2} style={styles.pieza} variant="bodyLarge">
            {item.pieza}
          </Text>
          <Text
            style={{ color: item.cantidad < 0 ? colors.error : colors.onSurface }}
            variant="bodyLarge"
          >
            {cantidadTexto(item)}
          </Text>
        </View>
      )}
      renderSectionHeader={({ section }) => (
        <View style={[styles.seccion, { backgroundColor: colors.background }]}>
          <Text
            style={{ color: section.titulo === POR_REVISAR ? colors.error : colors.primary }}
            variant="labelLarge"
          >
            {section.titulo === POR_REVISAR ? POR_REVISAR : capitalizar(section.titulo)}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
            {section.data.length}
          </Text>
        </View>
      )}
      sections={secciones}
      stickySectionHeadersEnabled
      style={{ backgroundColor: colors.background }}
    />
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center" },
  contenido: { paddingBottom: 32 },
  perfil: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  perfilTexto: { flex: 1 },
  nombre: { textTransform: "capitalize" },
  tituloInventario: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 24,
  },
  buscador: { marginHorizontal: 16, marginTop: 12, marginBottom: 12 },
  seccion: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  pieza: { flex: 1 },
  vacio: { textAlign: "center", paddingVertical: 32 },
  salir: { alignSelf: "flex-end", marginHorizontal: 16, marginTop: 24, marginBottom: 8 },
});

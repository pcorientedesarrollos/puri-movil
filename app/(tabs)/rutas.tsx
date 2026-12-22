import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Divider,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

import { IniciarRutaButton, ParadaItem } from "@/components/rutas";
import { useTituloDelTecnico } from "@/components/titulo-tecnico";
import { esAdmin, getTecnicoId } from "@/services/auth";
import {
  fechaLarga,
  getMisRutas,
  hoyKey,
  resumenRuta,
  RutaTecnico,
} from "@/services/rutas";

export default function RutasScreen() {
  const { colors } = useTheme();
  useTituloDelTecnico("Rutas");
  const [rutas, setRutas] = useState<RutaTecnico[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [abiertas, setAbiertas] = useState<Record<number, boolean>>({});

  const cargar = useCallback(
    () =>
      Promise.all([esAdmin(), getTecnicoId()])
        .then(([admin, idTecnico]) => {
          if (admin && !idTecnico) throw new Error("Elige un técnico en la pestaña Técnicos.");
          return getMisRutas(admin ? idTecnico : null);
        })
        .then((data) => {
          setRutas(data);
          setError(null);
        })
        .catch((err: Error) =>
          setError(
            err.message === "Elige un técnico en la pestaña Técnicos."
              ? err.message
              : "No se pudieron cargar tus rutas."
          )
        ),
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

  if (rutas === null && !error) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator />
      </View>
    );
  }

  if (rutas === null) {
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

  const hoy = hoyKey();
  const rutaDeHoy = rutas.filter((ruta) => ruta.fecha === hoy);
  const proximas = rutas.filter((ruta) => ruta.fecha !== hoy);

  return (
    <ScrollView
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      style={{ backgroundColor: colors.background }}
    >
      {rutas.length === 0 ? (
        <View style={styles.vacio}>
          <MaterialCommunityIcons color={colors.onSurfaceVariant} name="map-marker-off-outline" size={40} />
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
            No tienes rutas asignadas.
          </Text>
        </View>
      ) : null}

      {rutaDeHoy.map((ruta) => (
        <View key={ruta.idRuta}>
          <Text style={[styles.seccion, { color: colors.primary }]} variant="labelLarge">
            Hoy · {fechaLarga(ruta.fecha)}
          </Text>
          <Card mode="elevated" style={styles.card}>
            <Text style={[styles.resumen, { color: colors.onSurfaceVariant }]} variant="bodyMedium">
              {resumenRuta(ruta)}
            </Text>
            <Paradas ruta={ruta} />
            <Acciones ruta={ruta} />
          </Card>
        </View>
      ))}

      {proximas.length > 0 ? (
        <Text style={[styles.seccion, { color: colors.onSurfaceVariant }]} variant="labelLarge">
          Próximas
        </Text>
      ) : null}

      {proximas.map((ruta) => {
        const abierta = Boolean(abiertas[ruta.idRuta]);
        return (
          <Card key={ruta.idRuta} mode="outlined" style={styles.card}>
            <TouchableRipple
              accessibilityRole="button"
              accessibilityState={{ expanded: abierta }}
              borderless
              onPress={() => setAbiertas((actual) => ({ ...actual, [ruta.idRuta]: !abierta }))}
              style={styles.cabecera}
            >
              <View style={styles.cabeceraFila}>
                <View style={styles.cabeceraTexto}>
                  <Text variant="titleMedium">{fechaLarga(ruta.fecha)}</Text>
                  <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                    {resumenRuta(ruta)}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  color={colors.onSurfaceVariant}
                  name={abierta ? "chevron-up" : "chevron-down"}
                  size={24}
                />
              </View>
            </TouchableRipple>
            {abierta ? (
              <View>
                <Divider />
                <Paradas ruta={ruta} />
                <Acciones ruta={ruta} />
              </View>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}

function Paradas({ ruta }: { ruta: RutaTecnico }) {
  return (
    <View style={styles.paradas}>
      {ruta.servicios.map((parada, index) => (
        <ParadaItem key={parada.idServicioEquipo} numero={index + 1} parada={parada} />
      ))}
    </View>
  );
}

function Acciones({ ruta }: { ruta: RutaTecnico }) {
  return (
    <View style={styles.acciones}>
      <IniciarRutaButton ruta={ruta} style={styles.boton} />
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
  contenido: {
    padding: 16,
    paddingBottom: 32,
  },
  vacio: {
    alignItems: "center",
    gap: 12,
    paddingTop: 64,
  },
  seccion: {
    marginTop: 8,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    marginBottom: 12,
    overflow: "hidden",
  },
  resumen: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 4,
  },
  cabecera: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  cabeceraFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cabeceraTexto: {
    flex: 1,
  },
  paradas: {
    paddingVertical: 4,
  },
  acciones: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 4,
  },
  boton: {
    flex: 1,
  },
  botonContenido: {
    height: 48,
  },
});

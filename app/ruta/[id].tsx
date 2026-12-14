import { Stack, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { ActivityIndicator, Surface, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IniciarRutaButton, NumeroParada, ParadaItem } from "@/components/rutas";
import { fechaCorta, getMisRutas, RutaTecnico, tieneCoordenadas } from "@/services/rutas";

type Punto = { latitude: number; longitude: number };

export default function RutaMapaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const mapa = useRef<MapView>(null);
  const [ruta, setRuta] = useState<RutaTecnico | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conUbicacion, setConUbicacion] = useState(false);

  useEffect(() => {
    getMisRutas()
      .then((rutas) => {
        const encontrada = rutas.find((r) => String(r.idRuta) === id);
        if (encontrada) setRuta(encontrada);
        else setError("Esta ruta ya no está asignada a ti.");
      })
      .catch(() => setError("No se pudo cargar la ruta."));

    Location.requestForegroundPermissionsAsync()
      .then(({ granted }) => setConUbicacion(granted))
      .catch(() => setConUbicacion(false));
  }, [id]);

  const titulo = ruta ? `Ruta del ${fechaCorta(ruta.fecha)}` : "Ruta";

  if (!ruta) {
    return (
      <View style={styles.centro}>
        <Stack.Screen options={{ title: titulo }} />
        {error ? (
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
            {error}
          </Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const conPin = ruta.servicios
    .map((parada, index) => ({ parada, numero: index + 1 }))
    .filter(({ parada }) => tieneCoordenadas(parada));
  const puntos: Punto[] = conPin.map(({ parada }) => ({
    latitude: parada.latitud as number,
    longitude: parada.longitud as number,
  }));

  function encuadrar() {
    if (puntos.length === 0) return;
    mapa.current?.fitToCoordinates(puntos, {
      edgePadding: { top: 64, right: 48, bottom: 64, left: 48 },
      animated: false,
    });
  }

  return (
    <View style={styles.pantalla}>
      <Stack.Screen options={{ title: titulo }} />
      <MapView
        onMapReady={encuadrar}
        ref={mapa}
        showsMyLocationButton={conUbicacion}
        showsUserLocation={conUbicacion}
        style={styles.mapa}
      >
        {puntos.length > 1 ? (
          <Polyline coordinates={puntos} strokeColor={colors.primary} strokeWidth={3} />
        ) : null}
        {conPin.map(({ parada, numero }, index) => (
          <Marker
            coordinate={puntos[index]}
            key={parada.idServicioEquipo}
            title={parada.cliente}
            description={parada.hora ?? undefined}
          >
            <NumeroParada numero={numero} parada={parada} />
          </Marker>
        ))}
      </MapView>

      <Surface elevation={2} style={[styles.panel, { paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.asa, { backgroundColor: colors.outlineVariant }]} />
        <ScrollView style={styles.lista}>
          {ruta.servicios.map((parada, index) => (
            <ParadaItem conDireccion key={parada.idServicioEquipo} numero={index + 1} parada={parada} />
          ))}
        </ScrollView>
        <IniciarRutaButton ruta={ruta} style={styles.iniciar} />
      </Surface>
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
  pantalla: {
    flex: 1,
  },
  mapa: {
    flex: 1,
  },
  panel: {
    maxHeight: "45%",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 8,
  },
  asa: {
    alignSelf: "center",
    width: 32,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  lista: {
    flexGrow: 0,
  },
  iniciar: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});

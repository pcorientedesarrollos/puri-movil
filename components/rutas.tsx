import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Text, TouchableRipple, useTheme } from "react-native-paper";

import { estadoDe } from "@/constants/estados";
import { tieneBorrador } from "@/services/borrador";
import {
  enlaceGoogleMaps,
  estaRealizada,
  hoyKey,
  ParadaRuta,
  RutaTecnico,
  tieneCoordenadas,
  tipoServicioTexto,
} from "@/services/rutas";

function abrirServicio(parada: ParadaRuta) {
  router.push({
    pathname: "/servicio/[id]",
    params: {
      id: String(parada.idServicioEquipo),
      lat: parada.latitud === null ? "" : String(parada.latitud),
      lng: parada.longitud === null ? "" : String(parada.longitud),
    },
  });
}

export function NumeroParada({ parada, numero }: { parada: ParadaRuta; numero: number }) {
  const realizada = estaRealizada(parada);

  return (
    <View style={[styles.numero, { backgroundColor: estadoDe(parada.status).color }]}>
      {realizada ? (
        <MaterialCommunityIcons color="#ffffff" name="check" size={18} />
      ) : (
        <Text style={[styles.numeroTexto, { color: "#ffffff" }]}>{numero}</Text>
      )}
    </View>
  );
}

export function ParadaItem({
  parada,
  numero,
  conDireccion = false,
}: {
  parada: ParadaRuta;
  numero: number;
  conDireccion?: boolean;
}) {
  const { colors } = useTheme();
  const realizada = estaRealizada(parada);
  const tono = realizada ? colors.onSurfaceVariant : colors.onSurface;

  return (
    <TouchableRipple
      accessibilityRole="button"
      onPress={() => abrirServicio(parada)}
      style={styles.parada}
    >
      <View style={styles.paradaFila}>
        <NumeroParada numero={numero} parada={parada} />
        <Text numberOfLines={1} style={[styles.hora, { color: tono }]} variant="titleSmall">
          {parada.hora ?? "--:--"}
        </Text>
        <View style={styles.paradaTexto}>
          <Text numberOfLines={1} style={{ color: tono }} variant="titleSmall">
            {parada.cliente}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
            {realizada ? "Realizado" : tipoServicioTexto(parada.tipoServicio)}
            {!realizada && tieneBorrador(String(parada.idServicioEquipo)) ? (
              <Text style={{ color: colors.error }}>{"  ·  Reporte sin terminar"}</Text>
            ) : null}
          </Text>
          {conDireccion && parada.direccion ? (
            <Text numberOfLines={1} style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
              {parada.direccion}
            </Text>
          ) : null}
          {!tieneCoordenadas(parada) && !realizada ? (
            <Text style={{ color: colors.error }} variant="labelSmall">
              Sin ubicación en el mapa
            </Text>
          ) : null}
        </View>
        <MaterialCommunityIcons color={colors.onSurfaceVariant} name="chevron-right" size={22} />
      </View>
    </TouchableRipple>
  );
}

export function IniciarRutaButton({ ruta, style }: { ruta: RutaTecnico; style?: object }) {
  const { colors } = useTheme();
  const { url, fueraDelEnlace } = enlaceGoogleMaps(ruta);
  const esHoy = ruta.fecha.slice(0, 10) === hoyKey();
  const texto = !url ? "Sin ubicaciones" : esHoy ? "Iniciar ruta" : "Disponible el día de la ruta";

  return (
    <View style={style}>
      <Button
        contentStyle={styles.botonContenido}
        disabled={!url || !esHoy}
        icon="navigation-variant"
        mode="contained"
        onPress={() => url && esHoy && Linking.openURL(url)}
      >
        {texto}
      </Button>
      {fueraDelEnlace > 0 ? (
        <Text style={[styles.aviso, { color: colors.onSurfaceVariant }]} variant="bodySmall">
          Google Maps muestra las primeras 11 paradas de la ruta.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  numero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  numeroTexto: {
    fontSize: 14,
    fontWeight: "500",
  },
  parada: {
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  paradaFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
  },
  hora: {
    fontVariant: ["tabular-nums"],
    minWidth: 56,
  },
  paradaTexto: {
    flex: 1,
    minWidth: 0,
  },
  botonContenido: {
    height: 48,
  },
  aviso: {
    marginTop: 8,
    textAlign: "center",
  },
});

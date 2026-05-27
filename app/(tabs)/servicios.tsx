import { Ionicons } from "@expo/vector-icons";
import { AxiosError } from "axios";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Badge, Button, Card, Screen, colors, radius, spacing } from "@/design-system";
import { getTecnicoId } from "@/services/auth";
import { getServiciosByTecnico, ServicioResumen } from "@/services/servicios";

type BadgeTone = "success" | "warning" | "danger" | "info";

type ApiErrorResponse = {
  message?: string;
};

const statusTone: Record<string, BadgeTone> = {
  POR_CONFIRMAR: "warning",
  PENDIENTE: "warning",
  CONFIRMADO: "info",
  EN_PROCESO: "warning",
  REALIZADO: "success",
  CANCELADO: "danger",
};

function humanize(value?: string | null) {
  if (!value) return "Sin dato";
  return value.replace(/_/g, " ").toLowerCase();
}

function toNumber(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function formatDistance(km: number) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

function openMaps(address?: string | null) {
  if (!address) return;
  const q = encodeURIComponent(address);
  const url =
    Platform.OS === "ios" ? `http://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`;
  Linking.openURL(url).catch(() =>
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`)
  );
}

function formatDate(value?: string | null) {
  if (!value) return "Sin fecha";

  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
}

export default function ServicesScreen() {
  const [servicios, setServicios] = useState<ServicioResumen[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const loadCoords = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      // permiso denegado o GPS off — ocultamos la distancia
    }
  }, []);

  useEffect(() => {
    loadCoords();
  }, [loadCoords]);

  const loadServicios = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const tecnicoId = await getTecnicoId();

      if (!tecnicoId) {
        setServicios([]);
        setError("No encontramos el tecnico de la sesion. Inicia sesion de nuevo.");
        return;
      }

      const result = await getServiciosByTecnico(tecnicoId);
      setServicios(result);
    } catch (err) {
      const axiosError = err as AxiosError<ApiErrorResponse>;
      setError(
        axiosError.response?.data?.message ??
          "No pudimos cargar tus servicios. Revisa la conexion."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadServicios();
    } finally {
      setRefreshing(false);
    }
  }, [loadServicios]);

  useEffect(() => {
    loadServicios();
  }, [loadServicios]);

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View>
        <Text style={styles.kicker}>Tecnico en sesion</Text>
        <Text style={styles.title}>Servicios asignados</Text>
        <Text style={styles.subtitle}>
          Resumen de trabajo vinculado a tu usuario.
        </Text>
      </View>

      {isLoading ? (
        <Card style={styles.stateCard}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.stateText}>Cargando servicios...</Text>
        </Card>
      ) : null}

      {!isLoading && error ? (
        <Card style={styles.stateCard}>
          <Text style={styles.error}>{error}</Text>
          <Button label="Reintentar" onPress={loadServicios} variant="secondary" />
        </Card>
      ) : null}

      {!isLoading && !error && servicios.length === 0 ? (
        <Card style={styles.stateCard}>
          <Text style={styles.cardTitle}>Sin servicios asignados</Text>
          <Text style={styles.cardText}>
            Cuando se te asigne trabajo, aparecera aqui.
          </Text>
          <Button label="Actualizar" onPress={loadServicios} variant="secondary" />
        </Card>
      ) : null}

      {!isLoading && !error
        ? servicios.map((servicio) => {
            const address = servicio.Sucursal?.Direccion;
            const lat = toNumber(servicio.Sucursal?.Latitud);
            const lng = toNumber(servicio.Sucursal?.Longitud);
            const distance =
              coords && lat !== null && lng !== null
                ? formatDistance(haversineKm(coords, { lat, lng }))
                : null;
            return (
              <View key={servicio.ServicioID} style={styles.serviceCardWrap}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/servicio/[id]",
                      params: { id: String(servicio.ServicioID) },
                    })
                  }
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Card style={styles.serviceCard}>
                    <Badge
                      label={humanize(servicio.Estatus)}
                      tone={statusTone[servicio.Estatus] ?? "info"}
                    />
                    <Text style={styles.cardTitle}>{humanize(servicio.TipoServicio)}</Text>
                    <Text style={styles.cardText}>
                      Cliente: {servicio.Cliente?.NombreComercio ?? "Sin cliente"}
                    </Text>
                    <Text style={styles.cardText}>
                      Sucursal: {servicio.Sucursal?.NombreSucursal ?? "Sin sucursal"}
                    </Text>
                    <Text style={styles.cardText}>
                      Fecha: {formatDate(servicio.FechaProgramada)}
                      {servicio.HoraProgramada ? `, ${servicio.HoraProgramada}` : ""}
                    </Text>
                    <Text style={styles.cardText}>
                      Contrato: {servicio.Contrato?.NumeroContrato ?? "Sin contrato"}
                    </Text>
                    <Text style={styles.cardText}>
                      Equipos: {servicio.TotalEquipos ?? 0}
                    </Text>
                  </Card>
                </Pressable>
                <Pressable
                  disabled={!address}
                  onPress={() => openMaps(address)}
                  style={({ pressed }) => [
                    styles.routeBtn,
                    !address && styles.routeBtnDisabled,
                    pressed && address && styles.routeBtnPressed,
                  ]}
                >
                  <Ionicons name="navigate" size={16} color={colors.primary} />
                  <Text style={styles.routeBtnText}>Iniciar ruta</Text>
                  {distance ? (
                    <Text style={styles.routeBtnDistance}>· {distance}</Text>
                  ) : null}
                </Pressable>
              </View>
            );
          })
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    marginTop: spacing.sm,
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
  },
  subtitle: {
    marginTop: spacing.sm,
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  stateCard: {
    gap: spacing.md,
  },
  stateText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  cardTitle: {
    marginTop: spacing.md,
    color: colors.text,
    fontSize: 19,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  cardText: {
    marginTop: spacing.xs,
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21,
  },
  error: {
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  serviceCardWrap: {
    gap: 0,
  },
  serviceCard: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  routeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surfaceMuted,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  routeBtnPressed: {
    opacity: 0.7,
  },
  routeBtnDisabled: {
    opacity: 0.4,
  },
  routeBtnText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 14,
  },
  routeBtnDistance: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "500",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
  },
});

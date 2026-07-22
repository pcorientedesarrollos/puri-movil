import { Ionicons } from "@expo/vector-icons";
import { AxiosError } from "axios";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  PanResponder,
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

type ViewMode = "day" | "list";

type AgendaDay = {
  dateKey: string;
  label: string;
  services: ServicioResumen[];
};

const statusTone: Record<string, BadgeTone> = {
  POR_CONFIRMAR: "warning",
  PENDIENTE: "warning",
  CONFIRMADO: "info",
  EN_PROCESO: "warning",
  REALIZADO: "success",
  CANCELADO: "danger",
};

const MONTHS_SHORT = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const DOW = [
  "domingo",
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
];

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

function openMaps({
  address,
  lat,
  lng,
}: {
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}) {
  if (lat === null || lng === null || lat === undefined || lng === undefined) {
    if (!address) return;
    const q = encodeURIComponent(address);
    const fallbackUrl =
      Platform.OS === "ios" ? `http://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`;
    Linking.openURL(fallbackUrl).catch(() =>
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`)
    );
    return;
  }

  const query = `${lat},${lng}`;
  const url =
    Platform.OS === "ios"
      ? `http://maps.apple.com/?ll=${query}&q=${query}`
      : `geo:${query}?q=${query}`;
  Linking.openURL(url).catch(() =>
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`)
  );
}

function formatDate(value?: string | null) {
  if (!value) return "Sin fecha";

  const [year, month, day] = getServiceDateKey(value).split("-");
  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
}

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return new Date();
  return new Date(year, month - 1, day);
}

function addDays(dateKey: string, amount: number) {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + amount);
  return getLocalDateKey(date);
}

function getServiceDateKey(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

function formatDayLabel(dateKey: string) {
  const todayKey = getLocalDateKey(new Date());
  const yesterdayKey = addDays(todayKey, -1);
  const tomorrowKey = addDays(todayKey, 1);
  const date = parseDateKey(dateKey);
  const day = date.getDate();
  const month = MONTHS_SHORT[date.getMonth()];

  if (dateKey === todayKey) return `Hoy, ${day} ${month}`;
  if (dateKey === yesterdayKey) return `Ayer, ${day} ${month}`;
  if (dateKey === tomorrowKey) return `Manana, ${day} ${month}`;

  return `${DOW[date.getDay()]}, ${day} ${month}`;
}

export default function ServicesScreen() {
  const [servicios, setServicios] = useState<ServicioResumen[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    getLocalDateKey(new Date())
  );
  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const changeDay = useCallback((amount: number) => {
    setSelectedDateKey((current) => addDays(current, amount));
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          return absDx > 18 && absDx > absDy * 1.2;
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dx <= -50) {
            changeDay(1);
          }

          if (gestureState.dx >= 50) {
            changeDay(-1);
          }
        },
      }),
    [changeDay]
  );

  const serviciosDelDia = useMemo(
    () =>
      servicios.filter(
        (servicio) => getServiceDateKey(servicio.FechaProgramada) === selectedDateKey
      ),
    [servicios, selectedDateKey]
  );

  const dayLabel = useMemo(
    () => formatDayLabel(selectedDateKey),
    [selectedDateKey]
  );

  const agendaDays = useMemo<AgendaDay[]>(() => {
    const groups = new Map<string, ServicioResumen[]>();

    servicios.forEach((servicio) => {
      const dateKey = getServiceDateKey(servicio.FechaProgramada);
      const key = dateKey || "sin-fecha";
      const current = groups.get(key) ?? [];
      current.push(servicio);
      groups.set(key, current);
    });

    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        if (a === "sin-fecha") return 1;
        if (b === "sin-fecha") return -1;
        return a.localeCompare(b);
      })
      .map(([dateKey, services]) => ({
        dateKey,
        label: dateKey === "sin-fecha" ? "Sin fecha" : formatDayLabel(dateKey),
        services,
      }));
  }, [servicios]);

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
      <View {...(viewMode === "day" ? panResponder.panHandlers : {})}>
        <Text style={styles.kicker}>Tecnico en sesion</Text>
        <Text style={styles.title}>Servicios del dia</Text>

        <View style={styles.modeSwitch}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setViewMode("day")}
            style={({ pressed }) => [
              styles.modeButton,
              viewMode === "day" && styles.modeButtonActive,
              pressed && styles.modeButtonPressed,
            ]}
          >
            <Ionicons
              name="today-outline"
              size={16}
              color={viewMode === "day" ? colors.white : colors.primary}
            />
            <Text
              style={[
                styles.modeButtonText,
                viewMode === "day" && styles.modeButtonTextActive,
              ]}
            >
              Dia
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setViewMode("list")}
            style={({ pressed }) => [
              styles.modeButton,
              viewMode === "list" && styles.modeButtonActive,
              pressed && styles.modeButtonPressed,
            ]}
          >
            <Ionicons
              name="list-outline"
              size={16}
              color={viewMode === "list" ? colors.white : colors.primary}
            />
            <Text
              style={[
                styles.modeButtonText,
                viewMode === "list" && styles.modeButtonTextActive,
              ]}
            >
              Lista
            </Text>
          </Pressable>
        </View>

        {viewMode === "day" ? (
          <View style={styles.dayNavigator}>
            <Pressable
              accessibilityLabel="Dia anterior"
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => changeDay(-1)}
              style={({ pressed }) => [
                styles.dayButton,
                pressed && styles.dayButtonPressed,
              ]}
            >
              <Ionicons name="chevron-back" size={22} color={colors.primary} />
            </Pressable>

            <View style={styles.dayLabelWrap}>
              <Text style={styles.dayLabel}>{dayLabel}</Text>
              <Text style={styles.subtitle}>
                {serviciosDelDia.length === 1
                  ? "1 servicio programado"
                  : `${serviciosDelDia.length} servicios programados`}
              </Text>
            </View>

            <Pressable
              accessibilityLabel="Dia siguiente"
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => changeDay(1)}
              style={({ pressed }) => [
                styles.dayButton,
                pressed && styles.dayButtonPressed,
              ]}
            >
              <Ionicons name="chevron-forward" size={22} color={colors.primary} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.listHeader}>
            <Text style={styles.dayLabel}>Calendario de servicios</Text>
            <Text style={styles.subtitle}>
              Toca un dia para revisar solo sus servicios.
            </Text>
          </View>
        )}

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

        {!isLoading &&
        !error &&
        viewMode === "day" &&
        servicios.length > 0 &&
        serviciosDelDia.length === 0 ? (
          <Card style={styles.stateCard}>
            <Text style={styles.cardTitle}>Sin servicios este dia</Text>
            <Text style={styles.cardText}>
              Desliza, usa las flechas o abre la lista para revisar otra fecha.
            </Text>
          </Card>
        ) : null}

        {!isLoading && !error && viewMode === "list"
          ? agendaDays.map((day) => {
              const selected = day.dateKey === selectedDateKey;
              return (
                <Card
                  key={day.dateKey}
                  style={[styles.agendaCard, selected && styles.agendaCardSelected]}
                >
                  <Pressable
                    disabled={day.dateKey === "sin-fecha"}
                    onPress={() => {
                      setSelectedDateKey(day.dateKey);
                      setViewMode("day");
                    }}
                    style={({ pressed }) => [
                      styles.agendaHeader,
                      pressed && day.dateKey !== "sin-fecha" && styles.pressed,
                    ]}
                  >
                    <View style={styles.agendaDateBadge}>
                      <Text style={styles.agendaDateDay}>
                        {day.dateKey === "sin-fecha"
                          ? "--"
                          : String(parseDateKey(day.dateKey).getDate()).padStart(2, "0")}
                      </Text>
                      <Text style={styles.agendaDateMonth}>
                        {day.dateKey === "sin-fecha"
                          ? "sin"
                          : MONTHS_SHORT[parseDateKey(day.dateKey).getMonth()]}
                      </Text>
                    </View>
                    <View style={styles.agendaHeaderBody}>
                      <Text style={styles.agendaTitle}>{day.label}</Text>
                      <Text style={styles.subtitle}>
                        {day.services.length === 1
                          ? "1 servicio"
                          : `${day.services.length} servicios`}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    )}
                  </Pressable>

                  <View style={styles.agendaServices}>
                    {day.services.map((servicio) => (
                      <Pressable
                        key={servicio.ServicioID}
                        onPress={() =>
                          router.push({
                            pathname: "/servicio/[id]",
                            params: { id: String(servicio.ServicioID) },
                          })
                        }
                        style={({ pressed }) => [
                          styles.agendaServiceRow,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.agendaServiceBody}>
                          <Text style={styles.agendaServiceTitle}>
                            {humanize(servicio.TipoServicio)}
                          </Text>
                          <Text style={styles.agendaServiceText}>
                            {servicio.Cliente?.NombreComercio ?? "Sin cliente"}
                            {servicio.HoraProgramada
                              ? ` · ${servicio.HoraProgramada.slice(0, 5)}`
                              : ""}
                          </Text>
                        </View>
                        <Badge
                          label={humanize(servicio.Estatus)}
                          tone={statusTone[servicio.Estatus] ?? "info"}
                        />
                      </Pressable>
                    ))}
                  </View>
                </Card>
              );
            })
          : null}

        {!isLoading && !error && viewMode === "day"
          ? serviciosDelDia.map((servicio) => {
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
                    disabled={!address && (lat === null || lng === null)}
                    onPress={() => openMaps({ address, lat, lng })}
                    style={({ pressed }) => [
                      styles.routeBtn,
                      !address && (lat === null || lng === null) && styles.routeBtnDisabled,
                      pressed &&
                        (address || (lat !== null && lng !== null)) &&
                        styles.routeBtnPressed,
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
      </View>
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
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
  },
  modeSwitch: {
    marginTop: spacing.lg,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  modeButtonActive: {
    backgroundColor: colors.primary,
  },
  modeButtonPressed: {
    opacity: 0.78,
  },
  modeButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "900",
  },
  modeButtonTextActive: {
    color: colors.white,
  },
  dayNavigator: {
    marginTop: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  dayButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayButtonPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
  dayLabelWrap: {
    flex: 1,
    minHeight: 54,
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  dayLabel: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  listHeader: {
    marginTop: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  stateCard: {
    marginTop: spacing.lg,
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
  agendaCard: {
    marginTop: spacing.lg,
    padding: 0,
    overflow: "hidden",
  },
  agendaCardSelected: {
    borderWidth: 1,
    borderColor: colors.primary,
  },
  agendaHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  agendaDateBadge: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  agendaDateDay: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
  },
  agendaDateMonth: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  agendaHeaderBody: {
    flex: 1,
    gap: 2,
  },
  agendaTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  agendaServices: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  agendaServiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  agendaServiceBody: {
    flex: 1,
    minWidth: 0,
  },
  agendaServiceTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  agendaServiceText: {
    marginTop: 2,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  serviceCardWrap: {
    marginTop: spacing.lg,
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

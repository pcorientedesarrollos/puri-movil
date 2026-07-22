import { Ionicons } from "@expo/vector-icons";
import { AxiosError } from "axios";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Badge, Button, Card, Screen, colors, radius, spacing } from "@/design-system";
import {
  cambiarEstatus,
  EquipoServicio,
  getServicio,
  ServicioDetalle,
  ServicioEstatus,
} from "@/services/servicios";

type ApiErrorResponse = { message?: string };

type BadgeTone = "success" | "warning" | "danger" | "info";

const STATUS_META: Record<
  string,
  { label: string; tone: BadgeTone }
> = {
  POR_CONFIRMAR: { label: "Por Confirmar", tone: "warning" },
  PENDIENTE: { label: "Pendiente", tone: "warning" },
  CONFIRMADO: { label: "Confirmado", tone: "success" },
  EN_PROCESO: { label: "En Proceso", tone: "info" },
  REALIZADO: { label: "Realizado", tone: "success" },
  CANCELADO: { label: "Cancelado", tone: "danger" },
};

const FLOW: ServicioEstatus[] = [
  "POR_CONFIRMAR",
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PROCESO",
  "REALIZADO",
];

const STEP_LABELS: Record<ServicioEstatus, string> = {
  POR_CONFIRMAR: "Por Confirmar",
  PENDIENTE: "Pendiente",
  CONFIRMADO: "Confirmado",
  EN_PROCESO: "En Proceso",
  REALIZADO: "Realizado",
  CANCELADO: "Cancelado",
};

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DOW = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

function humanizeTipo(value?: string | null) {
  if (!value) return "Sin tipo";
  const lower = value.replace(/_/g, " ").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function parseDate(value?: string | null) {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function toNumber(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatFechaLarga(fecha?: string | null, hora?: string | null) {
  const date = parseDate(fecha);
  if (!date) return "Sin fecha";
  const base = `${DOW[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
  return hora ? `${base} a las ${hora.slice(0, 5)}` : base;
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
      Platform.OS === "ios"
        ? `http://maps.apple.com/?q=${q}`
        : `geo:0,0?q=${q}`;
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

function callPhone(phone?: string | null) {
  if (!phone) return;
  const clean = phone.replace(/[^\d+]/g, "");
  Linking.openURL(`tel:${clean}`);
}

export default function ServicioDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [servicio, setServicio] = useState<ServicioDetalle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState<ServicioEstatus | null>(
    null
  );

  const load = useCallback(async () => {
    if (!id) return;
    setError("");
    try {
      const result = await getServicio(id);
      setServicio(result);
    } catch (err) {
      const axiosError = err as AxiosError<ApiErrorResponse>;
      setError(
        axiosError.response?.data?.message ??
          "No pudimos cargar el servicio."
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const handleEstatus = useCallback(
    async (next: ServicioEstatus, confirmMsg?: string) => {
      if (!id) return;
      const exec = async () => {
        setActionLoading(next);
        try {
          await cambiarEstatus(id, { Estatus: next });
          await load();
        } catch (err) {
          const axiosError = err as AxiosError<ApiErrorResponse>;
          Alert.alert(
            "Error",
            axiosError.response?.data?.message ??
              "No pudimos actualizar el estatus."
          );
        } finally {
          setActionLoading(null);
        }
      };
      if (confirmMsg) {
        Alert.alert("Confirmar", confirmMsg, [
          { text: "Cancelar", style: "cancel" },
          { text: "Sí", style: "destructive", onPress: exec },
        ]);
      } else {
        await exec();
      }
    },
    [id, load]
  );

  const statusMeta = useMemo(() => {
    if (!servicio) return null;
    return STATUS_META[servicio.Estatus] ?? { label: servicio.Estatus, tone: "info" as BadgeTone };
  }, [servicio]);

  return (
    <>
      <Stack.Screen options={{ title: servicio ? `Servicio #${servicio.ServicioID}` : "Servicio" }} />
      <Screen
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {isLoading && !servicio ? (
          <Card style={styles.stateCard}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.stateText}>Cargando servicio...</Text>
          </Card>
        ) : null}

        {!isLoading && error && !servicio ? (
          <Card style={styles.stateCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Button label="Reintentar" onPress={load} variant="secondary" />
          </Card>
        ) : null}

        {servicio && statusMeta ? (
          <>
            <HeaderStrip
              servicio={servicio}
              statusMeta={statusMeta}
              actionLoading={actionLoading}
              onIniciar={() => handleEstatus("EN_PROCESO")}
              onFinalizar={() => {
                router.push(`/servicio/${id}/refacciones`);
              }}
              onCancelar={() =>
                handleEstatus("CANCELADO", "¿Cancelar este servicio?")
              }
            />

            <ProgressTimeline status={servicio.Estatus} />

            <InfoCard
              icon="document-text-outline"
              tone="info"
              title="Información del Contrato"
              rows={[
                { label: "Contrato", value: servicio.Contrato?.NumeroContrato, mono: true },
                { label: "Cliente", value: servicio.Cliente?.NombreComercio },
                { label: "Sucursal", value: servicio.Sucursal?.NombreSucursal },
              ]}
            />

            <InfoCard
              icon="construct-outline"
              tone="accent"
              title="Detalles del Servicio"
              rows={[
                { label: "Tipo", value: humanizeTipo(servicio.TipoServicio) },
                {
                  label: "Fecha programada",
                  value: formatFechaLarga(
                    servicio.FechaProgramada,
                    servicio.HoraProgramada
                  ),
                },
                servicio.OrigenInventario
                  ? { label: "Origen inventario", value: servicio.OrigenInventario }
                  : null,
                servicio.Notas ? { label: "Notas", value: servicio.Notas } : null,
              ].filter(Boolean) as InfoRow[]}
            />

            {servicio.Tecnico ? (
              <InfoCard
                icon="person-outline"
                tone="success"
                title="Técnico Asignado"
                rows={[
                  { label: "Nombre", value: servicio.Tecnico.Nombre },
                  { label: "Código", value: servicio.Tecnico.Codigo, mono: true },
                  { label: "Teléfono", value: servicio.Tecnico.Telefono, mono: true },
                ]}
              />
            ) : null}

            {servicio.Cliente?.Contacto || servicio.Cliente?.Telefono ? (
              <ContactRow
                name={servicio.Cliente.Contacto}
                phone={servicio.Cliente.Telefono}
              />
            ) : null}

            <EquiposSection equipos={servicio.Equipos ?? []} />

            {servicio.Sucursal?.Direccion ||
            (toNumber(servicio.Sucursal?.Latitud) !== null &&
              toNumber(servicio.Sucursal?.Longitud) !== null) ? (
              <UbicacionCard
                address={servicio.Sucursal?.Direccion}
                lat={toNumber(servicio.Sucursal?.Latitud)}
                lng={toNumber(servicio.Sucursal?.Longitud)}
              />
            ) : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}

type InfoRow = { label: string; value?: string | null; mono?: boolean };

function HeaderStrip({
  servicio,
  statusMeta,
  actionLoading,
  onIniciar,
  onFinalizar,
  onCancelar,
}: {
  servicio: ServicioDetalle;
  statusMeta: { label: string; tone: BadgeTone };
  actionLoading: ServicioEstatus | null;
  onIniciar: () => void;
  onFinalizar: () => void;
  onCancelar: () => void;
}) {
  const canIniciar = servicio.Estatus === "CONFIRMADO";
  const canFinalizar = servicio.Estatus === "EN_PROCESO";
  const canCancelar =
    servicio.Estatus !== "REALIZADO" &&
    servicio.Estatus !== "CANCELADO" &&
    servicio.Estatus !== "POR_CONFIRMAR";

  return (
    <Card style={styles.headerCard}>
      <View style={styles.headerTitleRow}>
        <Text style={styles.headerTitle}>Servicio #{servicio.ServicioID}</Text>
        <Badge label={statusMeta.label} tone={statusMeta.tone} />
      </View>
      <Text style={styles.headerSubtitle}>
        <Text style={styles.headerSubtitleStrong}>
          {humanizeTipo(servicio.TipoServicio)}
        </Text>{" "}
        ·{" "}
        {formatFechaLarga(servicio.FechaProgramada, servicio.HoraProgramada)}
      </Text>

      <View style={styles.actions}>
        {canIniciar ? (
          <ActionButton
            label="Iniciar"
            icon="play"
            tone="primary"
            loading={actionLoading === "EN_PROCESO"}
            onPress={onIniciar}
          />
        ) : null}
        {canFinalizar ? (
          <ActionButton
            label="Finalizar"
            icon="checkmark-circle"
            tone="success"
            loading={actionLoading === "REALIZADO"}
            onPress={onFinalizar}
          />
        ) : null}
        {canCancelar ? (
          <ActionButton
            label="Cancelar"
            icon="close-circle"
            tone="danger"
            loading={actionLoading === "CANCELADO"}
            onPress={onCancelar}
          />
        ) : null}
      </View>
    </Card>
  );
}

function ActionButton({
  label,
  icon,
  tone,
  onPress,
  loading,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: "primary" | "success" | "danger";
  onPress: () => void;
  loading: boolean;
}) {
  const palette = {
    primary: { bg: colors.primary, fg: colors.white },
    success: { bg: "#16a34a", fg: colors.white },
    danger: { bg: "#dc2626", fg: colors.white },
  }[tone];

  return (
    <Pressable
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        { backgroundColor: palette.bg },
        pressed && styles.actionBtnPressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <>
          <Ionicons name={icon} size={16} color={palette.fg} />
          <Text style={[styles.actionBtnText, { color: palette.fg }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function ProgressTimeline({ status }: { status: string }) {
  const isCancelled = status === "CANCELADO";
  const currentIdx = FLOW.indexOf(status as ServicioEstatus);

  return (
    <Card style={styles.timelineCard}>
      <View style={styles.timelineRow}>
        {FLOW.map((step, i) => {
          const done = !isCancelled && i < currentIdx;
          const current = !isCancelled && i === currentIdx;
          const dotColor = done
            ? "#16a34a"
            : current
            ? colors.primary
            : colors.border;
          const labelColor = done
            ? "#16a34a"
            : current
            ? colors.primary
            : colors.textMuted;

          return (
            <View key={step} style={styles.timelineStep}>
              <View style={styles.timelineDotWrap}>
                {i > 0 ? (
                  <View
                    style={[
                      styles.timelineLine,
                      styles.timelineLineLeft,
                      { backgroundColor: done || current ? "#16a34a" : colors.border },
                    ]}
                  />
                ) : null}
                {i < FLOW.length - 1 ? (
                  <View
                    style={[
                      styles.timelineLine,
                      styles.timelineLineRight,
                      { backgroundColor: done ? "#16a34a" : colors.border },
                    ]}
                  />
                ) : null}
                <View
                  style={[
                    styles.timelineDot,
                    { backgroundColor: dotColor },
                    current && styles.timelineDotCurrent,
                  ]}
                >
                  {done ? (
                    <Ionicons name="checkmark" size={14} color={colors.white} />
                  ) : current ? (
                    <Ionicons name="flash" size={12} color={colors.white} />
                  ) : (
                    <Text style={styles.timelineDotIdx}>{i + 1}</Text>
                  )}
                </View>
              </View>
              <Text style={[styles.timelineLabel, { color: labelColor }]}>
                {STEP_LABELS[step]}
              </Text>
            </View>
          );
        })}
      </View>
      {isCancelled ? (
        <Text style={styles.timelineCancelled}>Servicio cancelado</Text>
      ) : null}
    </Card>
  );
}

function InfoCard({
  icon,
  tone,
  title,
  rows,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  tone: "info" | "accent" | "success";
  title: string;
  rows: InfoRow[];
}) {
  const palette = {
    info: { bg: "#e6f2fc", fg: colors.primary },
    accent: { bg: "#ede9fe", fg: "#7c3aed" },
    success: { bg: "#dcfce7", fg: "#16a34a" },
  }[tone];

  return (
    <Card style={styles.infoCard}>
      <View style={styles.infoHeader}>
        <View style={[styles.infoIcon, { backgroundColor: palette.bg }]}>
          <Ionicons name={icon} size={17} color={palette.fg} />
        </View>
        <Text style={styles.infoTitle}>{title}</Text>
      </View>
      <View style={styles.infoRows}>
        {rows.map((r, i) => (
          <View key={i} style={styles.infoRow}>
            <Text style={styles.infoLabel}>{r.label}</Text>
            <Text style={[styles.infoValue, r.mono && styles.mono]}>
              {r.value ?? "—"}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function ContactRow({
  name,
  phone,
}: {
  name?: string | null;
  phone?: string | null;
}) {
  return (
    <Card style={styles.contactCard}>
      <Text style={styles.sectionHeader}>Contacto en sitio</Text>
      <View style={styles.contactRow}>
        <View style={[styles.infoIcon, { backgroundColor: "#ede9fe" }]}>
          <Ionicons name="person" size={17} color="#7c3aed" />
        </View>
        <View style={styles.contactBody}>
          <Text style={styles.contactName}>{name ?? "Sin contacto"}</Text>
          {phone ? <Text style={styles.contactPhone}>{phone}</Text> : null}
        </View>
        {phone ? (
          <Pressable
            onPress={() => callPhone(phone)}
            hitSlop={12}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <Ionicons name="call" size={22} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

function EquiposSection({ equipos }: { equipos: EquipoServicio[] }) {
  return (
    <Card style={styles.infoCard}>
      <View style={styles.infoHeader}>
        <View style={[styles.infoIcon, { backgroundColor: "#e6f2fc" }]}>
          <Ionicons name="cube-outline" size={17} color={colors.primary} />
        </View>
        <Text style={styles.infoTitle}>
          Equipos del Servicio ({equipos.length})
        </Text>
      </View>
      {equipos.length === 0 ? (
        <Text style={styles.empty}>Sin equipos asignados</Text>
      ) : (
        <View style={styles.equipoList}>
          {equipos.map((eq, i) => (
            <View key={eq.EquipoServicioID ?? eq.EquipoID ?? i} style={styles.equipoRow}>
              <Ionicons
                name="cube"
                size={18}
                color={colors.primary}
                style={styles.equipoIcon}
              />
              <View style={styles.equipoBody}>
                <Text style={styles.equipoTitle}>
                  {eq.NumeroSerie ? eq.NumeroSerie : "Sin serie"}
                  {eq.Modelo ? ` — ${eq.Modelo}` : ""}
                  {eq.Descripcion ? ` ${eq.Descripcion}` : ""}
                </Text>
                <Text style={styles.equipoState}>
                  Estado: {eq.Estado ?? "—"}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function UbicacionCard({
  address,
  lat,
  lng,
}: {
  address?: string | null;
  lat: number | null;
  lng: number | null;
}) {
  return (
    <Card style={styles.ubicacionCard}>
      <View style={styles.infoHeader}>
        <View style={[styles.infoIcon, { backgroundColor: "#e6f2fc" }]}>
          <Ionicons name="location" size={17} color={colors.primary} />
        </View>
        <Text style={styles.infoTitle}>Ubicación</Text>
      </View>
      <Text style={styles.address}>
        {address ?? (lat !== null && lng !== null ? `${lat}, ${lng}` : "Sin direccion")}
      </Text>
      <Pressable
        onPress={() => openMaps({ address, lat, lng })}
        style={({ pressed }) => [
          styles.mapsBtn,
          pressed && styles.actionBtnPressed,
        ]}
      >
        <Ionicons name="navigate" size={18} color={colors.white} />
        <Text style={styles.mapsBtnText}>Iniciar ruta</Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  stateCard: {
    gap: spacing.md,
    alignItems: "center",
  },
  stateText: {
    color: colors.textMuted,
    fontWeight: "700",
    fontSize: 15,
  },
  errorText: {
    color: colors.dangerText,
    fontWeight: "700",
    fontSize: 14,
  },
  headerCard: {
    gap: spacing.md,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
  },
  headerSubtitleStrong: {
    fontWeight: "700",
    color: colors.text,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
    flexWrap: "wrap",
  },
  actionBtn: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: 42,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  actionBtnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  actionBtnText: {
    fontWeight: "700",
    fontSize: 13,
  },
  timelineCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  timelineStep: {
    flex: 1,
    alignItems: "center",
  },
  timelineDotWrap: {
    width: "100%",
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  timelineLine: {
    position: "absolute",
    top: 13,
    height: 2,
  },
  timelineLineLeft: {
    left: 0,
    right: "50%",
  },
  timelineLineRight: {
    left: "50%",
    right: 0,
  },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  timelineDotCurrent: {
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  timelineDotIdx: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  timelineLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
    textAlign: "center",
  },
  timelineCancelled: {
    textAlign: "center",
    color: colors.dangerText,
    fontWeight: "700",
    fontSize: 13,
    marginTop: spacing.xs,
  },
  infoCard: {
    padding: 0,
    overflow: "hidden",
  },
  infoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
    flex: 1,
  },
  infoRows: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  infoRow: {
    gap: 2,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    lineHeight: 20,
  },
  mono: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
  },
  contactCard: {
    gap: spacing.md,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  contactBody: {
    flex: 1,
  },
  contactName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  contactPhone: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  pressed: { opacity: 0.6 },
  empty: {
    padding: spacing.lg,
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
  equipoList: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  equipoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  equipoIcon: {
    marginTop: 2,
  },
  equipoBody: {
    flex: 1,
  },
  equipoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  equipoState: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  ubicacionCard: {
    padding: 0,
    overflow: "hidden",
  },
  address: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
    fontWeight: "600",
  },
  mapsBtn: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  mapsBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
});

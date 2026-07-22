import { AxiosError } from "axios";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import SignatureScreen, { SignatureViewRef } from "react-native-signature-canvas";

import { Badge, Button, Card, Screen, TextField, colors, radius, spacing } from "@/design-system";
import {
  finalizarServicio,
  FinalizarServicioPayload,
  getServicio,
  ServicioDetalle,
} from "@/services/servicios";
import { agregarRefaccionServicio } from "@/services/refacciones";

type ApiErrorResponse = {
  message?: string;
  error?: string | boolean;
};

const PROXIMO_SERVICIO_OPTIONS = [
  { label: "No programar", value: "" },
  { label: "1 mes", value: "1" },
  { label: "2 meses", value: "2" },
  { label: "3 meses", value: "3" },
  { label: "6 meses", value: "6" },
  { label: "12 meses", value: "12" },
];

const SIGNATURE_STYLE = `
  .m-signature-pad {
    box-shadow: none;
    border: none;
  }
  .m-signature-pad--body {
    border: none;
  }
  .m-signature-pad--footer {
    display: none;
    margin: 0;
  }
  body, html {
    width: 100%;
    height: 100%;
  }
`;

export default function ReporteServicioScreen() {
  const params = useLocalSearchParams<{ id: string; refacciones?: string }>();
  const { id } = params;
  const [servicio, setServicio] = useState<ServicioDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [proximoMeses, setProximoMeses] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");
  const [firmaCliente, setFirmaCliente] = useState<string | null>(null);
  const [nombreTecnico, setNombreTecnico] = useState("");
  const [firmaTecnico, setFirmaTecnico] = useState<string | null>(null);
  const [signatureFocused, setSignatureFocused] = useState(false);

  const clienteSignatureRef = useRef<SignatureViewRef>(null);
  const tecnicoSignatureRef = useRef<SignatureViewRef>(null);

  useEffect(() => {
    let isMounted = true;

    async function cargarServicio() {
      try {
        setError("");

        if (!id) {
          setError("No encontramos el servicio para generar el reporte.");
          return;
        }

        const data = await getServicio(id);

        if (isMounted) {
          setServicio(data);
          setNombreTecnico(data.Tecnico?.Nombre ?? "");
        }
      } catch {
        if (isMounted) {
          setError("No pudimos cargar el reporte del servicio.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    cargarServicio();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const equipos = servicio?.Equipos ?? [];
  const refaccionesSeleccionadas = useMemo<
    { RefaccionID: number; Cantidad: number; NombrePieza?: string }[]
  >(() => {
    try {
      const raw = params.refacciones;
      return raw ? JSON.parse(decodeURIComponent(raw)) : [];
    } catch {
      return [];
    }
  }, [params.refacciones]);
  const reportSummary = useMemo(
    () =>
      [
        observaciones.trim() ? "Observaciones finales" : null,
        proximoMeses ? `Proximo servicio: ${proximoMeses} meses` : null,
        refaccionesSeleccionadas.length > 0
          ? `Refacciones usadas: ${refaccionesSeleccionadas.length}`
          : null,
        firmaCliente && nombreCliente.trim() ? "Firma del cliente" : null,
        firmaTecnico && nombreTecnico.trim() ? "Firma del tecnico" : null,
      ].filter(Boolean),
    [observaciones, proximoMeses, refaccionesSeleccionadas, firmaCliente, nombreCliente, firmaTecnico, nombreTecnico]
  );

  async function confirmarFinalizacion() {
    if (!id || !servicio) return;

    const payload = buildPayload({
      observaciones,
      proximoMeses,
      nombreCliente,
      firmaCliente,
      nombreTecnico,
      firmaTecnico,
    });

    if (firmaCliente && !nombreCliente.trim()) {
      Alert.alert("Nombre requerido", "Captura el nombre del cliente que firma.");
      return;
    }

    if (firmaTecnico && !nombreTecnico.trim()) {
      Alert.alert("Nombre requerido", "Captura el nombre del tecnico que firma.");
      return;
    }

    Alert.alert(
      "Finalizar servicio",
      "Se enviara el reporte al backend y el servicio quedara finalizado.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Finalizar",
          onPress: async () => {
            setSubmitting(true);
            setError("");

            try {
              // 1. Registrar refacciones usadas
              if (refaccionesSeleccionadas.length > 0) {
                for (const ref of refaccionesSeleccionadas) {
                  await agregarRefaccionServicio(id, {
                    RefaccionID: ref.RefaccionID,
                    CantidadTecnico: ref.Cantidad,
                    Cambio: 1,
                  });
                }
              }

              // 2. Finalizar servicio
              await finalizarServicio(id, payload);
              Alert.alert("Servicio finalizado", "El reporte se envio correctamente.", [
                {
                  text: "Aceptar",
                  onPress: () => router.replace(`/servicio/${id}`),
                },
              ]);
            } catch (err) {
              const axiosError = err as AxiosError<ApiErrorResponse>;
              const message =
                axiosError.response?.data?.message ??
                "No pudimos finalizar el servicio.";
              setError(message);
              Alert.alert("Error", message);
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <Screen scroll={false}>
        <View style={styles.centerState}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.stateText}>Cargando reporte...</Text>
        </View>
      </Screen>
    );
  }

  if (error && !servicio) {
    return (
      <Screen scroll={false}>
        <View style={styles.centerState}>
          <Text style={styles.errorTitle}>Reporte no disponible</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Button label="Volver" onPress={() => router.back()} variant="secondary" />
        </View>
      </Screen>
    );
  }

  if (!servicio) return null;

  return (
    <>
      <Stack.Screen options={{ title: `Reporte #${servicio.ServicioID}` }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
        style={styles.keyboard}
      >
        <Screen scrollEnabled={!signatureFocused}>
          <View style={styles.header}>
            <Text style={styles.kicker}>Generacion de reporte</Text>
            <Text style={styles.title}>Servicio #{servicio.ServicioID}</Text>
            <View style={styles.headerMeta}>
              <Badge label={String(servicio.Estatus)} tone="info" />
              <Text style={styles.typeText}>{servicio.TipoServicio}</Text>
            </View>
          </View>

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Resumen del servicio</Text>
            <InfoRow label="Cliente" value={servicio.Cliente?.NombreComercio} />
            <InfoRow label="Sucursal" value={servicio.Sucursal?.NombreSucursal} />
            <InfoRow label="Direccion" value={servicio.Sucursal?.Direccion} />
            <InfoRow label="Tecnico" value={servicio.Tecnico?.Nombre} />
            <InfoRow label="Equipos" value={equipos.length} />
          </Card>

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Trabajo realizado</Text>
            <TextField
              label="Observaciones finales"
              multiline
              numberOfLines={5}
              onChangeText={setObservaciones}
              placeholder="Describe el trabajo realizado, hallazgos o pendientes."
              style={styles.textArea}
              textAlignVertical="top"
              value={observaciones}
            />

            <View style={styles.optionGroup}>
              <Text style={styles.fieldLabel}>Programar proximo servicio</Text>
              <View style={styles.optionGrid}>
                {PROXIMO_SERVICIO_OPTIONS.map((option) => {
                  const selected = proximoMeses === option.value;
                  return (
                    <Pressable
                      key={option.value || "none"}
                      onPress={() => setProximoMeses(option.value)}
                      style={[
                        styles.monthOption,
                        selected && styles.monthOptionSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.monthOptionText,
                          selected && styles.monthOptionTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Card>

          {refaccionesSeleccionadas.length > 0 && (
            <Card style={styles.section}>
              <Text style={styles.sectionTitle}>
                Refacciones usadas ({refaccionesSeleccionadas.length})
              </Text>
              <View style={styles.refaccionList}>
                {refaccionesSeleccionadas.map((r, i) => (
                  <Text key={i} style={styles.refaccionItem}>
                    • {r.NombrePieza || `Refacción #${r.RefaccionID}`} x
                    {r.Cantidad}
                  </Text>
                ))}
              </View>
            </Card>
          )}

          <SignatureCard
            label="Firma del cliente"
            nameLabel="Nombre del cliente"
            namePlaceholder="Nombre de quien firma"
            nameValue={nombreCliente}
            onClear={() => {
              clienteSignatureRef.current?.clearSignature();
              setFirmaCliente(null);
            }}
            onNameChange={setNombreCliente}
            onSignature={setFirmaCliente}
            onSignatureBlur={() => setSignatureFocused(false)}
            onSignatureFocus={() => setSignatureFocused(true)}
            penColor="#1a56db"
            signatureRef={clienteSignatureRef}
            signed={Boolean(firmaCliente)}
          />

          <SignatureCard
            label="Firma del tecnico"
            nameLabel="Nombre del tecnico"
            namePlaceholder="Nombre del tecnico"
            nameValue={nombreTecnico}
            onClear={() => {
              tecnicoSignatureRef.current?.clearSignature();
              setFirmaTecnico(null);
            }}
            onNameChange={setNombreTecnico}
            onSignature={setFirmaTecnico}
            onSignatureBlur={() => setSignatureFocused(false)}
            onSignatureFocus={() => setSignatureFocused(true)}
            penColor="#047857"
            signatureRef={tecnicoSignatureRef}
            signed={Boolean(firmaTecnico)}
          />

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Resumen de envio</Text>
            <View style={styles.summaryList}>
              {reportSummary.length === 0 ? (
                <Text style={styles.summaryText}>
                  Se finalizara sin datos adicionales.
                </Text>
              ) : (
                reportSummary.map((item) => (
                  <Text key={item} style={styles.summaryText}>
                    {item}
                  </Text>
                ))
              )}
            </View>
            <Text style={styles.noteText}>
              {refaccionesSeleccionadas.length > 0
                ? `${refaccionesSeleccionadas.length} refaccion(es) se registraran en el servicio.`
                : "No se seleccionaron refacciones para este servicio."}
            </Text>
          </Card>

          {error ? <Text style={styles.inlineError}>{error}</Text> : null}

          <View style={styles.footer}>
            <Button
              disabled={submitting}
              label={submitting ? "Enviando reporte..." : "Finalizar servicio"}
              onPress={confirmarFinalizacion}
            />
            <Button
              disabled={submitting}
              label="Volver"
              onPress={() => router.back()}
              variant="secondary"
            />
          </View>
        </Screen>
      </KeyboardAvoidingView>
    </>
  );
}

function SignatureCard({
  label,
  nameLabel,
  namePlaceholder,
  nameValue,
  onClear,
  onNameChange,
  onSignature,
  onSignatureBlur,
  onSignatureFocus,
  penColor,
  signatureRef,
  signed,
}: {
  label: string;
  nameLabel: string;
  namePlaceholder: string;
  nameValue: string;
  onClear: () => void;
  onNameChange: (value: string) => void;
  onSignature: (signature: string) => void;
  onSignatureBlur: () => void;
  onSignatureFocus: () => void;
  penColor: string;
  signatureRef: React.RefObject<SignatureViewRef | null>;
  signed: boolean;
}) {
  return (
    <Card style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{label}</Text>
        <Text style={[styles.signatureState, signed && styles.signatureStateOk]}>
          {signed ? "Capturada" : "Pendiente"}
        </Text>
      </View>

      <TextField
        autoCapitalize="words"
        label={nameLabel}
        onChangeText={onNameChange}
        placeholder={namePlaceholder}
        value={nameValue}
      />

      <View
        onTouchCancel={onSignatureBlur}
        onTouchEnd={onSignatureBlur}
        onTouchStart={onSignatureFocus}
        style={styles.signatureBox}
      >
        <SignatureScreen
          autoClear={false}
          backgroundColor={colors.white}
          clearText="Limpiar"
          confirmText="Guardar"
          descriptionText=""
          onBegin={onSignatureFocus}
          onEnd={onSignatureBlur}
          onEmpty={() => Alert.alert("Firma vacia", "Captura la firma antes de guardar.")}
          onOK={onSignature}
          penColor={penColor}
          ref={signatureRef}
          webStyle={SIGNATURE_STYLE}
        />
      </View>

      <View style={styles.signatureActions}>
        <Button label="Limpiar firma" onPress={onClear} variant="secondary" />
        <Button label="Guardar firma" onPress={() => signatureRef.current?.readSignature()} />
      </View>
    </Card>
  );
}

function buildPayload({
  observaciones,
  proximoMeses,
  nombreCliente,
  firmaCliente,
  nombreTecnico,
  firmaTecnico,
}: {
  observaciones: string;
  proximoMeses: string;
  nombreCliente: string;
  firmaCliente: string | null;
  nombreTecnico: string;
  firmaTecnico: string | null;
}): FinalizarServicioPayload {
  const payload: FinalizarServicioPayload = {};
  const cleanObservaciones = observaciones.trim();
  const cleanNombreCliente = nombreCliente.trim();
  const cleanNombreTecnico = nombreTecnico.trim();

  if (cleanObservaciones) {
    payload.ObservacionesDespues = cleanObservaciones;
  }

  if (proximoMeses) {
    payload.ProximoServicioMeses = parseInt(proximoMeses, 10);
  }

  if (firmaCliente && cleanNombreCliente) {
    payload.FirmaCliente = {
      NombreFirmante: cleanNombreCliente,
      FirmaData: firmaCliente,
    };
  }

  if (firmaTecnico && cleanNombreTecnico) {
    payload.FirmaTecnico = {
      NombreFirmante: cleanNombreTecnico,
      FirmaData: firmaTecnico,
    };
  }

  return payload;
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || "No registrado"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  stateText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: "700",
  },
  errorTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  errorText: {
    color: colors.dangerText,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
    textAlign: "center",
  },
  header: {
    gap: spacing.sm,
  },
  kicker: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
    lineHeight: 36,
  },
  headerMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  typeText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "800",
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
  },
  infoRow: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  infoValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21,
  },
  textArea: {
    minHeight: 120,
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  optionGroup: {
    gap: spacing.sm,
  },
  optionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  monthOption: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  monthOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceMuted,
  },
  monthOptionText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "800",
  },
  monthOptionTextSelected: {
    color: colors.primary,
  },
  signatureState: {
    color: colors.warningText,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  signatureStateOk: {
    color: colors.successText,
  },
  signatureBox: {
    height: 190,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
  },
  signatureActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  summaryList: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    gap: spacing.xs,
  },
  summaryText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 19,
  },
  noteText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 18,
  },
  inlineError: {
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20,
  },
  footer: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  refaccionList: {
    gap: spacing.xs,
  },
  refaccionItem: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
});

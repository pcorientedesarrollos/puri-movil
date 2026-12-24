import { AxiosError } from "axios";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Dialog, Portal, Text, useTheme } from "react-native-paper";

import { EquiposTrabajados, Nota, ResumenInsumos } from "@/components/resumen-reporte";
import { fechaKey, fechaLargaConAnio } from "@/services/rutas";
import { getReporte, ReporteServicio } from "@/services/servicios";

function terminadoTexto(instante: string) {
  const fecha = new Date(instante);
  const hora = `${String(fecha.getHours()).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}`;
  return `${fechaLargaConAnio(fechaKey(fecha))}, ${hora}`;
}

/** The report of a REALIZADO service, read-only. Mount it to open it: every opening loads the current report. */
export function VerReporte({ idServicio, onCerrar }: { idServicio: string; onCerrar: () => void }) {
  const [reporte, setReporte] = useState<ReporteServicio | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    () =>
      getReporte(idServicio)
        .then(setReporte)
        .catch((err: AxiosError<{ message?: string }>) =>
          setError(err.response?.data?.message ?? "No se pudo cargar el reporte."),
        ),
    [idServicio],
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <Portal>
      <Dialog onDismiss={onCerrar} style={styles.dialogo} visible>
        <Dialog.Title>Reporte del servicio</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          {reporte ? (
            <ScrollView contentContainerStyle={styles.contenido}>
              <Contenido reporte={reporte} />
            </ScrollView>
          ) : (
            <View style={styles.espera}>
              {error ? (
                <>
                  <Text style={styles.error} variant="bodyLarge">
                    {error}
                  </Text>
                  <Button
                    mode="contained-tonal"
                    onPress={() => {
                      setError(null);
                      cargar();
                    }}
                  >
                    Reintentar
                  </Button>
                </>
              ) : (
                <ActivityIndicator />
              )}
            </View>
          )}
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onCerrar}>Cerrar</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function Contenido({ reporte }: { reporte: ReporteServicio }) {
  const { colors } = useTheme();
  const { firma } = reporte;
  return (
    <>
      {reporte.terminadoEn ? (
        <Seccion titulo="Terminado">
          <Text variant="bodyLarge">{terminadoTexto(reporte.terminadoEn)}</Text>
        </Seccion>
      ) : null}
      {reporte.tipoServicio.toUpperCase() === "INSTALACION" ? (
        <Seccion titulo="Equipos del servicio">
          <Text variant="bodyLarge">
            {reporte.equipos.map((e) => `${e.nombre}${e.serie ? ` · Serie ${e.serie}` : ""}`).join("\n") || "Ninguno"}
          </Text>
        </Seccion>
      ) : null}
      <Seccion titulo="Equipos y refacciones">
        <EquiposTrabajados equipos={reporte.trabajo} />
      </Seccion>
      <Seccion titulo="Insumos">
        <ResumenInsumos insumos={reporte.insumos} />
      </Seccion>
      <Seccion titulo="Observaciones">
        <Nota titulo="Antes del servicio">{reporte.observacionesAntes || "Sin observaciones"}</Nota>
        <Nota titulo="Después del servicio">{reporte.observaciones || "Sin observaciones"}</Nota>
      </Seccion>
      <Seccion titulo="Firma del cliente">
        {firma.imagen ? (
          <Image
            accessibilityLabel="Firma del cliente"
            resizeMode="contain"
            source={{ uri: firma.imagen }}
            style={[styles.firma, { borderColor: colors.outlineVariant }]}
          />
        ) : null}
        <Text variant="bodyLarge">{firma.nombre || (firma.imagen ? "" : "Sin firma")}</Text>
      </Seccion>
    </>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={styles.seccion}>
      <Text variant="titleMedium">{titulo}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  dialogo: {
    maxHeight: "85%",
  },
  area: {
    paddingHorizontal: 0,
  },
  contenido: {
    gap: 24,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  espera: {
    alignItems: "center",
    gap: 16,
    padding: 32,
  },
  error: {
    textAlign: "center",
  },
  seccion: {
    gap: 8,
  },
  firma: {
    height: 160,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: "#ffffff",
  },
});

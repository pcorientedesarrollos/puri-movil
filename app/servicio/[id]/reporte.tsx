import { MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { AxiosError } from "axios";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Platform, ScrollView, StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  HelperText,
  IconButton,
  Portal,
  ProgressBar,
  Surface,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Buscador, FirmaPad, Stepper } from "@/components/reporte";
import { fechaLarga } from "@/services/rutas";
import { CapturaServicio, finalizarServicio, getCaptura } from "@/services/servicios";

const PASOS = [
  "Refacciones",
  "Insumos",
  "Observaciones y próximo servicio",
  "Resumen",
  "Firma del cliente",
  "Confirmar servicio",
];
const PASO_FIRMA = 4;
const PASO_CONFIRMAR = 5;
const PROXIMO_EN_MESES = [1, 2, 3, 4, 6, 12];

type Accion = "cambio" | "limpieza" | "verificacion";
const ACCIONES: { clave: Accion; nombre: string; icono: string }[] = [
  { clave: "cambio", nombre: "Cambio", icono: "swap-horizontal" },
  { clave: "limpieza", nombre: "Limpieza", icono: "water-outline" },
  { clave: "verificacion", nombre: "Verificación", icono: "check-circle-outline" },
];

/** What was done to one part of one unit. */
type Trabajo = {
  idEquipoDetalleSerie: number;
  idEquipoSerie: number;
  idRefaccion: number;
  nombre: string;
  equipo: string | null;
  /** How many of this part the unit carries, as a reference only. */
  enEquipo: number;
  cambio: boolean;
  limpieza: boolean;
  verificacion: boolean;
  cantidad: number;
};

type Insumo = { idRefaccion: number; nombre: string; cantidad: number };

function sumarMeses(fecha: string, meses: number) {
  const [y, m, d] = fecha.split("-").map(Number);
  const destino = new Date(y, m - 1 + meses, 1);
  const ultimoDia = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  destino.setDate(Math.min(d, ultimoDia));
  return aFecha(destino);
}

function aFecha(fecha: Date) {
  const mm = String(fecha.getMonth() + 1).padStart(2, "0");
  const dd = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mm}-${dd}`;
}

function deFecha(fecha: string, hora = "00:00") {
  const [y, m, d] = fecha.split("-").map(Number);
  const [hh, mi] = hora.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mi);
}

function accionesTexto(trabajo: Trabajo) {
  return ACCIONES.filter((a) => trabajo[a.clave])
    .map((a) => (a.clave === "cambio" ? `Cambio × ${trabajo.cantidad}` : a.nombre))
    .join(" · ");
}

export default function ReporteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [captura, setCaptura] = useState<CapturaServicio | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [instalados, setInstalados] = useState<number[]>([]);
  const [trabajos, setTrabajos] = useState<Trabajo[]>([]);
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [observaciones, setObservaciones] = useState("");
  const [proximaFecha, setProximaFecha] = useState("");
  const [proximaHora, setProximaHora] = useState("09:00");
  const [nombreFirma, setNombreFirma] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [buscador, setBuscador] = useState<"refaccion" | "insumo" | null>(null);
  const [parteElegida, setParteElegida] = useState<number | null>(null);
  const [selectorIos, setSelectorIos] = useState<"date" | "time" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);


  useEffect(() => {
    getCaptura(id)
      .then((data) => {
        setCaptura(data);
        // The office usually links the units when scheduling; without that, offer every free one.
        const libres = data.equipos.filter((e) => !e.instalado || e.enServicio);
        const ligados = libres.filter((e) => e.enServicio);
        setInstalados((ligados.length ? ligados : libres).map((e) => e.idEquipoSerie));
        setObservaciones(data.observaciones ?? "");
        setProximaFecha(data.proximaFecha ?? "");
      })
      .catch((err: AxiosError<{ message?: string }>) =>
        setErrorCarga(err.response?.data?.message ?? "No se pudo cargar el reporte.")
      );
  }, [id]);

  function retroceder() {
    setAviso(null);
    // The signature pad remounts blank, so the stored signature must go with it.
    if (paso === PASO_CONFIRMAR) setFirma(null);
    setPaso(paso - 1);
  }

  // Back (header or phone button) goes to the previous step instead of leaving the report.
  const liberarSalida = usePreventRemove(paso > 0, retroceder);

  if (!captura) {
    return (
      <View style={styles.centro}>
        <Stack.Screen options={{ title: "Reporte" }} />
        {errorCarga ? (
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
            {errorCarga}
          </Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  if (captura.bloqueo) {
    return (
      <View style={styles.centro}>
        <Stack.Screen options={{ title: "Reporte" }} />
        <Text style={styles.bloqueo} variant="bodyLarge">
          {captura.bloqueo}
        </Text>
        <Button mode="contained-tonal" onPress={() => router.back()}>
          Volver
        </Button>
      </View>
    );
  }

  const variosEquipos = captura.equipos.length > 1;
  const esInstalacion = captura.tipoServicio.toUpperCase() === "INSTALACION";
  const equiposLibres = captura.equipos.filter((e) => !e.instalado || e.enServicio);
  const nombreEquipo = (e: { nombreEquipo: string; noSerie: string }) =>
    `${e.nombreEquipo}${e.noSerie ? ` · Serie ${e.noSerie}` : ""}`;
  const instaladosTexto =
    captura.equipos
      .filter((e) => instalados.includes(e.idEquipoSerie))
      .map(nombreEquipo)
      .join("\n") || "Ninguno";

  // ---- Inventory: part changes and supplies come out of the same stock ----
  function existencia(idRefaccion: number) {
    return captura?.inventario.find((i) => i.idRefaccion === idRefaccion)?.cantidad ?? 0;
  }

  function usado(idRefaccion: number, excepto: string) {
    const enCambios = trabajos
      .filter((t) => t.cambio && t.idRefaccion === idRefaccion && `r${t.idEquipoDetalleSerie}` !== excepto)
      .reduce((total, t) => total + t.cantidad, 0);
    const enInsumos = insumos
      .filter((i) => i.idRefaccion === idRefaccion && `i${i.idRefaccion}` !== excepto)
      .reduce((total, i) => total + i.cantidad, 0);
    return enCambios + enInsumos;
  }

  function disponible(idRefaccion: number, clave: string) {
    return existencia(idRefaccion) - usado(idRefaccion, clave);
  }

  // ---- Parts ----
  const partes = captura.equipos.flatMap((equipo) =>
    equipo.refacciones.map((r) => ({
      ...r,
      idEquipoSerie: equipo.idEquipoSerie,
      equipo: nombreEquipo(equipo),
    }))
  );
  const parte = partes.find((p) => p.idEquipoDetalleSerie === parteElegida) ?? null;

  function agregarTrabajo(accion: Accion) {
    if (!parte) return;
    setTrabajos((actual) => [
      ...actual,
      {
        idEquipoDetalleSerie: parte.idEquipoDetalleSerie,
        idEquipoSerie: parte.idEquipoSerie,
        idRefaccion: parte.idRefaccion,
        nombre: parte.refaccion,
        equipo: variosEquipos ? parte.equipo : null,
        enEquipo: parte.cantidadEquipo,
        cambio: accion === "cambio",
        limpieza: accion === "limpieza",
        verificacion: accion === "verificacion",
        cantidad: 1,
      },
    ]);
    setParteElegida(null);
    setAviso(null);
  }

  function editarTrabajo(idEquipoDetalleSerie: number, cambios: Partial<Trabajo>) {
    setTrabajos((actual) =>
      actual.map((t) => (t.idEquipoDetalleSerie === idEquipoDetalleSerie ? { ...t, ...cambios } : t))
    );
    setAviso(null);
  }

  // ---- Supplies ----
  function agregarInsumo(idRefaccion: number) {
    const item = captura?.inventario.find((i) => i.idRefaccion === idRefaccion);
    if (!item) return;
    setInsumos((actual) => [...actual, { idRefaccion, nombre: item.refaccion, cantidad: 1 }]);
    setBuscador(null);
    setAviso(null);
  }

  function editarInsumo(idRefaccion: number, cantidad: number) {
    setInsumos((actual) => actual.map((i) => (i.idRefaccion === idRefaccion ? { ...i, cantidad } : i)));
    setAviso(null);
  }

  // ---- Next service ----
  function elegirFecha(modo: "date" | "time") {
    if (Platform.OS !== "android") {
      setSelectorIos(modo);
      return;
    }
    DateTimePickerAndroid.open({
      design: "material",
      firstDayOfWeek: 1,
      is24Hour: true,
      minimumDate: modo === "date" ? new Date() : undefined,
      mode: modo,
      onChange: (evento, valor) => {
        if (evento.type === "set" && valor) guardarFecha(modo, valor);
      },
      value: deFecha(proximaFecha || aFecha(new Date()), proximaHora),
    });
  }

  function guardarFecha(modo: "date" | "time", valor: Date) {
    if (modo === "date") setProximaFecha(aFecha(valor));
    else setProximaHora(`${String(valor.getHours()).padStart(2, "0")}:${String(valor.getMinutes()).padStart(2, "0")}`);
    setAviso(null);
  }

  const base = captura.fechaServicio ?? aFecha(new Date());

  // ---- Validation per step ----
  function problemaDelPaso(): string | null {
    if (paso === 0) {
      if (esInstalacion && instalados.length === 0) return "Marca al menos un equipo instalado.";
      if (trabajos.some((t) => !t.cambio && !t.limpieza && !t.verificacion)) {
        return "Elige qué le hiciste a cada refacción, o quítala.";
      }
    }
    if (paso <= 1) {
      const sinExistencia = [...trabajos.filter((t) => t.cambio), ...insumos].find(
        (item) => usado(item.idRefaccion, "") > existencia(item.idRefaccion)
      );
      if (sinExistencia) return `No tienes suficiente ${sinExistencia.nombre} en tu inventario.`;
    }
    if (paso === 2 && (!proximaFecha || !proximaHora)) return "Elige la fecha y la hora del próximo servicio.";
    if (paso === PASO_FIRMA) {
      if (!nombreFirma.trim()) return "Escribe el nombre de quien recibe.";
      if (!firma) return "Falta la firma del cliente.";
    }
    return null;
  }

  function siguiente() {
    const problema = problemaDelPaso();
    if (problema) {
      setAviso(problema);
      return;
    }
    setAviso(null);
    if (paso < PASOS.length - 1) setPaso(paso + 1);
    else enviar();
  }

  function enviar() {
    if (!captura || !firma) return;
    setEnviando(true);
    finalizarServicio(id, {
      equiposInstalados: esInstalacion ? instalados : undefined,
      renglones: trabajos.map((t) => ({
        idEquipoSerie: t.idEquipoSerie,
        idEquipoDetalleSerie: t.idEquipoDetalleSerie,
        idRefaccion: t.idRefaccion,
        cambio: t.cambio,
        cantidad: t.cambio ? t.cantidad : null,
        limpieza: t.limpieza,
        verificacion: t.verificacion,
      })),
      insumos: insumos.map(({ idRefaccion, cantidad }) => ({ idRefaccion, cantidad })),
      observacionesAntes: captura.observacionesAntes,
      observaciones: observaciones.trim(),
      proximo: { fecha: proximaFecha, hora: proximaHora },
      firma: { nombre: nombreFirma.trim(), imagen: firma },
    })
      .then(() => {
        liberarSalida();
        setEnviado(true);
      })
      .catch((err: AxiosError<{ message?: string }>) =>
        setAviso(err.response?.data?.message ?? "No se pudo enviar el reporte. Revisa tu conexión.")
      )
      .finally(() => setEnviando(false));
  }

  const ultimo = paso === PASOS.length - 1;

  if (enviado) {
    const descontado = new Map<string, number>();
    trabajos
      .filter((t) => t.cambio)
      .forEach((t) => descontado.set(t.nombre, (descontado.get(t.nombre) ?? 0) + t.cantidad));
    insumos.forEach((i) => descontado.set(i.nombre, (descontado.get(i.nombre) ?? 0) + i.cantidad));

    return (
      <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: "Reporte enviado", headerBackVisible: false }} />
        <ScrollView contentContainerStyle={styles.exito}>
          <View style={[styles.exitoIcono, { backgroundColor: "#e6f5ea" }]}>
            <MaterialCommunityIcons color="#248a3d" name="check-bold" size={56} />
          </View>
          <Text style={styles.exitoTitulo} variant="headlineSmall">
            Servicio realizado
          </Text>
          <Text style={[styles.exitoTexto, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
            {captura.cliente}
          </Text>

          <Card mode="outlined" style={styles.exitoCard}>
            <View style={styles.cardContenido}>
              <Text style={{ color: colors.onSurfaceVariant }} variant="labelLarge">
                Próximo servicio
              </Text>
              <Text variant="bodyLarge">{`${fechaLarga(proximaFecha)} · ${proximaHora}`}</Text>
            </View>
          </Card>
          {descontado.size > 0 ? (
            <Card mode="outlined" style={styles.exitoCard}>
              <View style={styles.cardContenido}>
                <Text style={{ color: colors.onSurfaceVariant }} variant="labelLarge">
                  Se descontó de tu inventario
                </Text>
                {Array.from(descontado).map(([nombre, cantidad]) => (
                  <Text key={nombre} variant="bodyLarge">
                    {nombre} × {cantidad}
                  </Text>
                ))}
              </View>
            </Card>
          ) : null}
        </ScrollView>
        <Surface elevation={2} style={[styles.barra, { paddingBottom: insets.bottom + 12 }]}>
          <Button contentStyle={styles.botonContenido} mode="contained" onPress={() => router.back()}>
            Listo
          </Button>
        </Surface>
      </View>
    );
  }

  return (
    <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Reporte" }} />
      <ProgressBar progress={(paso + 1) / PASOS.length} />
      <Text style={[styles.paso, { color: colors.onSurfaceVariant }]} variant="labelLarge">
        Paso {paso + 1} de {PASOS.length}
      </Text>
      <Text style={styles.tituloPaso} variant="headlineSmall">
        {paso === 0 && esInstalacion ? "Equipos y refacciones" : PASOS[paso]}
      </Text>

      {paso === PASO_FIRMA ? (
        <View style={styles.firmaPaso}>
          <TextInput
            autoCapitalize="words"
            label="Nombre de quien recibe"
            mode="outlined"
            onChangeText={(texto) => {
              setNombreFirma(texto);
              setAviso(null);
            }}
            style={styles.campo}
            value={nombreFirma}
          />
          <FirmaPad
            onFirma={(imagen) => {
              setFirma(imagen);
              setAviso(null);
            }}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          {paso === 0 ? (
            <>
              {esInstalacion ? (
                <>
                  <Text style={styles.subtitulo} variant="titleMedium">
                    Equipos instalados
                  </Text>
                  <Card mode="outlined" style={styles.card}>
                    {equiposLibres.length === 0 ? (
                      <Text style={[styles.cardContenido, { color: colors.onSurfaceVariant }]} variant="bodyMedium">
                        Este contrato no tiene equipos por instalar.
                      </Text>
                    ) : (
                      equiposLibres.map((e) => (
                        <Checkbox.Item
                          key={e.idEquipoSerie}
                          label={nombreEquipo(e)}
                          onPress={() => {
                            setInstalados((actual) =>
                              actual.includes(e.idEquipoSerie)
                                ? actual.filter((x) => x !== e.idEquipoSerie)
                                : [...actual, e.idEquipoSerie]
                            );
                            setAviso(null);
                          }}
                          position="leading"
                          labelStyle={styles.equipoEtiqueta}
                          status={instalados.includes(e.idEquipoSerie) ? "checked" : "unchecked"}
                        />
                      ))
                    )}
                  </Card>
                  <Text style={styles.subtitulo} variant="titleMedium">
                    Refacciones
                  </Text>
                </>
              ) : null}
              {trabajos.map((t) => {
                const clave = `r${t.idEquipoDetalleSerie}`;
                const libre = disponible(t.idRefaccion, clave);
                return (
                  <Card key={clave} mode="outlined" style={styles.card}>
                    <View style={styles.cardContenido}>
                      <View style={styles.cardCabecera}>
                        <View style={styles.cardTexto}>
                          <Text variant="titleMedium">{t.nombre}</Text>
                          {t.equipo ? (
                            <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
                              {t.equipo}
                            </Text>
                          ) : null}
                        </View>
                        <IconButton
                          accessibilityLabel={`Quitar ${t.nombre}`}
                          icon="close"
                          onPress={() =>
                            setTrabajos((actual) => actual.filter((x) => x.idEquipoDetalleSerie !== t.idEquipoDetalleSerie))
                          }
                        />
                      </View>
                      <View style={styles.chips}>
                        {ACCIONES.map((a) => (
                          <Chip
                            key={a.clave}
                            onPress={() => editarTrabajo(t.idEquipoDetalleSerie, { [a.clave]: !t[a.clave] })}
                            selected={t[a.clave]}
                            showSelectedOverlay
                          >
                            {a.nombre}
                          </Chip>
                        ))}
                      </View>
                      {t.cambio ? (
                        <View style={styles.cantidad}>
                          <View>
                            <Text style={{ color: libre < 1 ? colors.error : colors.onSurfaceVariant }} variant="bodyMedium">
                              {libre < 1 ? "Sin existencia en tu inventario" : `En tu inventario: ${existencia(t.idRefaccion)}`}
                            </Text>
                            {t.enEquipo > 0 ? (
                              <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                                El equipo lleva {t.enEquipo}
                              </Text>
                            ) : null}
                          </View>
                          <Stepper
                            maximo={Math.max(1, libre)}
                            onCambio={(cantidad) => editarTrabajo(t.idEquipoDetalleSerie, { cantidad })}
                            valor={t.cantidad}
                          />
                        </View>
                      ) : null}
                    </View>
                  </Card>
                );
              })}
              <Button
                contentStyle={styles.botonContenido}
                icon="plus"
                mode={trabajos.length === 0 ? "contained-tonal" : "outlined"}
                onPress={() => setBuscador("refaccion")}
              >
                Agregar refacción
              </Button>
            </>
          ) : null}

          {paso === 1 ? (
            <>
              {insumos.map((insumo) => {
                const libre = disponible(insumo.idRefaccion, `i${insumo.idRefaccion}`);
                return (
                  <Card key={insumo.idRefaccion} mode="outlined" style={styles.card}>
                    <View style={styles.cardContenido}>
                      <View style={styles.cardCabecera}>
                        <View style={styles.cardTexto}>
                          <Text variant="titleMedium">{insumo.nombre}</Text>
                          <Text style={{ color: libre < 1 ? colors.error : colors.onSurfaceVariant }} variant="bodyMedium">
                            {libre < 1 ? "Sin existencia en tu inventario" : `En tu inventario: ${existencia(insumo.idRefaccion)}`}
                          </Text>
                        </View>
                        <Stepper
                          maximo={Math.max(1, libre)}
                          onCambio={(cantidad) => editarInsumo(insumo.idRefaccion, cantidad)}
                          valor={insumo.cantidad}
                        />
                        <IconButton
                          accessibilityLabel={`Quitar ${insumo.nombre}`}
                          icon="close"
                          onPress={() => setInsumos((actual) => actual.filter((i) => i.idRefaccion !== insumo.idRefaccion))}
                        />
                      </View>
                    </View>
                  </Card>
                );
              })}
              <Button
                contentStyle={styles.botonContenido}
                icon="plus"
                mode={insumos.length === 0 ? "contained-tonal" : "outlined"}
                onPress={() => setBuscador("insumo")}
              >
                Agregar insumo
              </Button>
            </>
          ) : null}

          {paso === 2 ? (
            <>
              <TextInput
                label="Observaciones"
                mode="outlined"
                multiline
                numberOfLines={4}
                onChangeText={setObservaciones}
                style={styles.campo}
                value={observaciones}
              />
              <Text style={styles.subtitulo} variant="titleMedium">
                Próximo servicio
              </Text>
              <View style={styles.chips}>
                {PROXIMO_EN_MESES.map((meses) => {
                  const fecha = sumarMeses(base, meses);
                  return (
                    <Chip
                      key={meses}
                      onPress={() => {
                        setProximaFecha(fecha);
                        setAviso(null);
                      }}
                      selected={proximaFecha === fecha}
                      showSelectedOverlay
                    >
                      {meses === 1 ? "1 mes" : meses === 12 ? "1 año" : `${meses} meses`}
                    </Chip>
                  );
                })}
              </View>
              <View style={styles.fechaHora}>
                <Button
                  contentStyle={styles.botonContenido}
                  icon="calendar"
                  mode="outlined"
                  onPress={() => elegirFecha("date")}
                  style={styles.fecha}
                >
                  {proximaFecha ? fechaLarga(proximaFecha) : "Elegir fecha"}
                </Button>
                <Button
                  contentStyle={styles.botonContenido}
                  icon="clock-outline"
                  mode="outlined"
                  onPress={() => elegirFecha("time")}
                >
                  {proximaHora}
                </Button>
              </View>
              {selectorIos ? (
                <DateTimePicker
                  mode={selectorIos}
                  onChange={(evento, valor) => {
                    setSelectorIos(null);
                    if (evento.type === "set" && valor) guardarFecha(selectorIos, valor);
                  }}
                  value={deFecha(proximaFecha || aFecha(new Date()), proximaHora)}
                />
              ) : null}
            </>
          ) : null}

          {paso === 3 ? (
            <>
              {esInstalacion ? (
                <Resumen onEditar={() => setPaso(0)} titulo="Equipos instalados">
                  {instaladosTexto}
                </Resumen>
              ) : null}
              <Resumen onEditar={() => setPaso(0)} titulo="Refacciones">
                {trabajos.length === 0 ? "Ninguna" : trabajos.map((t) => `${t.nombre}: ${accionesTexto(t)}`).join("\n")}
              </Resumen>
              <Resumen onEditar={() => setPaso(1)} titulo="Insumos">
                {insumos.length === 0 ? "Ninguno" : insumos.map((i) => `${i.nombre} × ${i.cantidad}`).join("\n")}
              </Resumen>
              <Resumen onEditar={() => setPaso(2)} titulo="Próximo servicio">
                {`${fechaLarga(proximaFecha)} · ${proximaHora}`}
              </Resumen>
              <Resumen onEditar={() => setPaso(2)} titulo="Observaciones">
                {observaciones.trim() || "Sin observaciones"}
              </Resumen>
            </>
          ) : null}

          {paso === PASO_CONFIRMAR ? (
            <>
              <Resumen titulo="Cliente">{captura.cliente}</Resumen>
              {esInstalacion ? <Resumen titulo="Equipos instalados">{instaladosTexto}</Resumen> : null}
              <Resumen titulo="Refacciones">
                {trabajos.length === 0 ? "Ninguna" : trabajos.map((t) => `${t.nombre}: ${accionesTexto(t)}`).join("\n")}
              </Resumen>
              <Resumen titulo="Insumos">
                {insumos.length === 0 ? "Ninguno" : insumos.map((i) => `${i.nombre} × ${i.cantidad}`).join("\n")}
              </Resumen>
              <Resumen titulo="Observaciones antes del servicio">
                {captura.observacionesAntes?.trim() || "Sin observaciones"}
              </Resumen>
              <Resumen titulo="Observaciones después del servicio">
                {observaciones.trim() || "Sin observaciones"}
              </Resumen>
              <Card mode="outlined" style={styles.card}>
                <View style={styles.cardContenido}>
                  <Text style={[styles.firmaEtiqueta, { color: colors.onSurfaceVariant }]} variant="labelLarge">
                    Firma del cliente
                  </Text>
                  {firma ? (
                    <Image
                      resizeMode="contain"
                      source={{ uri: firma }}
                      style={[styles.firmaImagen, { borderColor: colors.outlineVariant }]}
                    />
                  ) : null}
                  <Text variant="bodyLarge">{nombreFirma.trim()}</Text>
                </View>
              </Card>
            </>
          ) : null}
        </ScrollView>
      )}

      <Surface elevation={2} style={[styles.barra, { paddingBottom: insets.bottom + 12 }]}>
        {aviso ? (
          <HelperText style={styles.aviso} type="error" visible>
            {aviso}
          </HelperText>
        ) : null}
        <View style={styles.botones}>
          {paso > 0 ? (
            <Button
              contentStyle={styles.botonContenido}
              disabled={enviando}
              mode="outlined"
              onPress={retroceder}
              style={styles.boton}
            >
              Atrás
            </Button>
          ) : null}
          <Button
            contentStyle={styles.botonContenido}
            disabled={enviando}
            icon={ultimo ? "check" : undefined}
            loading={enviando}
            mode="contained"
            onPress={siguiente}
            style={styles.boton}
          >
            {ultimo ? "Confirmar" : paso === 3 ? "Pasar a firma" : "Siguiente"}
          </Button>
        </View>
      </Surface>

      <Buscador
        onCerrar={() => setBuscador(null)}
        onElegir={(clave) => {
          setBuscador(null);
          setParteElegida(Number(clave));
        }}
        opciones={partes
          .filter((p) => !trabajos.some((t) => t.idEquipoDetalleSerie === p.idEquipoDetalleSerie))
          .sort((a, b) => Number(b.visible ?? false) - Number(a.visible ?? false))
          .map((p) => ({
            clave: String(p.idEquipoDetalleSerie),
            titulo: p.refaccion,
            detalle: variosEquipos ? p.equipo : undefined,
            grupo: p.visible ? "Status global" : "Refacciones del equipo",
          }))}
        titulo="Agregar refacción"
        vacio="Ya agregaste todas las refacciones de este servicio."
        visible={buscador === "refaccion"}
      />
      <Buscador
        onCerrar={() => setBuscador(null)}
        onElegir={(clave) => agregarInsumo(Number(clave))}
        opciones={captura.inventario
          .filter((i) => i.cantidad > 0 && !insumos.some((x) => x.idRefaccion === i.idRefaccion))
          .map((i) => ({ clave: String(i.idRefaccion), titulo: i.refaccion, detalle: `En tu inventario: ${i.cantidad}` }))}
        titulo="Agregar insumo"
        vacio="No tienes insumos disponibles en tu inventario."
        visible={buscador === "insumo"}
      />

      <Portal>
        <Dialog onDismiss={() => setParteElegida(null)} visible={parte !== null}>
          <Dialog.Title>{parte?.refaccion}</Dialog.Title>
          <Dialog.Content style={styles.acciones}>
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
              ¿Qué le hiciste?
            </Text>
            {ACCIONES.map((a) => (
              <Button
                contentStyle={styles.botonContenido}
                icon={a.icono}
                key={a.clave}
                mode="contained-tonal"
                onPress={() => agregarTrabajo(a.clave)}
              >
                {a.nombre}
              </Button>
            ))}
          </Dialog.Content>
        </Dialog>
      </Portal>
    </View>
  );
}

function Resumen({ titulo, children, onEditar }: { titulo: string; children: string; onEditar?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card mode="outlined" style={styles.card}>
      <View style={styles.cardContenido}>
        <View style={styles.cardCabecera}>
          <Text style={[styles.cardTexto, { color: colors.onSurfaceVariant }]} variant="labelLarge">
            {titulo}
          </Text>
          {onEditar ? (
            <Button compact onPress={onEditar}>
              Editar
            </Button>
          ) : null}
        </View>
        <Text variant="bodyLarge">{children}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  bloqueo: {
    textAlign: "center",
  },
  equipoEtiqueta: {
    textAlign: "left",
  },
  pantalla: {
    flex: 1,
  },
  paso: {
    marginTop: 16,
    marginHorizontal: 16,
  },
  tituloPaso: {
    marginHorizontal: 16,
    marginBottom: 12,
  },
  contenido: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  firmaPaso: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  card: {
    marginBottom: 12,
  },
  cardContenido: {
    padding: 16,
    paddingTop: 8,
    gap: 8,
  },
  cardCabecera: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardTexto: {
    flex: 1,
    paddingTop: 8,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  cantidad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  campo: {
    marginBottom: 16,
  },
  subtitulo: {
    marginBottom: 8,
  },
  fechaHora: {
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
  },
  fecha: {
    flex: 1,
  },
  botonContenido: {
    height: 48,
  },
  barra: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  aviso: {
    paddingHorizontal: 0,
    marginBottom: 4,
  },
  botones: {
    flexDirection: "row",
    gap: 8,
  },
  boton: {
    flex: 1,
  },
  acciones: {
    gap: 8,
  },
  firmaEtiqueta: {
    paddingTop: 8,
  },
  firmaImagen: {
    height: 160,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: "#ffffff",
  },
  exito: {
    alignItems: "center",
    padding: 24,
    paddingTop: 48,
  },
  exitoIcono: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  exitoTitulo: {
    textAlign: "center",
  },
  exitoTexto: {
    textAlign: "center",
    marginTop: 4,
    marginBottom: 24,
  },
  exitoCard: {
    alignSelf: "stretch",
    marginBottom: 12,
  },
});

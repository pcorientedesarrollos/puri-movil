import { MaterialCommunityIcons } from "@expo/vector-icons";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { AxiosError } from "axios";
import { router, Stack, useLocalSearchParams, usePreventRemove } from "expo-router";
import { ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import {
  ActivityIndicator,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  Divider,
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
import { borrarBorrador, guardarBorrador, leerBorrador } from "@/services/borrador";
import { alCambiarEnvios, encolarEnvio, esFaltaDeConexion, leerEnvio, quitarEnvio } from "@/services/envios";
import { fechaKey, fechaLarga, fechaLargaConAnio } from "@/services/rutas";
import { sincronizarSeguimiento } from "@/services/seguimiento";
import {
  CapturaServicio,
  FinalizarPayload,
  finalizarServicio,
  getCaptura,
  getCobroDelReporte,
  pesos,
  PlanDeCobro,
  reprogramarServicio,
} from "@/services/servicios";

const PASOS = [
  "Refacciones",
  "Insumos",
  "Observaciones y próximo servicio",
  "Resumen",
  "Firma del cliente",
  "Servicio realizado",
];
const ICONOS_PASO = [
  "cog-outline",
  "flask-outline",
  "note-text-outline",
  "clipboard-list-outline",
  "draw",
  "check-decagram-outline",
] as const;
/** Correcting a REALIZADO report: no next service, no signature, nothing installed or removed. */
const PASOS_EDICION = ["Refacciones", "Insumos", "Observaciones", "Resumen"];
/** What was done stays on the service for the next visit; the same service moves to another day. */
const PASOS_INCOMPLETO = ["Refacciones", "Insumos", "Motivo y nuevo día", "Resumen"];
const PASOS_NO_REALIZADO = ["No se realizó"];

/** How the visit ended; it decides which report follows. */
type Resultado = "realizado" | "incompleto" | "no-realizado";
const RESULTADOS: {
  clave: Resultado;
  nombre: string;
  detalle: string;
  icono: string;
}[] = [
  {
    clave: "realizado",
    nombre: "Se realizó",
    detalle: "Reporte completo y firma del cliente.",
    icono: "check-circle-outline",
  },
  {
    clave: "incompleto",
    nombre: "No se terminó",
    detalle: "Registra lo que hiciste y reprograma el resto.",
    icono: "progress-clock",
  },
  {
    clave: "no-realizado",
    nombre: "No se realizó",
    detalle: "Escribe el motivo y reprograma el servicio.",
    icono: "calendar-remove-outline",
  },
];
const PASO_FIRMA = 4;
const PASO_CONFIRMAR = 5;
// The contract sets the date of the next visit; the office adjusts the time when it schedules it.
const HORA_PROXIMO = "09:00";
const CANTIDAD_MAXIMA = 99;

type Accion = "cambio" | "limpieza" | "verificacion" | "retirar";
const ACCIONES: { clave: Accion; nombre: string; icono: string }[] = [
  { clave: "cambio", nombre: "Cambio", icono: "swap-horizontal" },
  { clave: "limpieza", nombre: "Limpieza", icono: "water-outline" },
  {
    clave: "verificacion",
    nombre: "Verificación",
    icono: "check-circle-outline",
  },
  { clave: "retirar", nombre: "Desinstalar", icono: "minus-circle-outline" },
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
  /** Taken off the unit; excludes the other actions. */
  retirar: boolean;
  cantidad: number;
};

/** A part the unit didn't have, put on during the visit. */
type PiezaNueva = {
  idEquipoSerie: number;
  idRefaccion: number;
  nombre: string;
  equipo: string | null;
  cantidad: number;
};

type Insumo = { idRefaccion: number; nombre: string; cantidad: number };

/** What the technician has filled in so far; it is kept on the phone as a draft. */
type Reporte = {
  /** null until the technician says how the visit ended; a correction has none. */
  resultado: Resultado | null;
  paso: number;
  instalados: number[];
  trabajos: Trabajo[];
  nuevas: PiezaNueva[];
  insumos: Insumo[];
  observaciones: string;
  nombreFirma: string;
  firma: string | null;
  /** Why it was not done or not finished, and the day it moves to. */
  motivo: string;
  nuevaFecha: string | null;
};

function nombreEquipo(e: { nombreEquipo: string; noSerie: string }) {
  return `${e.nombreEquipo}${e.noSerie ? ` · Serie ${e.noSerie}` : ""}`;
}

/**
 * Starts from what the service already holds: the work of an unfinished visit (or captured in
 * the office) for an open service, the report itself for a REALIZADO one.
 */
function reporteNuevo(data: CapturaServicio): Reporte {
  const edicion = data.status === "REALIZADO";
  // The office usually links the units when scheduling; without that, offer every free one.
  const libres = data.equipos.filter((e) => !e.instalado || e.enServicio);
  const ligados = libres.filter((e) => e.enServicio);
  const variosEquipos = data.equipos.length > 1;
  const trabajos = (data.renglones ?? []).flatMap((r): Trabajo[] => {
    const equipo = data.equipos.find((e) => e.idEquipoSerie === r.idEquipoSerie);
    const pieza = equipo?.refacciones.find((x) => x.idEquipoDetalleSerie === r.idEquipoDetalleSerie);
    if (!equipo || !pieza) return [];
    return [
      {
        idEquipoDetalleSerie: r.idEquipoDetalleSerie,
        idEquipoSerie: r.idEquipoSerie,
        idRefaccion: r.idRefaccion,
        nombre: pieza.refaccion,
        equipo: variosEquipos ? nombreEquipo(equipo) : null,
        enEquipo: pieza.cantidadEquipo,
        cambio: r.cambio,
        limpieza: r.limpieza,
        verificacion: r.verificacion,
        retirar: false,
        cantidad: r.cantidad ?? 1,
      },
    ];
  });
  const insumos = (data.insumos ?? []).map((i) => ({
    idRefaccion: i.idRefaccion,
    nombre: data.catalogo?.find((c) => c.idRefaccion === i.idRefaccion)?.refaccion ?? `Refacción ${i.idRefaccion}`,
    cantidad: i.cantidad,
  }));
  return {
    resultado: null,
    paso: 0,
    instalados: edicion ? [] : (ligados.length ? ligados : libres).map((e) => e.idEquipoSerie),
    trabajos,
    nuevas: [],
    insumos,
    observaciones: data.observaciones ?? "",
    nombreFirma: "",
    firma: null,
    motivo: "",
    nuevaFecha: null,
  };
}

/** A refused correction, back for another try: only what a correction can send survives. */
function correccionDelBorrador(data: CapturaServicio, borrador: Partial<Reporte>): Reporte {
  const r = reporteDelBorrador(data, borrador);
  return {
    ...r,
    paso: Math.min(r.paso, PASOS_EDICION.length - 1),
    instalados: [],
    trabajos: r.trabajos.filter((t) => !t.retirar),
    nuevas: [],
    firma: null,
  };
}

/** Keeps only what still matches the service, e.g. drops a part the office removed meanwhile. */
function reporteDelBorrador(data: CapturaServicio, borrador: Partial<Reporte>): Reporte {
  const b = { ...reporteNuevo(data), ...borrador };
  // Drafts from before the three outcomes were always a full report.
  const resultado = !("resultado" in borrador)
    ? "realizado"
    : RESULTADOS.some((r) => r.clave === borrador.resultado)
      ? (borrador.resultado as Resultado)
      : null;
  const ultimoPaso =
    resultado === "realizado" ? PASO_FIRMA : resultado === "incompleto" ? PASOS_INCOMPLETO.length - 1 : 0;
  const lista = <T,>(valor: T[]) => (Array.isArray(valor) ? valor : []);
  const equipos = new Set(data.equipos.map((e) => e.idEquipoSerie));
  const piezas = new Set(data.equipos.flatMap((e) => e.refacciones.map((r) => r.idEquipoDetalleSerie)));
  const catalogo = new Set((data.catalogo ?? []).map((i) => i.idRefaccion));
  // The signature pad always opens blank, so a signature only survives on the confirmation step.
  const conFirma = b.paso === PASO_CONFIRMAR && typeof b.firma === "string";
  return {
    ...b,
    resultado,
    paso:
      conFirma && resultado === "realizado" ? PASO_CONFIRMAR : Math.min(Math.max(Number(b.paso) || 0, 0), ultimoPaso),
    firma: conFirma && resultado === "realizado" ? b.firma : null,
    motivo: typeof b.motivo === "string" ? b.motivo : "",
    nuevaFecha: typeof b.nuevaFecha === "string" ? b.nuevaFecha : null,
    instalados: lista(b.instalados).filter((id) => equipos.has(id)),
    trabajos: lista(b.trabajos).filter((t) => piezas.has(t.idEquipoDetalleSerie)),
    nuevas: lista(b.nuevas).filter((n) => equipos.has(n.idEquipoSerie) && catalogo.has(n.idRefaccion)),
    insumos: lista(b.insumos).filter((i) => catalogo.has(i.idRefaccion)),
  };
}

type Terminado = {
  estado: "enviado" | "en-espera";
  cliente: string;
  /** null when the report corrected a REALIZADO service or rescheduled it. */
  proximaFecha: string | null;
  /** The day the service moved to, when it was not done or not finished. */
  reprogramadoPara?: string;
};

export default function ReporteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Edge-to-edge Android does not resize the window for the keyboard, so the screen ends where the keyboard starts.
  // The bottom bar already pads the navigation bar, which the keyboard covers too.
  const teclado = useAnimatedKeyboard();
  const sobreElTeclado = useAnimatedStyle(() => ({
    paddingBottom: Math.max(teclado.height.value - insets.bottom, 0),
  }));

  const [captura, setCaptura] = useState<CapturaServicio | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  /** Back from the first step shows the outcomes again, but the chosen one stays in the draft. */
  const [eligiendo, setEligiendo] = useState(false);
  // Leaving with Back walks every step down, so the draft keeps the furthest one reached instead.
  const pasoAlcanzado = useRef(0);
  /** The save still waiting on the debounce; leaving the screen writes it at once. */
  const guardadoPendiente = useRef<(() => void) | null>(null);
  const [paso, setPaso] = useState(0);
  const [instalados, setInstalados] = useState<number[]>([]);
  const [trabajos, setTrabajos] = useState<Trabajo[]>([]);
  const [nuevas, setNuevas] = useState<PiezaNueva[]>([]);
  const [piezaNueva, setPiezaNueva] = useState<{
    idRefaccion: number;
    nombre: string;
  } | null>(null);
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [observaciones, setObservaciones] = useState("");
  const [nombreFirma, setNombreFirma] = useState("");
  const [firma, setFirma] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [nuevaFecha, setNuevaFecha] = useState<string | null>(null);
  const [buscador, setBuscador] = useState<"refaccion" | "nueva" | "insumo" | null>(null);
  const [parteElegida, setParteElegida] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  /** Moving the service to another day is asked once more before it is sent. */
  const [confirmarReprogramacion, setConfirmarReprogramacion] = useState(false);
  const [cobro, setCobro] = useState<PlanDeCobro | null>(null);
  /** The report left this screen: sent, or kept on the phone until there is signal. */
  const [terminado, setTerminado] = useState<Terminado | null>(() => {
    const envio = leerEnvio(id);
    return envio && envio.rechazo === null
      ? {
          estado: "en-espera",
          cliente: envio.cliente,
          proximaFecha: envio.payload.proximo?.fecha ?? null,
        }
      : null;
  });
  /** The draft was read: from here on every change is saved. */
  const [borradorListo, setBorradorListo] = useState(false);

  const opcionesCatalogo = useMemo(
    () =>
      (captura?.catalogo ?? []).map((i) => ({
        clave: String(i.idRefaccion),
        titulo: i.refaccion,
      })),
    [captura],
  );
  const opcionesInsumo = useMemo(() => {
    const elegidos = new Set(insumos.map((i) => String(i.idRefaccion)));
    return opcionesCatalogo.filter((o) => !elegidos.has(o.clave));
  }, [opcionesCatalogo, insumos]);

  function aplicar(r: Reporte) {
    setResultado(r.resultado);
    setPaso(r.paso);
    pasoAlcanzado.current = r.paso;
    setInstalados(r.instalados);
    setTrabajos(r.trabajos);
    setNuevas(r.nuevas);
    setInsumos(r.insumos);
    setObservaciones(r.observaciones);
    setNombreFirma(r.nombreFirma);
    setFirma(r.firma);
    setMotivo(r.motivo);
    setNuevaFecha(r.nuevaFecha);
  }
  const aplicarAlCargar = useEffectEvent(aplicar);

  useEffect(() => {
    // Already finished and waiting for signal: there is nothing to fill in.
    if (leerEnvio(id)?.rechazo === null) return;
    Promise.all([getCaptura(id), leerBorrador<Reporte>(id)])
      .then(([data, borrador]) => {
        setCaptura(data);
        // A service the office already closed has nothing left to resume.
        if (data.bloqueo) {
          borrarBorrador(id);
          quitarEnvio(id);
          return;
        }
        // A correction starts from what the server holds and keeps no draft. Of a refused
        // report only a correction comes back; one that closed the service no longer applies.
        if (data.status === "REALIZADO") {
          const rechazado = leerEnvio(id);
          borrarBorrador(id);
          if (rechazado) quitarEnvio(id);
          const correccion = rechazado && !rechazado.payload.proximo ? rechazado : null;
          if (correccion) setAviso(correccion.rechazo);
          aplicarAlCargar(
            correccion ? correccionDelBorrador(data, correccion.reporte as Partial<Reporte>) : reporteNuevo(data),
          );
          return;
        }
        // A report the server refused comes back here to be corrected, with its reason in sight.
        const rechazado = leerEnvio(id);
        // Only a full report waits for signal; rescheduling needs it at the moment.
        const guardado = rechazado
          ? ({
              resultado: "realizado",
              ...(rechazado.reporte as Partial<Reporte>),
            } as Partial<Reporte>)
          : borrador;
        if (rechazado) {
          quitarEnvio(id);
          setAviso(rechazado.rechazo);
        }
        aplicarAlCargar(guardado ? reporteDelBorrador(data, guardado) : reporteNuevo(data));
        setBorradorListo(true);
      })
      .catch((err: AxiosError<{ message?: string }>) =>
        setErrorCarga(err.response?.data?.message ?? "No se pudo cargar el reporte."),
      );
  }, [id]);

  // A report waiting for signal may be sent in the background while this screen is open.
  useEffect(
    () =>
      alCambiarEnvios(() =>
        setTerminado((t) => (t?.estado === "en-espera" && !leerEnvio(id) ? { ...t, estado: "enviado" } : t)),
      ),
    [id],
  );

  // Saved shortly after each change, so closing the app loses at most the last keystrokes.
  useEffect(() => {
    if (!captura || !borradorListo || terminado) {
      guardadoPendiente.current = null;
      return;
    }
    pasoAlcanzado.current = Math.max(pasoAlcanzado.current, paso);
    const actual: Reporte = {
      resultado,
      paso: pasoAlcanzado.current,
      instalados,
      trabajos,
      nuevas,
      insumos,
      observaciones,
      nombreFirma,
      firma,
      motivo,
      nuevaFecha,
    };
    const guardar = () => {
      guardadoPendiente.current = null;
      // An untouched report is no draft.
      const sinCaptura =
        JSON.stringify({ ...actual, resultado: null, paso: 0 }) === JSON.stringify(reporteNuevo(captura));
      if (sinCaptura && (resultado === null || eligiendo)) borrarBorrador(id);
      else
        guardarBorrador(id, {
          ...actual,
          resumen: {
            cliente: captura.cliente,
            tipoServicio: captura.tipoServicio,
            fechaServicio: captura.fechaServicio,
          },
        });
    };
    guardadoPendiente.current = guardar;
    const espera = setTimeout(guardar, 400);
    return () => clearTimeout(espera);
  }, [
    id,
    captura,
    borradorListo,
    terminado,
    resultado,
    eligiendo,
    paso,
    instalados,
    trabajos,
    nuevas,
    insumos,
    observaciones,
    nombreFirma,
    firma,
    motivo,
    nuevaFecha,
  ]);

  // Leaving right after a change (Back twice in a row) must not drop it.
  useEffect(() => () => guardadoPendiente.current?.(), []);

  const edicion = captura?.status === "REALIZADO";

  function retroceder() {
    setAviso(null);
    // The first step goes back to choosing how the visit ended.
    if (paso === 0) {
      setEligiendo(true);
      return;
    }
    // The signature pad remounts blank, so the stored signature must go with it.
    if (paso === PASO_CONFIRMAR) setFirma(null);
    setPaso(paso - 1);
  }

  // Back (header or phone button) goes to the previous step instead of leaving the report.
  const liberarSalida = usePreventRemove(paso > 0 || (!edicion && resultado !== null && !eligiendo), retroceder);

  if (terminado) {
    const enEspera = terminado.estado === "en-espera";
    const reprogramado = terminado.reprogramadoPara ?? null;
    const corregido = terminado.proximaFecha === null && !reprogramado;
    return (
      <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
        <Stack.Screen
          options={{
            title: enEspera
              ? "Reporte guardado"
              : reprogramado
                ? "Servicio reprogramado"
                : corregido
                  ? "Reporte corregido"
                  : "Reporte enviado",
            headerBackVisible: false,
          }}
        />
        <ScrollView contentContainerStyle={styles.exito}>
          <View style={[styles.exitoIcono, { backgroundColor: enEspera ? "#FFF0D6" : "#e6f5ea" }]}>
            <MaterialCommunityIcons
              color={enEspera ? "#8A5A00" : "#248a3d"}
              name={enEspera ? "cloud-upload-outline" : "check-bold"}
              size={56}
            />
          </View>
          <Text style={styles.exitoTitulo} variant="headlineSmall">
            {enEspera
              ? "Pendiente de envío"
              : reprogramado
                ? "Servicio reprogramado"
                : corregido
                  ? "Cambios guardados"
                  : "Servicio realizado"}
          </Text>
          <Text style={[styles.exitoTexto, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
            {terminado.cliente}
          </Text>
          {enEspera ? (
            <Text style={[styles.exitoTexto, { color: colors.onSurfaceVariant }]} variant="bodyMedium">
              No hay conexión. El reporte quedó guardado en el teléfono y se enviará solo en cuanto haya señal.
            </Text>
          ) : null}

          {reprogramado ? (
            <Card mode="outlined" style={styles.exitoCard}>
              <View style={styles.cardContenido}>
                <Text style={{ color: colors.onSurfaceVariant }} variant="labelLarge">
                  Nuevo día
                </Text>
                <Text variant="bodyLarge">{fechaLarga(reprogramado)}</Text>
              </View>
            </Card>
          ) : null}
          {terminado.proximaFecha ? (
            <Card mode="outlined" style={styles.exitoCard}>
              <View style={styles.cardContenido}>
                <Text style={{ color: colors.onSurfaceVariant }} variant="labelLarge">
                  Próximo servicio
                </Text>
                <Text variant="bodyLarge">{fechaLargaConAnio(terminado.proximaFecha)}</Text>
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

  if (!edicion && (resultado === null || eligiendo)) {
    return (
      <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: "Reporte" }} />
        <ScrollView contentContainerStyle={styles.contenido}>
          <Text style={styles.pregunta} variant="headlineSmall">
            ¿Cómo terminó la visita?
          </Text>
          {RESULTADOS.map((r) => (
            <Card
              key={r.clave}
              mode="outlined"
              onPress={() => {
                if (r.clave !== resultado) pasoAlcanzado.current = 0;
                setResultado(r.clave);
                setEligiendo(false);
                setPaso(0);
                setAviso(null);
              }}
              style={styles.card}
            >
              <View style={styles.opcion}>
                <MaterialCommunityIcons color={colors.primary} name={r.icono as Icono} size={32} />
                <View style={styles.cardTexto}>
                  <Text variant="titleMedium">{r.nombre}</Text>
                  <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                    {r.detalle}
                  </Text>
                </View>
                <MaterialCommunityIcons color={colors.onSurfaceVariant} name="chevron-right" size={24} />
              </View>
            </Card>
          ))}
        </ScrollView>
      </View>
    );
  }

  /** The full report, the only one that applies parts, installs units and closes the service. */
  const completo = !edicion && resultado === "realizado";
  const reprograma = !edicion && (resultado === "incompleto" || resultado === "no-realizado");
  const pasos = edicion
    ? PASOS_EDICION
    : resultado === "incompleto"
      ? PASOS_INCOMPLETO
      : resultado === "no-realizado"
        ? PASOS_NO_REALIZADO
        : PASOS;
  /** The step where the motive and the new day are asked. */
  const pasoReprogramar = resultado === "incompleto" ? 2 : 0;
  const acciones = completo ? ACCIONES : ACCIONES.filter((a) => a.clave !== "retirar");
  const variosEquipos = captura.equipos.length > 1;
  // Which units an installation put in is only said when the service is done.
  const esInstalacion = completo && captura.tipoServicio.toUpperCase() === "INSTALACION";
  const equiposLibres = captura.equipos.filter((e) => !e.instalado || e.enServicio);
  const instaladosTexto =
    captura.equipos
      .filter((e) => instalados.includes(e.idEquipoSerie))
      .map(nombreEquipo)
      .join("\n") || "Ninguno";

  // ---- Parts ----
  const partes = captura.equipos.flatMap((equipo) =>
    equipo.refacciones.map((r) => ({
      ...r,
      idEquipoSerie: equipo.idEquipoSerie,
      equipo: nombreEquipo(equipo),
    })),
  );
  const parte = partes.find((p) => p.idEquipoDetalleSerie === parteElegida) ?? null;
  const ordenDeEquipo = (idEquipoSerie: number) => captura.equipos.findIndex((e) => e.idEquipoSerie === idEquipoSerie);
  /** With several units, the chosen parts are shown under their unit, like the admin does. */
  const gruposPorEquipo = (variosEquipos ? captura.equipos : [null])
    .map((equipo) => ({
      equipo,
      trabajos: trabajos.filter((t) => !equipo || t.idEquipoSerie === equipo.idEquipoSerie),
      // New parts are only installed by a full report; they wait here if the outcome changes back.
      nuevas: completo ? nuevas.filter((n) => !equipo || n.idEquipoSerie === equipo.idEquipoSerie) : [],
    }))
    .filter((g) => g.trabajos.length > 0 || g.nuevas.length > 0);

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
        retirar: accion === "retirar",
        cantidad: 1,
      },
    ]);
    setParteElegida(null);
    setAviso(null);
  }

  function editarTrabajo(idEquipoDetalleSerie: number, cambios: Partial<Trabajo>) {
    setTrabajos((actual) =>
      actual.map((t) => (t.idEquipoDetalleSerie === idEquipoDetalleSerie ? { ...t, ...cambios } : t)),
    );
    setAviso(null);
  }

  /** Removing a part rules out working on it, and the other way around. */
  function alternarAccion(t: Trabajo, accion: Accion) {
    if (t[accion]) return editarTrabajo(t.idEquipoDetalleSerie, { [accion]: false });
    if (accion === "retirar") {
      return editarTrabajo(t.idEquipoDetalleSerie, {
        retirar: true,
        cambio: false,
        limpieza: false,
        verificacion: false,
      });
    }
    editarTrabajo(t.idEquipoDetalleSerie, { [accion]: true, retirar: false });
  }

  // ---- New parts ----
  function instalarPieza(idEquipoSerie: number, pieza: { idRefaccion: number; nombre: string }) {
    const equipo = captura?.equipos.find((e) => e.idEquipoSerie === idEquipoSerie);
    setPiezaNueva(null);
    setAviso(null);
    if (!equipo) return;
    setNuevas((actual) =>
      actual.some((n) => n.idEquipoSerie === idEquipoSerie && n.idRefaccion === pieza.idRefaccion)
        ? actual
        : [
            ...actual,
            {
              idEquipoSerie,
              idRefaccion: pieza.idRefaccion,
              nombre: pieza.nombre,
              equipo: variosEquipos ? nombreEquipo(equipo) : null,
              cantidad: 1,
            },
          ],
    );
  }

  /** With a single unit the part goes straight to it; otherwise ask which one. */
  function elegirPiezaNueva(idRefaccion: number) {
    const item = captura?.catalogo?.find((i) => i.idRefaccion === idRefaccion);
    setBuscador(null);
    if (!item || !captura) return;
    const pieza = { idRefaccion, nombre: item.refaccion };
    if (captura.equipos.length === 1) instalarPieza(captura.equipos[0].idEquipoSerie, pieza);
    else setPiezaNueva(pieza);
  }

  // ---- Supplies ----
  function agregarInsumo(idRefaccion: number) {
    const item = captura?.catalogo?.find((i) => i.idRefaccion === idRefaccion);
    if (!item) return;
    setInsumos((actual) => [...actual, { idRefaccion, nombre: item.refaccion, cantidad: 1 }]);
    setBuscador(null);
    setAviso(null);
  }

  function editarInsumo(idRefaccion: number, cantidad: number) {
    setInsumos((actual) => actual.map((i) => (i.idRefaccion === idRefaccion ? { ...i, cantidad } : i)));
    setAviso(null);
  }

  // ---- Validation per step ----
  function problemaDelPaso(): string | null {
    if (paso === 0 && resultado !== "no-realizado") {
      if (esInstalacion && instalados.length === 0) return "Marca al menos un equipo instalado.";
      // Removing a part only counts in a full report.
      if (trabajos.some((t) => !t.cambio && !t.limpieza && !t.verificacion && !(completo && t.retirar))) {
        return "Elige qué le hiciste a cada refacción, o quítala.";
      }
    }
    if (completo && paso === PASO_FIRMA) {
      if (!nombreFirma.trim()) return "Escribe el nombre de quien recibe.";
      if (!firma) return "Falta la firma del cliente.";
    }
    if (reprograma && paso === pasoReprogramar) {
      if (!motivo.trim())
        return resultado === "incompleto" ? "Escribe por qué no se terminó." : "Escribe por qué no se realizó.";
      if (!nuevaFecha) return "Elige el nuevo día.";
      if (nuevaFecha === captura?.fechaServicio?.slice(0, 10))
        return "Elige un día distinto al que ya tiene el servicio.";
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
    if (paso < pasos.length - 1) setPaso(paso + 1);
    else enviar();
  }

  const renglones = () =>
    trabajos
      .filter((t) => !t.retirar)
      .map((t) => ({
        idEquipoSerie: t.idEquipoSerie,
        idEquipoDetalleSerie: t.idEquipoDetalleSerie,
        idRefaccion: t.idRefaccion,
        cambio: t.cambio,
        cantidad: t.cambio ? t.cantidad : null,
        limpieza: t.limpieza,
        verificacion: t.verificacion,
      }));
  const insumosDelReporte = () => insumos.map(({ idRefaccion, cantidad }) => ({ idRefaccion, cantidad }));

  /** Online only: unlike a report, the new day is something the technician needs confirmed now. */
  function reprogramar() {
    if (!captura || !nuevaFecha) return;
    setEnviando(true);
    reprogramarServicio(id, {
      fechaServicio: nuevaFecha,
      motivo: motivo.trim(),
      avance:
        resultado === "incompleto"
          ? // The step no longer shows the observations, so the service keeps the ones it had.
            {
              renglones: renglones(),
              insumos: insumosDelReporte(),
              observaciones: captura.observaciones ?? "",
            }
          : undefined,
    })
      .then(() => {
        liberarSalida();
        borrarBorrador(id);
        // The service may have been today's last pending one.
        sincronizarSeguimiento().catch(() => undefined);
        setTerminado({
          estado: "enviado",
          cliente: captura.cliente,
          proximaFecha: null,
          reprogramadoPara: nuevaFecha,
        });
      })
      .catch((err: AxiosError<{ message?: string }>) =>
        setAviso(
          esFaltaDeConexion(err)
            ? "Sin conexión. Reprograma cuando tengas señal; lo capturado se queda en el teléfono."
            : (err.response?.data?.message ?? "No se pudo reprogramar el servicio."),
        ),
      )
      .finally(() => {
        setEnviando(false);
        setConfirmarReprogramacion(false);
      });
  }

  function enviar() {
    if (reprograma) return setConfirmarReprogramacion(true);
    if (!captura || (!edicion && !firma)) return;
    const payload = armarPayload(captura);
    // A correction charges nothing.
    if (edicion) return mandar(payload);
    setEnviando(true);
    getCobroDelReporte(id, payload)
      .then((plan) => {
        if (!plan) return mandar(payload);
        setEnviando(false);
        setCobro(plan);
      })
      // Without signal the report waits in the phone; the server still charges it when it arrives.
      .catch(() => mandar(payload));
  }

  function armarPayload(captura: CapturaServicio): FinalizarPayload {
    const cierre: Partial<FinalizarPayload> =
      edicion || !firma
        ? {}
        : {
            equiposInstalados: esInstalacion ? instalados : undefined,
            proximo: { fecha: captura.proximaFecha, hora: HORA_PROXIMO },
            firma: { nombre: nombreFirma.trim(), imagen: firma },
            finalizadoEn: new Date().toISOString(),
          };
    return {
      ...cierre,
      piezasInstaladas: nuevas.map(({ idEquipoSerie, idRefaccion, cantidad }) => ({
        idEquipoSerie,
        idRefaccion,
        cantidad,
      })),
      piezasRetiradas: trabajos.filter((t) => t.retirar).map((t) => t.idEquipoDetalleSerie),
      renglones: renglones(),
      insumos: insumosDelReporte(),
      observacionesAntes: captura.observacionesAntes,
      observaciones: observaciones.trim(),
    };
  }

  function mandar(payload: FinalizarPayload) {
    if (!captura) return;
    setEnviando(true);
    const datos = {
      cliente: captura.cliente,
      proximaFecha: edicion ? null : captura.proximaFecha,
    };
    const salir = (estado: Terminado["estado"]) => {
      liberarSalida();
      borrarBorrador(id);
      setTerminado({ estado, ...datos });
    };
    finalizarServicio(id, payload)
      .then(() => salir("enviado"))
      .catch(async (err: AxiosError<{ message?: string }>) => {
        if (!esFaltaDeConexion(err)) {
          setAviso(err.response?.data?.message ?? "No se pudo enviar el reporte.");
          return;
        }
        const reporte: Reporte = {
          resultado,
          paso,
          instalados,
          trabajos,
          nuevas,
          insumos,
          observaciones,
          nombreFirma,
          firma,
          motivo,
          nuevaFecha,
        };
        try {
          await encolarEnvio({
            idServicio: id,
            cliente: captura.cliente,
            payload,
            reporte,
          });
          salir("en-espera");
        } catch {
          setAviso("No hay conexión y no se pudo guardar el reporte en el teléfono. Intenta de nuevo.");
        }
      })
      .finally(() => setEnviando(false));
  }

  const ultimo = paso === pasos.length - 1;
  // Optional steps left blank read as skipped; an installation always confirms its units on step 0.
  // Only optional steps can be skipped; the motive and the new day of an unfinished visit are required.
  const pasoVacio =
    (paso === 0 &&
      !esInstalacion &&
      resultado !== "no-realizado" &&
      trabajos.length === 0 &&
      (!completo || nuevas.length === 0)) ||
    (paso === 1 && insumos.length === 0) ||
    (paso === 2 && resultado !== "incompleto" && !observaciones.trim());

  return (
    <Animated.View style={[styles.pantalla, { backgroundColor: colors.background }, sobreElTeclado]}>
      <Stack.Screen options={{ title: edicion ? "Editar reporte" : "Reporte" }} />
      <ProgressBar progress={(paso + 1) / pasos.length} />
      <Text style={[styles.paso, { color: colors.onSurfaceVariant }]} variant="labelLarge">
        Paso {paso + 1} de {pasos.length}
      </Text>
      <View style={styles.tituloFila}>
        <MaterialCommunityIcons
          color={colors.primary}
          name={
            resultado === "no-realizado"
              ? "calendar-remove-outline"
              : resultado === "incompleto" && paso === 2
                ? "calendar-refresh"
                : ICONOS_PASO[paso]
          }
          size={28}
        />
        <Text style={styles.tituloPaso} variant="headlineSmall">
          {paso === 0 && esInstalacion ? "Equipos y refacciones" : pasos[paso]}
        </Text>
      </View>

      {completo && paso === PASO_FIRMA ? (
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
          {reprograma && paso === 0 && resultado === "no-realizado" ? (
            <CamposReprogramacion
              fecha={nuevaFecha}
              motivo={motivo}
              onFecha={(fecha) => {
                setNuevaFecha(fecha);
                setAviso(null);
              }}
              onMotivo={(texto) => {
                setMotivo(texto);
                setAviso(null);
              }}
              pregunta="¿Por qué no se realizó?"
            />
          ) : null}

          {paso === 0 && resultado !== "no-realizado" ? (
            <>
              {esInstalacion ? (
                <>
                  <Subtitulo icono="check-circle-outline">Equipos instalados</Subtitulo>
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
                                : [...actual, e.idEquipoSerie],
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
                  <Subtitulo icono="cog-outline">Refacciones</Subtitulo>
                </>
              ) : null}
              {gruposPorEquipo.map((g) => (
                <View key={g.equipo?.idEquipoSerie ?? "todos"}>
                  {g.equipo ? (
                    <View style={styles.equipoGrupo}>
                      <EquipoCabecera
                        nombre={g.equipo.nombreEquipo}
                        numero={ordenDeEquipo(g.equipo.idEquipoSerie) + 1}
                        serie={g.equipo.noSerie}
                      />
                    </View>
                  ) : null}
                  {g.trabajos.map((t) => {
                    const clave = `r${t.idEquipoDetalleSerie}`;
                    return (
                      <Card key={clave} mode="outlined" style={styles.card}>
                        <View style={styles.cardContenido}>
                          <View style={styles.cardCabecera}>
                            <View style={styles.cardTexto}>
                              <Text variant="titleMedium">{t.nombre}</Text>
                            </View>
                            <IconButton
                              accessibilityLabel={`Quitar ${t.nombre}`}
                              icon="close"
                              onPress={() =>
                                setTrabajos((actual) =>
                                  actual.filter((x) => x.idEquipoDetalleSerie !== t.idEquipoDetalleSerie),
                                )
                              }
                            />
                          </View>
                          <View style={styles.chips}>
                            {acciones.map((a) => (
                              <Chip
                                icon={a.icono}
                                key={a.clave}
                                onPress={() => alternarAccion(t, a.clave)}
                                selected={t[a.clave]}
                                showSelectedOverlay
                              >
                                {a.nombre}
                              </Chip>
                            ))}
                          </View>
                          {t.cambio ? (
                            <View style={styles.cantidad}>
                              <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                                {t.enEquipo > 0 ? `El equipo lleva ${t.enEquipo}` : "Cantidad"}
                              </Text>
                              <Stepper
                                maximo={CANTIDAD_MAXIMA}
                                onCambio={(cantidad) =>
                                  editarTrabajo(t.idEquipoDetalleSerie, {
                                    cantidad,
                                  })
                                }
                                valor={t.cantidad}
                              />
                            </View>
                          ) : null}
                        </View>
                      </Card>
                    );
                  })}
                  {g.nuevas.map((n) => (
                    <Card key={`n${n.idEquipoSerie}-${n.idRefaccion}`} mode="outlined" style={styles.card}>
                      <View style={styles.cardContenido}>
                        <View style={styles.cardCabecera}>
                          <View style={styles.cardTexto}>
                            <Text variant="titleMedium">{n.nombre}</Text>
                            <Etiqueta texto="Nueva" {...VERDE} />
                          </View>
                          <Stepper
                            maximo={CANTIDAD_MAXIMA}
                            onCambio={(cantidad) =>
                              setNuevas((actual) => actual.map((x) => (x === n ? { ...x, cantidad } : x)))
                            }
                            valor={n.cantidad}
                          />
                          <IconButton
                            accessibilityLabel={`Quitar ${n.nombre}`}
                            icon="close"
                            onPress={() => setNuevas((actual) => actual.filter((x) => x !== n))}
                          />
                        </View>
                      </View>
                    </Card>
                  ))}
                </View>
              ))}
              <Button
                contentStyle={styles.botonContenido}
                icon="plus"
                mode={trabajos.length === 0 && nuevas.length === 0 ? "contained-tonal" : "outlined"}
                onPress={() => setBuscador("refaccion")}
              >
                Seleccionar refacción del equipo
              </Button>
              {!completo ? null : (
                <Button
                  contentStyle={styles.botonContenido}
                  icon="plus-circle-outline"
                  mode="outlined"
                  onPress={() => setBuscador("nueva")}
                  style={styles.separado}
                >
                  Instalar refacción nueva
                </Button>
              )}
            </>
          ) : null}

          {paso === 1 ? (
            <>
              {insumos.map((insumo) => {
                return (
                  <Card key={insumo.idRefaccion} mode="outlined" style={styles.card}>
                    <View style={styles.cardContenido}>
                      <View style={styles.cardCabecera}>
                        <View style={styles.cardTexto}>
                          <Text variant="titleMedium">{insumo.nombre}</Text>
                        </View>
                        <Stepper
                          maximo={CANTIDAD_MAXIMA}
                          onCambio={(cantidad) => editarInsumo(insumo.idRefaccion, cantidad)}
                          valor={insumo.cantidad}
                        />
                        <IconButton
                          accessibilityLabel={`Quitar ${insumo.nombre}`}
                          icon="close"
                          onPress={() =>
                            setInsumos((actual) => actual.filter((i) => i.idRefaccion !== insumo.idRefaccion))
                          }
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
              {/* An unfinished visit only asks why; the observations are written when the service is done. */}
              {resultado === "incompleto" && !edicion ? null : (
                <>
                  <Dato icono="clipboard-text-outline" titulo="Observaciones antes del servicio">
                    {captura.observacionesAntes?.trim() || "Sin observaciones"}
                  </Dato>

                  <Subtitulo icono="pencil-outline">Observaciones para el próximo servicio</Subtitulo>
                  <TextInput
                    mode="outlined"
                    multiline
                    onChangeText={setObservaciones}
                    style={styles.observaciones}
                    value={observaciones}
                  />
                  <HelperText style={styles.opcional} type="info">
                    Opcional
                  </HelperText>
                </>
              )}

              {completo ? (
                <>
                  <Divider style={styles.separador} />
                  <Dato icono="calendar-month-outline" titulo="Próximo servicio">
                    {fechaLargaConAnio(captura.proximaFecha)}
                  </Dato>
                </>
              ) : null}
              {resultado === "incompleto" ? (
                <>
                  <CamposReprogramacion
                    fecha={nuevaFecha}
                    motivo={motivo}
                    onFecha={(fecha) => {
                      setNuevaFecha(fecha);
                      setAviso(null);
                    }}
                    onMotivo={(texto) => {
                      setMotivo(texto);
                      setAviso(null);
                    }}
                    pregunta="¿Por qué no se terminó?"
                  />
                </>
              ) : null}
            </>
          ) : null}

          {paso === 3 ? (
            <>
              {esInstalacion ? (
                <Resumen icono="check-circle-outline" onEditar={() => setPaso(0)} titulo="Equipos instalados">
                  {instaladosTexto}
                </Resumen>
              ) : null}
              <Resumen icono="cog-outline" onEditar={() => setPaso(0)} titulo="Equipos y refacciones">
                <ResumenRefacciones equipos={captura.equipos} nuevas={completo ? nuevas : []} trabajos={trabajos} />
              </Resumen>
              <Resumen icono="flask-outline" onEditar={() => setPaso(1)} titulo="Insumos">
                <ResumenInsumos insumos={insumos} />
              </Resumen>
              {resultado === "incompleto" && !edicion ? null : (
                <Resumen icono="note-text-outline" onEditar={() => setPaso(2)} titulo="Observaciones">
                  <Nota>{observaciones.trim() || "Sin observaciones"}</Nota>
                </Resumen>
              )}
              {completo ? (
                <Resumen icono="calendar-month-outline" titulo="Próximo servicio">
                  {fechaLargaConAnio(captura.proximaFecha)}
                </Resumen>
              ) : null}
              {resultado === "incompleto" && !edicion ? (
                <Resumen icono="calendar-refresh" onEditar={() => setPaso(2)} titulo="No se terminó">
                  <Nota titulo="Motivo">{motivo.trim()}</Nota>
                  <Nota titulo="Nuevo día">{nuevaFecha ? fechaLarga(nuevaFecha) : "Sin elegir"}</Nota>
                </Resumen>
              ) : null}
            </>
          ) : null}

          {completo && paso === PASO_CONFIRMAR ? (
            <>
              <Resumen icono="store-outline" titulo="Cliente">
                {captura.cliente}
              </Resumen>
              {esInstalacion ? (
                <Resumen icono="check-circle-outline" titulo="Equipos instalados">
                  {instaladosTexto}
                </Resumen>
              ) : null}
              <Resumen icono="cog-outline" titulo="Equipos y refacciones">
                <ResumenRefacciones equipos={captura.equipos} nuevas={completo ? nuevas : []} trabajos={trabajos} />
              </Resumen>
              <Resumen icono="flask-outline" titulo="Insumos">
                <ResumenInsumos insumos={insumos} />
              </Resumen>
              <Resumen icono="note-text-outline" titulo="Observaciones">
                <Nota titulo="Antes del servicio">{captura.observacionesAntes?.trim() || "Sin observaciones"}</Nota>
                <Nota titulo="Después del servicio">{observaciones.trim() || "Sin observaciones"}</Nota>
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
          {paso > 0 || !edicion ? (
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
            icon={ultimo ? (edicion ? "content-save-outline" : reprograma ? "calendar-refresh" : "check") : undefined}
            loading={enviando}
            mode="contained"
            onPress={siguiente}
            style={styles.boton}
          >
            {ultimo
              ? edicion
                ? "Guardar cambios"
                : reprograma
                  ? "Reprogramar"
                  : "Realizado"
              : paso === 3
                ? "Pasar a firma"
                : pasoVacio
                  ? "Omitir"
                  : "Siguiente"}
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
          .sort(
            (a, b) =>
              ordenDeEquipo(a.idEquipoSerie) - ordenDeEquipo(b.idEquipoSerie) ||
              Number(b.visible ?? false) - Number(a.visible ?? false),
          )
          .map((p) =>
            variosEquipos
              ? {
                  clave: String(p.idEquipoDetalleSerie),
                  titulo: p.refaccion,
                  detalle: p.visible ? "Status global" : undefined,
                  grupo: p.equipo,
                }
              : {
                  clave: String(p.idEquipoDetalleSerie),
                  titulo: p.refaccion,
                  grupo: p.visible ? "Status global" : "Refacciones del equipo",
                },
          )}
        titulo="Seleccionar refacción del equipo"
        vacio="Ya seleccionaste todas las refacciones de este servicio."
        visible={buscador === "refaccion"}
      />
      <Buscador
        onCerrar={() => setBuscador(null)}
        onElegir={(clave) => elegirPiezaNueva(Number(clave))}
        opciones={opcionesCatalogo}
        titulo="Instalar refacción nueva"
        vacio="No hay refacciones en el catálogo."
        visible={buscador === "nueva"}
      />
      <Buscador
        onCerrar={() => setBuscador(null)}
        onElegir={(clave) => agregarInsumo(Number(clave))}
        opciones={opcionesInsumo}
        titulo="Agregar insumo"
        vacio="No hay insumos en el catálogo."
        visible={buscador === "insumo"}
      />

      <Portal>
        <Dialog
          dismissable={!enviando}
          onDismiss={() => setConfirmarReprogramacion(false)}
          visible={confirmarReprogramacion}
        >
          <Dialog.Title>¿Reprogramar el servicio?</Dialog.Title>
          <Dialog.Content style={styles.acciones}>
            <Text variant="bodyLarge">
              Pasa al {nuevaFecha ? fechaLarga(nuevaFecha) : ""} como por confirmar; oficina lo vuelve a agendar.
            </Text>
            <Nota titulo="Motivo">{motivo.trim()}</Nota>
            {resultado === "incompleto" ? (
              <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                Lo que registraste queda guardado para la siguiente visita.
              </Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button disabled={enviando} onPress={() => setConfirmarReprogramacion(false)}>
              Cancelar
            </Button>
            <Button disabled={enviando} loading={enviando} onPress={reprogramar}>
              Reprogramar
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog onDismiss={() => setCobro(null)} visible={cobro !== null}>
          <Dialog.Title>Equipo externo</Dialog.Title>
          <Dialog.Content style={styles.acciones}>
            <Text variant="bodyLarge">
              {cobro?.accion === "NUEVA_VENTA"
                ? "El servicio se dará por realizado. Al ser un equipo externo, se generará una venta y un cobro pendiente."
                : cobro?.accion === "AGREGAR"
                  ? "El servicio se dará por realizado. Al ser un equipo externo, lo extra se sumará a su venta y a su cobro pendiente."
                  : "El servicio se dará por realizado. No se genera una venta ni un cobro nuevo."}
            </Text>
            {cobro?.conceptos.map((c, i) => (
              <View key={i} style={styles.conceptoCobro}>
                <Text style={styles.conceptoNombre} variant="bodyMedium">
                  {c.cantidad} × {c.tipo === "SERVICIO" ? "Servicio" : c.nombre}
                </Text>
                <Text variant="bodyMedium">{pesos(c.total)}</Text>
              </View>
            ))}
            {cobro && cobro.accion !== "NINGUNA" ? (
              <>
                <Divider />
                <View style={styles.conceptoCobro}>
                  <Text variant="bodyLarge">
                    {cobro.accion === "AGREGAR" ? "Costo extra con IVA" : "Total con IVA"}
                  </Text>
                  <Text variant="titleMedium">
                    {pesos(
                      cobro.accion === "AGREGAR" && cobro.ventaActual
                        ? cobro.totalVenta - cobro.ventaActual.total
                        : cobro.totalVenta,
                    )}
                  </Text>
                </View>
              </>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setCobro(null)}>Regresar</Button>
            <Button
              onPress={() => {
                setCobro(null);
                if (captura) mandar(armarPayload(captura));
              }}
            >
              Enviar reporte
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog onDismiss={() => setParteElegida(null)} visible={parte !== null}>
          <Dialog.Title>{parte?.refaccion}</Dialog.Title>
          <Dialog.Content style={styles.acciones}>
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
              ¿Qué le hiciste?
            </Text>
            {acciones.map((a) => (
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
        <Dialog onDismiss={() => setPiezaNueva(null)} visible={piezaNueva !== null}>
          <Dialog.Title>{piezaNueva?.nombre}</Dialog.Title>
          <Dialog.Content style={styles.acciones}>
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
              ¿En qué equipo la instalaste?
            </Text>
            {captura.equipos.map((e) => (
              <Button
                contentStyle={styles.botonContenido}
                key={e.idEquipoSerie}
                mode="contained-tonal"
                onPress={() => piezaNueva && instalarPieza(e.idEquipoSerie, piezaNueva)}
              >
                {nombreEquipo(e)}
              </Button>
            ))}
          </Dialog.Content>
        </Dialog>
      </Portal>
    </Animated.View>
  );
}

type Icono = keyof typeof MaterialCommunityIcons.glyphMap;

/** The motive and the new day of a service that was not done or not finished. */
function CamposReprogramacion({
  pregunta,
  motivo,
  fecha,
  onMotivo,
  onFecha,
}: {
  pregunta: string;
  motivo: string;
  fecha: string | null;
  onMotivo: (texto: string) => void;
  onFecha: (fecha: string) => void;
}) {
  function elegirFecha() {
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    const [anio, mes, dia] = (fecha ?? "").split("-").map(Number);
    DateTimePickerAndroid.open({
      mode: "date",
      value: fecha ? new Date(anio, mes - 1, dia) : manana,
      minimumDate: new Date(),
      onChange: (evento, elegida) => {
        if (evento.type === "set" && elegida) onFecha(fechaKey(elegida));
      },
    });
  }

  return (
    <>
      <Subtitulo icono="comment-alert-outline">{pregunta}</Subtitulo>
      <TextInput
        maxLength={500}
        mode="outlined"
        multiline
        onChangeText={onMotivo}
        style={styles.observaciones}
        value={motivo}
      />
      <Subtitulo icono="calendar-month-outline">Nuevo día</Subtitulo>
      <Button contentStyle={styles.botonContenido} icon="calendar-month-outline" mode="outlined" onPress={elegirFecha}>
        {fecha ? fechaLarga(fecha) : "Elegir nuevo día"}
      </Button>
    </>
  );
}

function Resumen({
  icono,
  titulo,
  children,
  onEditar,
}: {
  icono?: Icono;
  titulo: string;
  children: ReactNode;
  onEditar?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card mode="outlined" style={styles.card}>
      <View style={styles.cardContenido}>
        <View style={styles.cardCabecera}>
          {icono ? <MaterialCommunityIcons color={colors.primary} name={icono} size={22} /> : null}
          <Text style={styles.cardTexto} variant="titleMedium">
            {titulo}
          </Text>
          {onEditar ? (
            <Button compact onPress={onEditar}>
              Editar
            </Button>
          ) : null}
        </View>
        {typeof children === "string" ? <Text variant="bodyLarge">{children}</Text> : children}
      </View>
    </Card>
  );
}

function Subtitulo({ icono, children }: { icono: Icono; children: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.subtitulo}>
      <MaterialCommunityIcons color={colors.primary} name={icono} size={22} />
      <Text style={styles.subtituloTexto} variant="titleMedium">
        {children}
      </Text>
    </View>
  );
}

/** Numbered by the unit's place in the contract, so the same unit keeps its number on every screen. */
function EquipoCabecera({ numero, nombre, serie }: { numero: number; nombre: string; serie: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.equipoNombre}>
      <Text variant="titleSmall">{`${numero}. ${nombre}`}</Text>
      {serie ? (
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
          {`Serie ${serie}`}
        </Text>
      ) : null}
    </View>
  );
}

/** A colored tag that says what was done, so it reads before the part's name. */
function Etiqueta({ texto, color, fondo }: { texto: string; color: string; fondo: string }) {
  return (
    <View style={[styles.etiqueta, { backgroundColor: fondo }]}>
      <Text style={{ color }} variant="labelMedium">
        {texto}
      </Text>
    </View>
  );
}

const VERDE = { color: "#1B6D2F", fondo: "#D4F0DA" };

/** Each unit in its own box, with what was done to each of its parts. */
function ResumenRefacciones({
  equipos,
  trabajos,
  nuevas,
}: {
  equipos: { idEquipoSerie: number; nombreEquipo: string; noSerie: string }[];
  trabajos: Trabajo[];
  nuevas: PiezaNueva[];
}) {
  const { colors } = useTheme();
  const estilos: Record<Accion, { texto: string; color: string; fondo: string }> = {
    cambio: {
      texto: "Cambio",
      color: colors.onPrimaryContainer,
      fondo: colors.primaryContainer,
    },
    limpieza: { texto: "Limpieza", color: "#00504F", fondo: "#CDEBEA" },
    verificacion: {
      texto: "Verificación",
      color: colors.onTertiaryContainer,
      fondo: colors.tertiaryContainer,
    },
    retirar: {
      texto: "Desinstalada",
      color: colors.onErrorContainer,
      fondo: colors.errorContainer,
    },
  };
  const grupos = equipos
    .map((e, i) => ({
      numero: i + 1,
      equipo: e,
      partes: [
        ...trabajos
          .filter((t) => t.idEquipoSerie === e.idEquipoSerie)
          .map((t) => ({
            clave: `t-${t.idEquipoDetalleSerie}`,
            etiquetas: ACCIONES.filter((a) => t[a.clave]).map((a) => estilos[a.clave]),
            pieza: t.cambio ? `${t.cantidad}× ${t.nombre}` : t.nombre,
          })),
        ...nuevas
          .filter((n) => n.idEquipoSerie === e.idEquipoSerie)
          .map((n) => ({
            clave: `n-${n.idRefaccion}`,
            etiquetas: [{ texto: "Nueva", ...VERDE }],
            pieza: `${n.cantidad}× ${n.nombre}`,
          })),
      ],
    }))
    .filter((g) => g.partes.length > 0);

  if (grupos.length === 0) return <Text variant="bodyLarge">Ninguna</Text>;
  return (
    <View style={styles.grupos}>
      {grupos.map(({ numero, equipo, partes }) => (
        <View key={equipo.idEquipoSerie} style={[styles.equipoCaja, { borderColor: colors.outlineVariant }]}>
          <View style={styles.equipoCabecera}>
            <EquipoCabecera nombre={equipo.nombreEquipo} numero={numero} serie={equipo.noSerie} />
          </View>
          <Divider />
          <View style={styles.partes}>
            {partes.map((p) => (
              <View key={p.clave} style={styles.parte}>
                <View style={styles.etiquetas}>
                  {p.etiquetas.map((e) => (
                    <Etiqueta key={e.texto} {...e} />
                  ))}
                </View>
                <Text style={styles.parteNombre} variant="bodyMedium">
                  {p.pieza}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function ResumenInsumos({ insumos }: { insumos: Insumo[] }) {
  const { colors } = useTheme();
  if (insumos.length === 0) return <Text variant="bodyLarge">Ninguno</Text>;
  return (
    <View style={styles.partes}>
      {insumos.map((i) => (
        <View key={i.idRefaccion} style={styles.insumo}>
          <View style={[styles.insumoCantidad, { backgroundColor: colors.surfaceVariant }]}>
            <Text variant="titleSmall">{`${i.cantidad}×`}</Text>
          </View>
          <Text style={styles.parteNombre} variant="bodyMedium">
            {i.nombre}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Free text set apart on a tinted block, with an optional caption when there are several. */
function Nota({ titulo, children }: { titulo?: string; children: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.nota}>
      {titulo ? (
        <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
          {titulo}
        </Text>
      ) : null}
      <View style={[styles.notaTexto, { backgroundColor: colors.elevation.level1 }]}>
        <Text variant="bodyMedium">{children}</Text>
      </View>
    </View>
  );
}

/** Read-only information: plain text, so the only box on screen is the one to type in. */
function Dato({
  icono,
  titulo,
  children,
}: {
  icono: keyof typeof MaterialCommunityIcons.glyphMap;
  titulo: string;
  children: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.dato}>
      <MaterialCommunityIcons color={colors.primary} name={icono} size={24} />
      <View style={styles.datoTexto}>
        <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
          {titulo}
        </Text>
        <Text variant="bodyLarge">{children}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grupos: {
    gap: 12,
  },
  conceptoCobro: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  conceptoNombre: {
    flex: 1,
  },
  pregunta: {
    marginBottom: 16,
  },
  opcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 16,
  },
  equipoCaja: {
    borderWidth: 1,
    borderRadius: 12,
  },
  equipoCabecera: {
    padding: 12,
  },
  equipoNombre: {
    gap: 2,
  },
  partes: {
    gap: 10,
    padding: 12,
  },
  parte: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  etiquetas: {
    gap: 4,
  },
  etiqueta: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  parteNombre: {
    flex: 1,
  },
  insumo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  insumoCantidad: {
    minWidth: 44,
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  nota: {
    gap: 6,
  },
  notaTexto: {
    borderRadius: 10,
    padding: 12,
  },
  dato: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 4,
    marginBottom: 24,
  },
  datoTexto: {
    flex: 1,
    gap: 2,
  },
  observaciones: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  opcional: {
    marginBottom: 16,
  },
  separador: {
    marginBottom: 20,
  },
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
  separado: {
    marginTop: 32,
  },
  pantalla: {
    flex: 1,
  },
  paso: {
    marginTop: 16,
    marginHorizontal: 16,
  },
  tituloPaso: {
    flex: 1,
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
    backgroundColor: "#FFFFFF",
  },
  cardContenido: {
    padding: 16,
    paddingTop: 8,
    gap: 12,
  },
  cardCabecera: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 40,
  },
  cardTexto: {
    flex: 1,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  subtituloTexto: {
    flex: 1,
  },
  tituloFila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  equipoGrupo: {
    marginBottom: 8,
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

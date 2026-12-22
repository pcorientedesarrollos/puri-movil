import { AxiosError } from "axios";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  IconButton,
  SegmentedButtons,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

import { ESTADOS, estadoDe } from "@/constants/estados";
import { tieneBorrador } from "@/services/borrador";
import { useTituloDelTecnico } from "@/components/titulo-tecnico";
import { esAdmin, getTecnicoId } from "@/services/auth";
import { fechaLarga, hoyKey, nombreMes, tipoServicioTexto } from "@/services/rutas";
import { getServiciosDelMes, ServicioResumen } from "@/services/servicios";

type Vista = "lista" | "calendario";
type Periodo = "proximos" | "anteriores";

/** A route of the day with its stops, or a single service without route. */
type Bloque = { idRuta: number | null; servicios: ServicioResumen[] };

const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"];
const MAX_PUNTOS = 4;

function mesDe(fecha: string) {
  return fecha.slice(0, 7);
}

function sumarMeses(mes: string, cantidad: number) {
  const [anio, numero] = mes.split("-").map(Number);
  const fecha = new Date(anio, numero - 1 + cantidad, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`;
}

function ultimoDia(mes: string) {
  const [anio, numero] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(anio, numero, 0).getDate()).padStart(2, "0")}`;
}

function periodoDe(fecha: string, hoy: string): Periodo {
  return fecha < hoy ? "anteriores" : "proximos";
}

function capitalizar(texto: string) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function horaDe(servicio: ServicioResumen) {
  return servicio.hora ? servicio.hora.slice(0, 5) : "--:--";
}

function porDia(servicios: ServicioResumen[]) {
  const dias = new Map<string, ServicioResumen[]>();
  servicios.forEach((servicio) => {
    const fecha = servicio.fechaServicio.slice(0, 10);
    dias.set(fecha, [...(dias.get(fecha) ?? []), servicio]);
  });
  return dias;
}

/** Routes keep their stop order; loose services go by hour; blocks by their first hour. */
function bloquesDelDia(servicios: ServicioResumen[]): Bloque[] {
  const rutas = new Map<number, ServicioResumen[]>();
  const bloques: Bloque[] = [];
  servicios.forEach((servicio) => {
    if (servicio.idRuta === null) {
      bloques.push({ idRuta: null, servicios: [servicio] });
      return;
    }
    rutas.set(servicio.idRuta, [...(rutas.get(servicio.idRuta) ?? []), servicio]);
  });
  rutas.forEach((paradas, idRuta) => {
    paradas.sort((a, b) => (a.ordenRuta ?? 0) - (b.ordenRuta ?? 0));
    bloques.push({ idRuta, servicios: paradas });
  });
  return bloques.sort((a, b) => horaDe(a.servicios[0]).localeCompare(horaDe(b.servicios[0])));
}

function abrirServicio(servicio: ServicioResumen) {
  router.push({
    pathname: "/servicio/[id]",
    params: {
      id: String(servicio.idServicioEquipo),
      lat: servicio.latitud === null ? "" : String(servicio.latitud),
      lng: servicio.longitud === null ? "" : String(servicio.longitud),
    },
  });
}

export default function ServiciosScreen() {
  const { colors } = useTheme();
  useTituloDelTecnico("Servicios");
  const hoy = hoyKey();
  const [vista, setVista] = useState<Vista>("lista");
  const [periodo, setPeriodo] = useState<Periodo>("proximos");
  const [mes, setMes] = useState(() => mesDe(hoy));
  const [diaElegido, setDiaElegido] = useState(hoy);
  const [datos, setDatos] = useState<{ mes: string; servicios: ServicioResumen[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);

  const scroll = useRef<ScrollViewInstance>(null);

  const cargar = useCallback(
    () =>
      getTecnicoId()
        .then((idTecnico) => {
          if (!idTecnico) {
            return esAdmin().then((admin) => {
              throw new Error(
                admin ? "Elige un técnico en la pestaña Técnicos." : "No encontramos tu sesión. Inicia sesión de nuevo."
              );
            });
          }
          const [anio, numero] = mes.split("-").map(Number);
          return getServiciosDelMes(idTecnico, anio, numero);
        })
        .then((servicios) => {
          setDatos({ mes, servicios });
          setError(null);
        })
        .catch((err: AxiosError<{ message?: string }>) =>
          setError(err.response?.data?.message ?? err.message ?? "No se pudieron cargar tus servicios.")
        ),
    [mes]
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

  function arriba() {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  /** The calendar opens on today, yesterday, or the month edge closest to today. */
  function diaInicial(mesDestino: string, periodoDestino: Periodo) {
    const actual = mesDe(hoy);
    if (mesDestino < actual) return ultimoDia(mesDestino);
    if (mesDestino > actual) return `${mesDestino}-01`;
    if (periodoDestino === "proximos") return hoy;
    const ayer = new Date(`${hoy}T12:00:00`);
    ayer.setDate(ayer.getDate() - 1);
    const fecha = `${ayer.getFullYear()}-${String(ayer.getMonth() + 1).padStart(2, "0")}-${String(ayer.getDate()).padStart(2, "0")}`;
    return mesDe(fecha) === mesDestino ? fecha : hoy;
  }

  /** Past months open on Anteriores and future ones on Próximos. */
  function cambiarMes(cantidad: number) {
    const nuevo = sumarMeses(mes, cantidad);
    const actual = mesDe(hoy);
    const nuevoPeriodo: Periodo = nuevo < actual ? "anteriores" : nuevo > actual ? "proximos" : periodo;
    setMes(nuevo);
    setPeriodo(nuevoPeriodo);
    setDiaElegido(diaInicial(nuevo, nuevoPeriodo));
    arriba();
  }

  function cambiarPeriodo(nuevo: Periodo) {
    setPeriodo(nuevo);
    setDiaElegido(diaInicial(mes, nuevo));
    arriba();
  }

  function elegirDia(fecha: string) {
    setDiaElegido(fecha);
    setPeriodo(periodoDe(fecha, hoy));
  }

  function irAHoy() {
    setPeriodo("proximos");
    setDiaElegido(hoy);
    setMes(mesDe(hoy));
    arriba();
  }

  const [anio, numeroMes] = mes.split("-").map(Number);
  const cargando = datos?.mes !== mes;
  const diasDelMes = porDia(datos && !cargando ? datos.servicios : []);
  const dias = new Map(Array.from(diasDelMes).filter(([fecha]) => periodoDe(fecha, hoy) === periodo));
  const fechas = Array.from(dias.keys()).sort();
  if (periodo === "anteriores") fechas.reverse();
  const textoPeriodo = periodo === "proximos" ? "próximos" : "anteriores";

  return (
    <View style={[styles.pantalla, { backgroundColor: colors.background }]}>
      <View style={styles.barra}>
        <IconButton accessibilityLabel="Mes anterior" icon="chevron-left" onPress={() => cambiarMes(-1)} />
        <Text style={styles.mes} variant="titleMedium">
          {capitalizar(nombreMes(numeroMes))} {anio}
        </Text>
        <IconButton accessibilityLabel="Mes siguiente" icon="chevron-right" onPress={() => cambiarMes(1)} />
        <Button mode="outlined" onPress={irAHoy} style={styles.hoy}>
          Hoy
        </Button>
      </View>
      <SegmentedButtons
        buttons={[
          { value: "lista", label: "Lista", icon: "format-list-bulleted" },
          { value: "calendario", label: "Calendario", icon: "calendar-month-outline" },
        ]}
        onValueChange={(valor) => setVista(valor as Vista)}
        style={styles.segmentos}
        value={vista}
      />
      <SegmentedButtons
        buttons={[
          { value: "proximos", label: "Próximos", icon: "calendar-arrow-right" },
          { value: "anteriores", label: "Anteriores", icon: "history" },
        ]}
        density="small"
        onValueChange={(valor) => cambiarPeriodo(valor as Periodo)}
        style={styles.segmentosPeriodo}
        value={periodo}
      />

      <ScrollView
        contentContainerStyle={styles.contenido}
        ref={scroll}
        refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      >
        {cargando && !error ? <ActivityIndicator style={styles.cargando} /> : null}
        {error ? (
          <View style={styles.centro}>
            <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
              {error}
            </Text>
            <Button mode="contained-tonal" onPress={recargar} style={styles.reintentar}>
              Reintentar
            </Button>
          </View>
        ) : null}

        {!cargando && !error && vista === "lista" ? (
          fechas.length === 0 ? (
            <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
              Sin servicios {textoPeriodo} en {nombreMes(numeroMes)}.
            </Text>
          ) : (
            fechas.map((fecha) => (
              <View key={fecha}>
                <EncabezadoDia fecha={fecha} hoy={hoy} />
                <Bloques servicios={dias.get(fecha) ?? []} />
              </View>
            ))
          )
        ) : null}

        {!cargando && !error && vista === "calendario" ? (
          <>
            <Calendario
              anio={anio}
              dias={dias}
              diaElegido={diaElegido}
              hoy={hoy}
              mes={numeroMes}
              onElegir={elegirDia}
            />
            <EncabezadoDia fecha={diaElegido} hoy={hoy} />
            {dias.has(diaElegido) ? (
              <Bloques servicios={dias.get(diaElegido) ?? []} />
            ) : (
              <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
                Sin servicios este día.
              </Text>
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function EncabezadoDia({ fecha, hoy }: { fecha: string; hoy: string }) {
  const { colors } = useTheme();
  const esHoy = fecha === hoy;
  return (
    <Text
      style={[styles.dia, { color: esHoy ? colors.primary : colors.onSurfaceVariant }]}
      variant="labelLarge"
    >
      {esHoy ? "Hoy · " : ""}
      {capitalizar(fechaLarga(fecha))}
    </Text>
  );
}

function Bloques({ servicios }: { servicios: ServicioResumen[] }) {
  const { colors } = useTheme();
  return (
    <>
      {bloquesDelDia(servicios).map((bloque) => (
        <Card
          key={bloque.idRuta ?? `suelto-${bloque.servicios[0].idServicioEquipo}`}
          mode="outlined"
          style={styles.card}
        >
          <View>
            {bloque.idRuta !== null ? (
              <Text
                style={[styles.ruta, { color: colors.onSurfaceVariant }]}
                variant="labelMedium"
              >
                Ruta · {bloque.servicios.length} {bloque.servicios.length === 1 ? "parada" : "paradas"}
              </Text>
            ) : null}
            {bloque.servicios.map((servicio, index) => (
              <FilaServicio
                key={servicio.idServicioEquipo}
                parada={bloque.idRuta !== null ? index + 1 : null}
                servicio={servicio}
              />
            ))}
          </View>
        </Card>
      ))}
    </>
  );
}

function FilaServicio({ servicio, parada }: { servicio: ServicioResumen; parada: number | null }) {
  const { colors } = useTheme();
  return (
    <TouchableRipple accessibilityRole="button" onPress={() => abrirServicio(servicio)} style={styles.fila}>
      <View style={styles.filaContenido}>
        {parada !== null ? (
          <View style={[styles.parada, { backgroundColor: colors.surfaceVariant }]}>
            <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
              {parada}
            </Text>
          </View>
        ) : null}
        <View style={[styles.punto, { backgroundColor: estadoDe(servicio.status).color }]} />
        <Text numberOfLines={1} style={styles.hora} variant="titleSmall">
          {horaDe(servicio)}
        </Text>
        <View style={styles.filaTexto}>
          <Text numberOfLines={1} variant="titleSmall">
            {servicio.cliente}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
            {tipoServicioTexto(servicio.tipoServicio)}
            {servicio.status === "POR_CONFIRMAR" ? (
              <Text style={{ color: estadoDe(servicio.status).color }}>{"  ·  Por confirmar"}</Text>
            ) : tieneBorrador(String(servicio.idServicioEquipo)) ? (
              <Text style={{ color: colors.error }}>{"  ·  Reporte sin terminar"}</Text>
            ) : null}
          </Text>
        </View>
      </View>
    </TouchableRipple>
  );
}

function Calendario({
  anio,
  mes,
  dias,
  diaElegido,
  hoy,
  onElegir,
}: {
  anio: number;
  mes: number;
  dias: Map<string, ServicioResumen[]>;
  diaElegido: string;
  hoy: string;
  onElegir: (fecha: string) => void;
}) {
  const { colors } = useTheme();
  const huecos = (new Date(anio, mes - 1, 1).getDay() + 6) % 7;
  const totalDias = new Date(anio, mes, 0).getDate();
  const celdas: (string | null)[] = Array.from({ length: huecos }, () => null);
  for (let dia = 1; dia <= totalDias; dia++) {
    celdas.push(`${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`);
  }
  while (celdas.length % 7 !== 0) celdas.push(null);

  return (
    <View style={styles.calendario}>
      <View style={styles.semana}>
        {DIAS_SEMANA.map((dia, index) => (
          <Text key={index} style={[styles.celda, styles.diaSemana, { color: colors.onSurfaceVariant }]} variant="labelMedium">
            {dia}
          </Text>
        ))}
      </View>
      <View style={styles.semana}>
        {celdas.map((fecha, index) => {
          if (!fecha) return <View key={`hueco-${index}`} style={styles.celda} />;
          const servicios = dias.get(fecha) ?? [];
          const elegido = fecha === diaElegido;
          const esHoy = fecha === hoy;
          return (
            <TouchableRipple
              accessibilityLabel={`${fechaLarga(fecha)}, ${servicios.length} servicios`}
              accessibilityRole="button"
              borderless
              key={fecha}
              onPress={() => onElegir(fecha)}
              style={styles.celda}
            >
              <View style={styles.celdaContenido}>
                <View
                  style={[
                    styles.numero,
                    elegido && { backgroundColor: colors.primary },
                    !elegido && esHoy && { borderColor: colors.primary, borderWidth: 1 },
                  ]}
                >
                  <Text
                    style={{ color: elegido ? colors.onPrimary : esHoy ? colors.primary : colors.onSurface }}
                    variant="bodyMedium"
                  >
                    {Number(fecha.slice(8))}
                  </Text>
                </View>
                <View style={styles.puntos}>
                  {servicios.slice(0, MAX_PUNTOS).map((servicio) => (
                    <View
                      key={servicio.idServicioEquipo}
                      style={[styles.puntoChico, { backgroundColor: estadoDe(servicio.status).color }]}
                    />
                  ))}
                  {servicios.length > MAX_PUNTOS ? (
                    <Text style={[styles.mas, { color: colors.onSurfaceVariant }]}>+{servicios.length - MAX_PUNTOS}</Text>
                  ) : null}
                </View>
              </View>
            </TouchableRipple>
          );
        })}
      </View>
      <View style={styles.leyenda}>
        {Object.values(ESTADOS).map((estado) => (
          <View key={estado.nombre} style={styles.leyendaItem}>
            <View style={[styles.puntoChico, { backgroundColor: estado.color }]} />
            <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
              {estado.nombre}
            </Text>
          </View>
        ))}
        <View style={styles.leyendaItem}>
          <View style={[styles.hoyMuestra, { borderColor: colors.primary }]} />
          <Text style={{ color: colors.onSurfaceVariant }} variant="labelMedium">
            Hoy
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  barra: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  mes: {
    flex: 1,
    textAlign: "center",
  },
  hoy: {
    marginRight: 12,
  },
  segmentos: {
    marginHorizontal: 16,
    marginTop: 8,
  },
  segmentosPeriodo: {
    marginHorizontal: 16,
    marginVertical: 8,
  },
  contenido: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  cargando: {
    marginTop: 48,
  },
  centro: {
    alignItems: "center",
    paddingTop: 48,
  },
  reintentar: {
    marginTop: 16,
  },
  vacio: {
    textAlign: "center",
    paddingVertical: 32,
  },
  dia: {
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    marginBottom: 8,
  },
  ruta: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  fila: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  filaContenido: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
  },
  parada: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  punto: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  hora: {
    fontVariant: ["tabular-nums"],
    minWidth: 56,
  },
  filaTexto: {
    flex: 1,
    minWidth: 0,
  },
  calendario: {
    marginTop: 4,
  },
  semana: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  celda: {
    width: `${100 / 7}%`,
    alignItems: "center",
  },
  diaSemana: {
    textAlign: "center",
    paddingVertical: 6,
  },
  celdaContenido: {
    alignItems: "center",
    paddingVertical: 4,
    minHeight: 52,
  },
  numero: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  puntos: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 4,
    height: 10,
  },
  puntoChico: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  mas: {
    fontSize: 9,
  },
  leyenda: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 8,
  },
  leyendaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  hoyMuestra: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
  },
});

import { memo, useCallback, useMemo, useRef, useState } from "react";
import { Keyboard, SectionList, StyleSheet, View } from "react-native";
import {
  Button,
  Divider,
  IconButton,
  Modal,
  Portal,
  Searchbar,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";
import SignatureScreen, { SignatureViewRef } from "react-native-signature-canvas";

export function Stepper({
  valor,
  maximo,
  onCambio,
}: {
  valor: number;
  maximo: number;
  onCambio: (valor: number) => void;
}) {
  return (
    <View style={styles.stepper}>
      <IconButton
        accessibilityLabel="Menos"
        disabled={valor <= 1}
        icon="minus"
        mode="outlined"
        onPress={() => onCambio(valor - 1)}
        size={20}
      />
      <Text style={styles.stepperValor} variant="titleMedium">
        {valor}
      </Text>
      <IconButton
        accessibilityLabel="Más"
        disabled={valor >= maximo}
        icon="plus"
        mode="outlined"
        onPress={() => onCambio(valor + 1)}
        size={20}
      />
    </View>
  );
}

/** Options with a `grupo` are listed under that heading, in order of first appearance. */
export type Opcion = {
  clave: string;
  titulo: string;
  detalle?: string;
  grupo?: string;
};

/** Lower is closer: the whole name, its start, the start of one of its words, anywhere else. */
function rangoDeCoincidencia(titulo: string, filtro: string) {
  if (titulo === filtro) return 0;
  if (titulo.startsWith(filtro)) return 1;
  if (titulo.split(/[^a-z0-9]+/).some((palabra) => palabra.startsWith(filtro))) return 2;
  return 3;
}

export function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Full-height list with search; picking an option is a single tap. */
export function Buscador({
  visible,
  titulo,
  opciones,
  vacio,
  onElegir,
  onCerrar,
}: {
  visible: boolean;
  titulo: string;
  opciones: Opcion[];
  vacio: string;
  onElegir: (clave: string) => void;
  onCerrar: () => void;
}) {
  // Mounting the list only while open lets each search start empty with no reset step.
  return visible ? <BuscadorAbierto {...{ titulo, opciones, vacio, onElegir, onCerrar }} /> : null;
}

function BuscadorAbierto({
  titulo,
  opciones,
  vacio,
  onElegir,
  onCerrar,
}: {
  titulo: string;
  opciones: Opcion[];
  vacio: string;
  onElegir: (clave: string) => void;
  onCerrar: () => void;
}) {
  const { colors } = useTheme();
  const [busqueda, setBusqueda] = useState("");
  const filtro = normalizar(busqueda.trim());

  // The catalog can hold thousands of parts: normalize once, not on every keystroke.
  const indice = useMemo(
    () =>
      opciones.map((o) => ({
        opcion: o,
        titulo: normalizar(o.titulo),
        texto: normalizar(`${o.titulo} ${o.detalle ?? ""}`),
      })),
    [opciones],
  );
  const secciones = useMemo(() => {
    const lista: {
      titulo?: string;
      data: { opcion: Opcion; rango: number }[];
    }[] = [];
    const porGrupo = new Map<string | undefined, { opcion: Opcion; rango: number }[]>();
    for (const { opcion, titulo, texto } of indice) {
      if (filtro && !texto.includes(filtro)) continue;
      const item = {
        opcion,
        rango: filtro ? rangoDeCoincidencia(titulo, filtro) : 0,
      };
      const data = porGrupo.get(opcion.grupo);
      if (data) data.push(item);
      else {
        const nueva = [item];
        porGrupo.set(opcion.grupo, nueva);
        lista.push({ titulo: opcion.grupo, data: nueva });
      }
    }
    // Stable sort: same rank keeps the catalog's alphabetical order.
    return lista.map((s) => ({
      titulo: s.titulo,
      data: s.data.sort((a, b) => a.rango - b.rango).map((i) => i.opcion),
    }));
  }, [indice, filtro]);

  const renderItem = useCallback(
    ({ item }: { item: Opcion }) => <FilaOpcion onElegir={onElegir} opcion={item} />,
    [onElegir],
  );

  return (
    <Portal>
      <Modal
        contentContainerStyle={[styles.buscador, { backgroundColor: colors.surface }]}
        onDismiss={onCerrar}
        visible
      >
        <View style={styles.buscadorCabecera}>
          <Text style={styles.buscadorTitulo} variant="titleLarge">
            {titulo}
          </Text>
          <IconButton accessibilityLabel="Cerrar" icon="close" onPress={onCerrar} />
        </View>
        <Searchbar onChangeText={setBusqueda} placeholder="Buscar" style={styles.busqueda} value={busqueda} />
        <SectionList
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
              {opciones.length === 0 ? vacio : "Sin resultados"}
            </Text>
          }
          initialNumToRender={15}
          keyExtractor={(o) => o.clave}
          keyboardShouldPersistTaps="handled"
          maxToRenderPerBatch={15}
          renderItem={renderItem}
          renderSectionHeader={({ section }) =>
            section.titulo ? (
              <Text
                style={[styles.grupo, { backgroundColor: colors.surface, color: colors.primary }]}
                variant="labelLarge"
              >
                {section.titulo}
              </Text>
            ) : null
          }
          sections={secciones}
          windowSize={5}
        />
      </Modal>
    </Portal>
  );
}

const FilaOpcion = memo(function FilaOpcion({
  opcion,
  onElegir,
}: {
  opcion: Opcion;
  onElegir: (clave: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableRipple onPress={() => onElegir(opcion.clave)} style={styles.opcion}>
      <View>
        <Text variant="bodyLarge">{opcion.titulo}</Text>
        {opcion.detalle ? (
          <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
            {opcion.detalle}
          </Text>
        ) : null}
      </View>
    </TouchableRipple>
  );
});

const ESTILO_FIRMA = `
  .m-signature-pad { box-shadow: none; border: none; }
  .m-signature-pad--body { border: none; }
  .m-signature-pad--footer { display: none; margin: 0; }
  body, html { width: 100%; height: 100%; }
`;

// The library sizes the canvas only on load; when the keyboard resizes the pad,
// the canvas no longer matches its box and strokes stop registering.
const REDIMENSIONAR_CON_LA_VISTA = `window.addEventListener("resize", resizeCanvas); true;`;

/** The stroke is saved on every lift of the finger: there is no "save" step. */
export function FirmaPad({ onFirma }: { onFirma: (imagen: string | null) => void }) {
  const { colors } = useTheme();
  const firma = useRef<SignatureViewRef>(null);

  return (
    <View style={styles.firmaCaja}>
      <View style={[styles.firma, { borderColor: colors.outline }]}>
        <SignatureScreen
          autoClear={false}
          backgroundColor="#ffffff"
          descriptionText=""
          onBegin={Keyboard.dismiss}
          onEmpty={() => onFirma(null)}
          onEnd={() => firma.current?.readSignature()}
          onOK={onFirma}
          penColor="#191C20"
          ref={firma}
          webStyle={ESTILO_FIRMA}
          webviewProps={{ injectedJavaScript: REDIMENSIONAR_CON_LA_VISTA }}
        />
      </View>
      <Button
        icon="eraser"
        onPress={() => {
          firma.current?.clearSignature();
          onFirma(null);
        }}
        style={styles.borrar}
      >
        Borrar firma
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepperValor: {
    minWidth: 28,
    textAlign: "center",
  },
  buscador: {
    marginHorizontal: 12,
    marginVertical: 48,
    borderRadius: 28,
    paddingBottom: 8,
    flex: 1,
    overflow: "hidden",
  },
  buscadorCabecera: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 24,
    paddingTop: 8,
  },
  buscadorTitulo: {
    flex: 1,
  },
  busqueda: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  grupo: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
  },
  opcion: {
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  vacio: {
    textAlign: "center",
    padding: 32,
  },
  firmaCaja: {
    flex: 1,
  },
  firma: {
    flex: 1,
    // Low enough for the name field to stay above the keyboard; the pad grows back when it closes.
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  borrar: {
    alignSelf: "flex-end",
    marginTop: 4,
  },
});

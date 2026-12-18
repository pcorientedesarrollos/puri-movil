import { useRef, useState } from "react";
import { Keyboard, SectionList, StyleSheet, View } from "react-native";
import { Button, Divider, IconButton, Modal, Portal, Searchbar, Text, TouchableRipple, useTheme } from "react-native-paper";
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
export type Opcion = { clave: string; titulo: string; detalle?: string; grupo?: string };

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
  const { colors } = useTheme();
  const [busqueda, setBusqueda] = useState("");
  const filtro = normalizar(busqueda.trim());
  const visibles = filtro
    ? opciones.filter((o) => normalizar(`${o.titulo} ${o.detalle ?? ""}`).includes(filtro))
    : opciones;
  const secciones: { titulo?: string; data: Opcion[] }[] = [];
  for (const opcion of visibles) {
    const seccion = secciones.find((s) => s.titulo === opcion.grupo);
    if (seccion) seccion.data.push(opcion);
    else secciones.push({ titulo: opcion.grupo, data: [opcion] });
  }

  function cerrar() {
    setBusqueda("");
    onCerrar();
  }

  return (
    <Portal>
      <Modal
        contentContainerStyle={[styles.buscador, { backgroundColor: colors.surface }]}
        onDismiss={cerrar}
        visible={visible}
      >
        <View style={styles.buscadorCabecera}>
          <Text style={styles.buscadorTitulo} variant="titleLarge">
            {titulo}
          </Text>
          <IconButton accessibilityLabel="Cerrar" icon="close" onPress={cerrar} />
        </View>
        <Searchbar
          onChangeText={setBusqueda}
          placeholder="Buscar"
          style={styles.busqueda}
          value={busqueda}
        />
        <SectionList
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <Text style={[styles.vacio, { color: colors.onSurfaceVariant }]} variant="bodyLarge">
              {opciones.length === 0 ? vacio : "Sin resultados"}
            </Text>
          }
          keyExtractor={(o) => o.clave}
          keyboardShouldPersistTaps="handled"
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
          renderItem={({ item }) => (
            <TouchableRipple
              onPress={() => {
                setBusqueda("");
                onElegir(item.clave);
              }}
              style={styles.opcion}
            >
              <View>
                <Text variant="bodyLarge">{item.titulo}</Text>
                {item.detalle ? (
                  <Text style={{ color: colors.onSurfaceVariant }} variant="bodyMedium">
                    {item.detalle}
                  </Text>
                ) : null}
              </View>
            </TouchableRipple>
          )}
        />
      </Modal>
    </Portal>
  );
}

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
    minHeight: 220,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  borrar: {
    alignSelf: "flex-end",
    marginTop: 4,
  },
});

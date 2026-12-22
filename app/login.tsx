import { router } from "expo-router";
import { AxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import { Image, Keyboard, ScrollViewInstance, StyleSheet, Text } from "react-native";
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Card, Screen, TextField, colors, spacing } from "@/design-system";
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  esAdmin,
  getBiometricLabel,
  hasStoredSession,
  login,
} from "@/services/auth";
import { detenerSiNoHaySesion } from "@/services/seguimiento";

type ApiErrorResponse = {
  message?: string;
  error?: string | boolean;
};

export default function LoginScreen() {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState("Entrar con biometría");
  const [isBiometricLoading, setIsBiometricLoading] = useState(false);
  const [tecladoAbierto, setTecladoAbierto] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  // Edge-to-edge Android does not resize the window for the keyboard, so the screen ends where the keyboard
  // starts; Screen already pads the navigation bar, which the keyboard covers too.
  const teclado = useAnimatedKeyboard();
  const sobreElTeclado = useAnimatedStyle(() => ({
    paddingBottom: Math.max(teclado.height.value - insets.bottom, 0),
  }));

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", () =>
      setTecladoAbierto(true)
    );
    const ocultar = Keyboard.addListener("keyboardDidHide", () =>
      setTecladoAbierto(false)
    );

    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, []);

  useEffect(() => {
    if (!tecladoAbierto) return;
    const id = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(id);
  }, [tecladoAbierto]);

  useEffect(() => {
    let isMounted = true;

    async function checkBiometrics() {
      try {
        const [hasSession, canUse] = await Promise.all([
          hasStoredSession(),
          canUseBiometrics(),
        ]);

        if (!isMounted) return;

        setBiometricAvailable(hasSession && canUse);

        if (hasSession && canUse) {
          setBiometricLabel(await getBiometricLabel());
        }
      } catch {
        if (isMounted) {
          setBiometricAvailable(false);
        }
      }
    }

    checkBiometrics();
    detenerSiNoHaySesion().catch(() => undefined);

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleLogin() {
    const cleanUsuario = usuario.trim();

    if (!cleanUsuario || !password) {
      setError("Ingresa usuario y contraseña.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const sesion = await login(cleanUsuario, password);
      router.replace(sesion.esAdmin ? "/tecnicos" : "/rutas");
    } catch (err) {
      const axiosError = err as AxiosError<ApiErrorResponse>;
      const backendMessage = axiosError.response?.data?.message;

      console.log("Login error", {
        message: axiosError.message,
        status: axiosError.response?.status,
        data: axiosError.response?.data,
        url: axiosError.config?.url,
        baseURL: axiosError.config?.baseURL,
      });

      setError(
        backendMessage ??
          "No pudimos iniciar sesión. Revisa tus credenciales o la conexión."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBiometricLogin() {
    setError("");
    setIsBiometricLoading(true);

    try {
      const hasSession = await hasStoredSession();

      if (!hasSession) {
        setBiometricAvailable(false);
        setError("Inicia sesión con usuario y contraseña primero.");
        return;
      }

      const success = await authenticateWithBiometrics();

      if (!success) {
        setError("No pudimos verificar tu identidad.");
        return;
      }

      router.replace((await esAdmin()) ? "/tecnicos" : "/rutas");
    } catch {
      setError("No pudimos iniciar sesión con biometría.");
    } finally {
      setIsBiometricLoading(false);
    }
  }

  return (
    <Animated.View style={[styles.keyboard, sobreElTeclado]}>
      <Screen scrollRef={scrollRef}>
        <Card style={styles.card}>
          <Image
            accessibilityLabel="Purifreze"
            resizeMode="contain"
            source={require("@/assets/images/PURIFREZE_LOGO_SERVICIOS.png")}
            style={tecladoAbierto ? styles.logoChico : styles.logo}
          />

          <TextField
            autoCapitalize="none"
            label="Usuario"
            onChangeText={setUsuario}
            value={usuario}
          />
          <TextField
            label="Contraseña"
            onChangeText={setPassword}
            secureTextEntry
            value={password}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            disabled={isSubmitting}
            label={isSubmitting ? "Entrando..." : "Entrar"}
            onPress={handleLogin}
          />
          {biometricAvailable ? (
            <Button
              disabled={isSubmitting || isBiometricLoading}
              icon={biometricLabel.includes("Face ID") ? "face-recognition" : "fingerprint"}
              accessibilityLabel={biometricLabel}
              label={isBiometricLoading ? "Verificando..." : undefined}
              onPress={handleBiometricLogin}
              variant="secondary"
            />
          ) : null}
        </Card>
      </Screen>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
  },
  card: {
    marginTop: "auto",
    marginBottom: "auto",
    gap: spacing.lg,
  },
  logo: {
    alignSelf: "center",
    height: 180,
    width: 180,
  },
  logoChico: {
    alignSelf: "center",
    height: 96,
    width: 96,
  },
  error: {
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
});

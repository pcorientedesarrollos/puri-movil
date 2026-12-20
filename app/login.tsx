import { router } from "expo-router";
import { AxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollViewInstance,
  StyleSheet,
  Text,
} from "react-native";

import { Button, Card, Screen, TextField, colors, spacing } from "@/design-system";
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  getBiometricLabel,
  hasStoredSession,
  login,
} from "@/services/auth";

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
      await login(cleanUsuario, password);
      router.replace("/rutas");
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

      router.replace("/rutas");
    } catch {
      setError("No pudimos iniciar sesión con biometría.");
    } finally {
      setIsBiometricLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
      style={styles.keyboard}
    >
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
    </KeyboardAvoidingView>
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

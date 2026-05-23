# Solucion de errores Expo + Android Emulator

## Problema

Al abrir la app con Expo en Android puede aparecer alguno de estos errores:

```text
cmd: Can't find service: package
cmd: Failure calling service package: Broken pipe (32)
```

Esto suele pasar despues de presionar `a` en la terminal de Expo:

```text
› Press a │ open Android
```

## Por que pasa

Expo usa `adb` para pedirle al emulador Android que abra Expo Go.

El error aparece cuando el emulador ya esta visible, pero Android todavia no termino de iniciar sus servicios internos. El servicio que falla se llama `package`, y Android lo usa para listar, instalar y abrir aplicaciones.

Por eso Expo no puede abrir la app aunque Metro este funcionando correctamente.

Este problema no indica un error en el codigo de la app ni en la conexion con el backend.

## Como corregirlo

Primero reinicia ADB:

```powershell
adb kill-server
adb start-server
adb devices
```

Espera a que `adb devices` muestre el emulador como `device`:

```text
List of devices attached
emulator-5554    device
```

Despues vuelve a la terminal de Expo y presiona:

```text
a
```

## Si sigue fallando

Reinicia el emulador desde Android Studio:

1. Abre Android Studio.
2. Entra a Device Manager.
3. Busca el emulador, por ejemplo `Medium_Phone`.
4. Usa `Cold Boot Now`.
5. Espera a que aparezca la pantalla de inicio de Android.
6. Vuelve a Expo y presiona `a`.

Si el emulador sigue fallando despues de varios intentos, usa `Wipe Data` en el mismo menu del Device Manager y vuelve a abrirlo.

## Como evitarlo

Usa este flujo:

1. Abre primero el emulador.
2. Espera a que Android termine de cargar completamente.
3. Confirma que ADB lo detecta:

```powershell
adb devices
```

4. Inicia Expo limpiando cache:

```powershell
npx expo start -c
```

5. Cuando Metro este listo, presiona:

```text
a
```

## Flujo rapido recomendado

```powershell
adb devices
npx expo start -c
```

Si el emulador aparece como `offline`, espera unos segundos y vuelve a correr:

```powershell
adb devices
```

Solo presiona `a` cuando el emulador aparezca como `device`.

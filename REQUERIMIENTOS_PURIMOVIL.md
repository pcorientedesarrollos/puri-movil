# Requerimientos Del Sistema PuriMovil
To continue this session, run codex resume 019e7107-d6a6-7382-9e50-d507f0ce0fcc
## 1.2.1. Analisis de requerimientos

A continuacion, se muestran las tablas en donde se hace la demostracion de algunos de los requerimientos tomados en cuenta para el desarrollo del sistema **PuriMovil**, con el objetivo de cubrir las necesidades operativas de los tecnicos de campo de Purifreze.

Este sistema tiene como finalidad digitalizar el proceso de atencion de servicios tecnicos, permitiendo al tecnico consultar sus trabajos asignados, revisar informacion del cliente, iniciar rutas, registrar refacciones, generar reportes y finalizar servicios desde una aplicacion movil.

**Tabla 1. Requerimientos funcionales del sistema PuriMovil.**

| RF | Campo | Descripcion |
|---|---|---|
| RF 01 | NOMBRE | LOGIN |
| RF 01 | RESUMEN | Proceso que permite al tecnico acceder al sistema para consultar y gestionar sus servicios asignados. |
| RF 01 | ENTRADA | Usuario y contrasena registrados en el sistema. |
| RF 01 | RESULTADO | El usuario accede al sistema con una sesion valida y permisos correspondientes al perfil de tecnico. |
| RF 02 | NOMBRE | INICIO DE SESION CON BIOMETRIA |
| RF 02 | RESUMEN | Proceso que permite al tecnico ingresar al sistema utilizando autenticacion biometrica cuando ya existe una sesion almacenada. |
| RF 02 | ENTRADA | Huella digital, reconocimiento facial o metodo biometrico disponible en el dispositivo movil. |
| RF 02 | RESULTADO | El tecnico accede al sistema sin volver a capturar usuario y contrasena. |
| RF 03 | NOMBRE | CONSULTAR SERVICIOS ASIGNADOS |
| RF 03 | RESUMEN | Proceso que permite mostrar al tecnico la lista de servicios relacionados con su identificador de tecnico. |
| RF 03 | ENTRADA | Identificador del tecnico obtenido durante el inicio de sesion. |
| RF 03 | RESULTADO | Se visualiza una lista de servicios con cliente, sucursal, contrato, fecha, hora, tipo de servicio, estatus y total de equipos. |
| RF 04 | NOMBRE | ACTUALIZAR LISTA DE SERVICIOS |
| RF 04 | RESUMEN | Proceso que permite recargar la informacion de servicios asignados sin cerrar la aplicacion. |
| RF 04 | ENTRADA | Accion de actualizacion realizada por el tecnico. |
| RF 04 | RESULTADO | Se obtiene informacion actualizada desde el servidor sobre los servicios asignados. |
| RF 05 | NOMBRE | CONSULTAR DETALLE DE SERVICIO |
| RF 05 | RESUMEN | Proceso que permite revisar la informacion completa de un servicio seleccionado. |
| RF 05 | ENTRADA | Identificador del servicio seleccionado. |
| RF 05 | RESULTADO | Se muestra informacion del contrato, cliente, sucursal, tecnico asignado, contacto, equipos, ubicacion y estatus del servicio. |
| RF 06 | NOMBRE | INICIAR RUTA HACIA SUCURSAL |
| RF 06 | RESUMEN | Proceso que permite abrir una aplicacion de mapas para guiar al tecnico hacia la direccion de la sucursal. |
| RF 06 | ENTRADA | Direccion registrada de la sucursal del cliente. |
| RF 06 | RESULTADO | El dispositivo abre la ruta de navegacion hacia la sucursal correspondiente. |
| RF 07 | NOMBRE | CALCULAR DISTANCIA APROXIMADA |
| RF 07 | RESUMEN | Proceso que permite estimar la distancia entre la ubicacion actual del tecnico y la sucursal del servicio. |
| RF 07 | ENTRADA | Coordenadas del tecnico y coordenadas de la sucursal. |
| RF 07 | RESULTADO | Se muestra una distancia aproximada en metros o kilometros cuando existe informacion de ubicacion disponible. |
| RF 08 | NOMBRE | CAMBIAR ESTATUS DEL SERVICIO |
| RF 08 | RESUMEN | Proceso que permite actualizar el estado operativo de un servicio durante su atencion. |
| RF 08 | ENTRADA | Identificador del servicio y nuevo estatus seleccionado. |
| RF 08 | RESULTADO | El servicio cambia de estado, por ejemplo confirmado, en proceso, realizado o cancelado. |
| RF 09 | NOMBRE | CONSULTAR EQUIPOS DEL SERVICIO |
| RF 09 | RESUMEN | Proceso que permite visualizar los equipos relacionados con el servicio asignado. |
| RF 09 | ENTRADA | Identificador del servicio seleccionado. |
| RF 09 | RESULTADO | Se muestra la lista de equipos con numero de serie, modelo, descripcion y estado cuando la informacion esta disponible. |
| RF 10 | NOMBRE | CONSULTAR INVENTARIO DEL TECNICO |
| RF 10 | RESUMEN | Proceso que permite al tecnico revisar las refacciones asignadas a su inventario. |
| RF 10 | ENTRADA | Identificador del tecnico en sesion. |
| RF 10 | RESULTADO | Se muestra el total de refacciones, piezas nuevas, piezas usadas, valor estimado e informacion de cada refaccion. |
| RF 11 | NOMBRE | SELECCIONAR REFACCIONES USADAS |
| RF 11 | RESUMEN | Proceso que permite elegir las refacciones utilizadas durante la atencion de un servicio. |
| RF 11 | ENTRADA | Inventario disponible del tecnico, refaccion seleccionada y cantidad utilizada. |
| RF 11 | RESULTADO | El sistema registra de forma preliminar las refacciones seleccionadas para continuar con el reporte del servicio. |
| RF 12 | NOMBRE | GENERAR REPORTE DE SERVICIO |
| RF 12 | RESUMEN | Proceso que permite capturar la informacion final del trabajo realizado por el tecnico. |
| RF 12 | ENTRADA | Observaciones finales, datos del servicio, informacion del cliente, sucursal, tecnico y equipos atendidos. |
| RF 12 | RESULTADO | Se genera un reporte con la informacion necesaria para documentar la atencion del servicio. |
| RF 13 | NOMBRE | PROGRAMAR PROXIMO SERVICIO |
| RF 13 | RESUMEN | Proceso que permite indicar el periodo sugerido para el siguiente mantenimiento. |
| RF 13 | ENTRADA | Seleccion del periodo del proximo servicio en meses. |
| RF 13 | RESULTADO | El sistema envia al servidor la informacion necesaria para calcular o registrar el siguiente servicio. |
| RF 14 | NOMBRE | CAPTURAR FIRMA DEL CLIENTE |
| RF 14 | RESUMEN | Proceso que permite obtener la firma de conformidad del cliente o responsable en sitio. |
| RF 14 | ENTRADA | Nombre del firmante y firma capturada en pantalla. |
| RF 14 | RESULTADO | La firma del cliente queda asociada al reporte del servicio. |
| RF 15 | NOMBRE | CAPTURAR FIRMA DEL TECNICO |
| RF 15 | RESUMEN | Proceso que permite registrar la firma del tecnico responsable del servicio. |
| RF 15 | ENTRADA | Nombre del tecnico y firma capturada en pantalla. |
| RF 15 | RESULTADO | La firma del tecnico queda asociada al reporte del servicio. |
| RF 16 | NOMBRE | FINALIZAR SERVICIO |
| RF 16 | RESUMEN | Proceso que permite cerrar el servicio una vez capturada la informacion del reporte. |
| RF 16 | ENTRADA | Identificador del servicio, observaciones, firmas y periodo de proximo servicio cuando aplique. |
| RF 16 | RESULTADO | El servicio queda finalizado en el sistema y la informacion del reporte se envia al backend. |
| RF 17 | NOMBRE | CONSULTAR PERFIL DEL USUARIO |
| RF 17 | RESUMEN | Proceso que permite al usuario consultar informacion basica de la sesion activa. |
| RF 17 | ENTRADA | Datos almacenados de la sesion del usuario. |
| RF 17 | RESULTADO | Se muestra el nombre del usuario y su tipo de perfil dentro del sistema. |
| RF 18 | NOMBRE | CERRAR SESION |
| RF 18 | RESUMEN | Proceso que permite terminar la sesion del tecnico en el dispositivo movil. |
| RF 18 | ENTRADA | Accion de cierre de sesion realizada por el usuario. |
| RF 18 | RESULTADO | Se eliminan los datos locales de sesion y el usuario vuelve a la pantalla de inicio de sesion. |

**Tabla 2. Requerimientos funcionales proyectados para futuras versiones.**

| RF | Campo | Descripcion |
|---|---|---|
| RF 19 | NOMBRE | CONSULTAR RUTAS PROGRAMADAS |
| RF 19 | RESUMEN | Proceso que permitira visualizar rutas de trabajo con varias paradas asignadas al tecnico. |
| RF 19 | ENTRADA | Identificador del tecnico y servicios programados para una fecha determinada. |
| RF 19 | RESULTADO | Se mostrara una ruta con servicios, paradas y distancia estimada. |
| RF 20 | NOMBRE | CONSULTAR PAGOS PENDIENTES |
| RF 20 | RESUMEN | Proceso que permitira visualizar saldos o cobros relacionados con servicios atendidos. |
| RF 20 | ENTRADA | Informacion del cliente, sucursal o servicio con saldo pendiente. |
| RF 20 | RESULTADO | Se mostrara el monto pendiente, cliente relacionado y estado del cobro. |
| RF 21 | NOMBRE | CAPTURAR EVIDENCIAS DEL SERVICIO |
| RF 21 | RESUMEN | Proceso que permitira anexar evidencias fotograficas o documentos del trabajo realizado. |
| RF 21 | ENTRADA | Imagenes, archivos o registros capturados desde el dispositivo movil. |
| RF 21 | RESULTADO | Las evidencias quedaran asociadas al reporte y al historial del servicio. |
| RF 22 | NOMBRE | CONSULTAR REPORTES GENERALES |
| RF 22 | RESUMEN | Proceso que permitira revisar reportes historicos de servicios realizados. |
| RF 22 | ENTRADA | Filtros como tecnico, cliente, fecha, sucursal o estatus del servicio. |
| RF 22 | RESULTADO | Se mostrara informacion historica para consulta y seguimiento operativo. |

## 1.2.2. Requerimientos no funcionales

Por consiguiente, se podran visualizar en una tabla los requerimientos no funcionales considerados para el sistema PuriMovil. Estos requerimientos describen caracteristicas de calidad que debe cumplir la aplicacion para operar correctamente en dispositivos moviles y durante el trabajo de campo.

**Tabla 3. Requerimientos no funcionales del sistema PuriMovil.**

| RNF | Nombre | Descripcion |
|---|---|---|
| RNF 01 | SEGURIDAD DE ACCESO | El sistema debe permitir el acceso unicamente a usuarios autenticados mediante credenciales validas. |
| RNF 02 | PROTECCION DE SESION | El sistema debe almacenar datos sensibles de sesion en un mecanismo seguro del dispositivo movil. |
| RNF 03 | AUTENTICACION BIOMETRICA | El sistema debe permitir autenticacion biometrica cuando el dispositivo sea compatible y exista una sesion previa. |
| RNF 04 | PRIVACIDAD DE DATOS | La informacion del tecnico, cliente, sucursal, contrato y servicio debe ser protegida contra accesos no autorizados. |
| RNF 05 | COMUNICACION SEGURA | Las peticiones al backend deben enviarse con token de autorizacion cuando exista una sesion activa. |
| RNF 06 | DISPONIBILIDAD DEL SISTEMA | El sistema debe estar disponible para que los tecnicos consulten sus servicios durante la jornada de trabajo. |
| RNF 07 | RENDIMIENTO | La aplicacion debe cargar la informacion principal de servicios e inventario en un tiempo aceptable para el usuario. |
| RNF 08 | USABILIDAD | La interfaz debe ser clara y sencilla, permitiendo que el tecnico ejecute tareas frecuentes con pocos pasos. |
| RNF 09 | COMPATIBILIDAD MOVIL | El sistema debe funcionar en dispositivos moviles compatibles con Expo, React Native, Android e iOS segun el entorno definido. |
| RNF 10 | CONECTIVIDAD | La aplicacion debe informar al usuario cuando no sea posible comunicarse con el servidor o cargar informacion. |
| RNF 11 | ACTUALIZACION DE DATOS | El sistema debe permitir recargar informacion de servicios e inventario sin reiniciar la aplicacion. |
| RNF 12 | INTEGRIDAD DE INFORMACION | Los cambios de estatus, reportes, firmas y datos capturados deben enviarse correctamente al backend para evitar inconsistencias. |
| RNF 13 | ESCALABILIDAD FUNCIONAL | El sistema debe permitir integrar en futuras versiones modulos como pagos, evidencias, rutas avanzadas y reportes historicos. |
| RNF 14 | MANTENIBILIDAD | El sistema debe organizar su codigo en servicios, pantallas y componentes reutilizables para facilitar modificaciones futuras. |
| RNF 15 | MANEJO DE ERRORES | La aplicacion debe mostrar mensajes comprensibles cuando ocurra un error de autenticacion, conexion o carga de datos. |
| RNF 16 | EXPERIENCIA DE CAMPO | El sistema debe estar disenado para ser utilizado por tecnicos en movimiento, priorizando acciones rapidas, lectura clara y navegacion directa. |

## Fuente

Elaboracion propia con base en el analisis del proyecto PuriMovil y el flujo operativo de servicios tecnicos de Purifreze.

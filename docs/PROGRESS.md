# Avance — El Sabrosito

## Producción SUNAT activa en las 3 sedes — 16/12/2026
- Alta PSE vigente en SUNAT para `SBOO HJ S.A.C.S` (RUC `20613461851`), Régimen MYPE Tributario con IGV `10.5%` (`tax_bps = 1050`).
- Migración `202612150001_production_support.sql` aplicada, 3 establecimientos vinculados en `public.branches`, secretos de Edge Functions configurados en `FISCAL_MODE=production` (`sk_live_`) y `pg_cron` activo (`active: true`).
- Verificación en vivo y consulta oficial de SUNAT (`ConsValiCpe.htm`) aprobadas en las tres sedes:
  - Huaylas: `B011-00000001` válido ante SUNAT (PDF/XML/CDR archivados, IGV 10.50%).
  - Fátima: `B012-00000001` válido ante SUNAT.
  - Túpac: `B013-00000001` válido ante SUNAT.

## Preparación de soporte a producción e IGV 10.5% — 15/12/2026
- Documentado plan operativo de lanzamiento en `docs/ROADMAP_OPERATIVO.md`.
- Agregada migración `202612150001_production_support.sql` y script `supabase/ACTIVAR_PRODUCCION.sql`: habilitan modo `'production'` (sin cambiar el entorno `'demo'` remoto todavía) y actualizan la tasa IGV confirmada por factura y Ficha RUC de SBOO HJ S.A.C.S (`20613461851`, Régimen MYPE Tributario) a `10.5%` (`tax_bps = 1050`).
- Actualizados adaptador fiscal, runtime, webhook, frontend y pruebas para aislar `mock`, `demo` (`sk_test_`) y `production` (`sk_live_`) y exigir `Alta PSE` lista (`listaParaProduccion === true`) antes de operar en vivo.
- Verificación local aprobada: `typecheck`, `lint`, `build` y **55/55 pruebas** (`database.test.ts`, `fiscal.test.ts`, `domain.test.ts`, `realtime.test.ts`). Pendiente despliegue a Supabase remoto, configuración de Huaylas/Túpac y Alta PSE en Facturalo.

## Vercel conectado — 15/12/2026
- Sitio https://sabrosonfacsystem.vercel.app comprobado: HTTP 200 y bundle con URL/clave pública correctas de Supabase.
- APP_ORIGIN remoto actualizado a https://sabrosonfacsystem.vercel.app. Preflight de admin-users y fiscal-process devuelve 200 y permite ese origen exacto.
- No se cambió el modo fiscal ni el token Facturalo. No se ejecutaron cobros o emisiones durante esta verificación. Falta comprobación del usuario autenticado desde el enlace publicado.

## Sincronización y concurrencia remota verificadas — 10/12/2026
- Publicación Realtime ampliada y aplicada a pedidos, líneas, ventas, pagos, turnos, comprobantes, catálogo, sedes y accesos. Suscripciones sujetas a RLS para todas las sedes autorizadas, no solamente la sede seleccionada.
- Caja, historial, detalle fiscal y resumen del administrador se actualizan automáticamente. Las ráfagas se agrupan; se realiza otra lectura si llegan eventos durante la consulta. Reconexión/foco y consulta de respaldo cada 15 segundos recuperan cambios perdidos. Se descartan lecturas anteriores al cambiar de sede.
- Una cuenta modificada o cobrada desde otra sesión bloquea el formulario antiguo. El servidor conserva validación del total, bloqueo transaccional de la cuenta e idempotencia. Las actualizaciones del turno no borran el efectivo que el cajero está escribiendo.
- Prueba remota `scripts/test-realtime-remote.mjs --run`: siete usuarios temporales autenticados, cuatro mozos enviando simultáneamente, cuatro adiciones concurrentes a una misma cuenta, tres roles en navegadores separados. Caja y mesas reflejaron cambios sin recargar; cuatro cobros con misma clave produjeron un pago y una clave distinta fue rechazada.
- Administrador consolidado actualizado incluso con otra sede seleccionada. Recuperación de caja tras desconexión del navegador. Usuario de otra sede no pudo leer ni modificar pedidos ajenos. Dos ventas internas de ensayo, dos pagos, cero trabajos fiscales. Datos y usuarios temporales eliminados al terminar.
- 53 pruebas automatizadas y cinco recorridos E2E aprobados. La comprobación remota usa RPC y Auth reales; no sustituye pruebas de carga prolongadas o de dispositivos físicos en la red del local. Facturalo sigue en Demo; no se habilitó producción ni se publicó Vercel.
- Práctica local sigue siendo aislada por pestaña; ingreso aclara que el trabajo compartido requiere usuario autenticado.

## Nota de venta interna verificada — 10/12/2026
- Consulta remota: NV-00000001 (aa8fc51c-3f29-4f0d-a442-7748b68cc6ac), Fatima, S/3, PAID, un pago, NOT_REQUIRED, sin provider_id, cero trabajos fiscales y cero intentos de envío.
- Se confirmó el alcance solicitado: boletas y facturas por Facturalo; notas de venta internas sin envío. No se continuará con pruebas de notas de crédito en este alcance.

## Factura DEMO y recuperación controlada — 10/12/2026
- Consulta remota confirmó F002-00000001 (de502e8b-30f0-45d7-8bfc-692e41c0bfc3), Fatima, S/16: ACCEPTED/demo, PAID, un pago, cola done con un intento y rutas PDF/XML/CDR registradas. Usuario verificó visualmente el PDF.
- 42 pruebas fiscales y de base de datos aprobadas. Nuevo escenario encadena respuesta de emisión perdida, consulta 503 y recuperación por consulta: un solo POST, misma clave, aceptación recuperada. También pasan cobro repetido, lease vencido y webhook duplicado.
- Fallos de red inyectados en pruebas locales; no se provocó un corte real contra Facturalo ni se reenvió la factura aceptada. Esta verificación no sustituye una prueba completa de recuperación remota. No hubo nuevos cobros ni emisiones.

## Identificación sencilla en caja — 10/12/2026
- Boletas hasta S/700 inclusive permiten «Sin documento», sin campo numérico. Supabase y adaptador representan automáticamente el número como 0 para Facturalo.
- Por encima de S/700, caja selecciona DNI y exige DNI/RUC válido y nombre antes de habilitar el cobro. La misma regla protege conversiones de notas de venta y emisión en servidor.
- Migración 202612100001 aplicada y verificada remotamente; fiscal-reconcile desplegado. Continúa exclusivamente Facturalo DEMO.
- 49 pruebas unitarias/integración, lint y build correctos. Cuatro recorridos E2E existentes y nuevo recorrido de identificación aprobados; revisada captura móvil. Verificados límites S/700 y S/700.01 y ausencia de pagos parciales al rechazar identificación.

## Primera boleta DEMO aceptada — 10/12/2026
- Documento interno e9826315-2b9d-4b5f-bc0f-23b15b09012e (Fatima, S/13): Facturalo confirmó B002-00000001, provider_id 09724490-92fb-410a-b930-2251693a73ab, estado ACEPTADA, entorno demo, código 0, sin observaciones. PDF/XML/CDR archivados en Storage privado; cola done; pago original PAID.
- Causas resueltas: serie API inicialmente no configurada; después HTTP 500 por insertar client_document_number nulo. GET /peticiones confirmó fallo de inserción y ausencia de comprobante asociado. Validación con receptor tipo 0/número 0 pasó sin observaciones.
- Corrección administrativa auditada conservó payload anterior, venta, pago y clave de idempotencia. Cambió únicamente el número vacío a representación 0. El adaptador normaliza nuevos payloads y permite recuperación DEMO solo con evidencia del fallo concreto; no reenvía errores 500 genéricos.
- 47 pruebas, lint y build correctos. Diagnóstico temporal retirado y secreto local eliminado.
- Sigue pendiente probar factura, recuperación general y otras sedes. Producción continúa bloqueada.

## Primer intento DEMO — 10/12/2026
- Fatima, documento e9826315-2b9d-4b5f-bc0f-23b15b09012e: proveedor respondió 422. Consulta autenticada de la petición confirmó `camposConError: [documento.serie]`, `documento:null`. POST /documentos/validar reprodujo: falta documento.serie o configuración de Numeración API. No se realizó otro envío.
- Pago conservado; trabajo en attention. Esperar corrección de la serie API Demo de boleta y validarla antes de recuperar la misma intención, sin crear otro cobro.
- Existe otro intento DEMO en Huaylas detenido localmente por establecimiento no configurado; no se envió al proveedor.
- Diagnóstico temporal eliminado y secreto local retirado. Adaptador mejorado para conservar detalles de errores 422 con límites y redacción de tokens. 43 pruebas y lint correctos.

## Paso a DEMO — 10/12/2026
- Venta MOCK de Fatima comprobada remotamente: PAID, ACCEPTED simulado, cola done, un intento.
- Cambio a DEMO completado en companies y Edge secret FISCAL_MODE con cola vacía y pausa temporal mediante cron.alter_job. Cron activo de nuevo.
- Procesador DEMO verificado: HTTP 200, processed:0, sin timeout; verifica empresa/RUC/entorno del proveedor antes de consultar la cola. Aún no se ha emitido ningún comprobante DEMO.
- Siguiente prueba: nueva boleta en Fatima desde la aplicación. La venta MOCK anterior conserva su naturaleza simulada. Resto de sedes sin configuración fiscal propia.

## Procesamiento automático — 10/12/2026
- Usuario confirmó guardadas las series API DEMO del principal/Fatima (F002/B002; notas FC02/BC02).
- Habilitados pg_cron y pg_net. Autenticación aleatoria configurada en Edge secrets y Vault; copias temporales locales eliminadas.
- Trabajo `sabrosito-fiscal-reconcile` activo cada minuto (jobid 1). Primera ejecución automática verificada: succeeded y HTTP 200, `processed:0`, sin timeout.
- Verificada también llamada autenticada directa HTTP 200. Cola vacía; no se emitieron comprobantes. Base conserva modo mock y tasa de prueba 18% confirmada.
- Pendiente probar una venta persistente MOCK en Fatima antes de activar DEMO. No se ha probado aún emisión con las series guardadas ni recuperación de archivos del proveedor.

## Fatima y conexión Facturalo — 10/12/2026
- Usuario confirmó 18% exclusivamente para pruebas DEMO. Aplicado remotamente `companies.tax_bps=1800`, `tax_confirmed=true`; respuesta verificó que `fiscal_mode` sigue en `mock`. No se emitieron documentos ni se modificaron consumos históricos. Confirmar la tasa aplicable nuevamente antes de producción.
- Consulta real GET /empresa desde Edge Function temporal: HTTP 200, RUC 20613461851, SBOO HJ S.A.C.S, entorno demo verificado contra secreto configurado. Sin emisión.
- Usuario confirmó que el establecimiento principal (Av. Defensores del Morro 748, Chorrillos) corresponde a Fatima.
- Secreto FACTURALO_DEFAULT_BRANCH_ID asignado a Fatima; fiscal-reconcile actualizado para permitir omitir el UUID solo en esa sede, según el OpenAPI oficial. No modifica FISCAL_MODE ni confirma impuestos.
- Función temporal fiscal-setup eliminada al completar la consulta; secreto local de consulta eliminado. El token Facturalo nunca salió del servidor.
- 42 pruebas, lint y build correctos. Pendientes: tasa confirmada, Cron/Vault, series DEMO y primera emisión de prueba autorizada. Huaylas y Tupac no están configuradas para emisión.

## Conexión remota — actualización 09/12/2026
- Proyecto `hehapuucrxabmmxkephi`: conexión pública configurada. Usuario confirma instalación SQL y acceso administrativo a las tres sedes.
- Desplegadas `fiscal-process`, `fiscal-reconcile`, `facturalo-webhook` y `admin-users` mediante Supabase CLI, sin Docker.
- `APP_ORIGIN` configurado como `http://127.0.0.1:5173`.
- Comprobación remota: funciones de usuario y reconciliación rechazan solicitudes sin autorización (401); webhook rechaza fuera de DEMO (403); preflight CORS devuelve el origen local correcto.
- Usuario confirma secretos de token DEMO, RUC y modo mock guardados. No se leyó el token ni se llamó a Facturalo.
- Pendientes: Cron/Vault, establecimientos y tasa de prueba, activación coordinada DEMO, pruebas autenticadas del flujo fiscal y publicación en Vercel. Las limitaciones de despliegue indicadas más abajo corresponden al estado anterior.

## Actualización visual — marca El Sabrosón
Logo original del usuario integrado sin modificar en ingreso, barra lateral y favicon. Nuevo ingreso con fondo verde oscuro, detalles dorados, animación suave del logo, órbitas ambientales y microinteracciones. Soporta preferencia de movimiento reducido. Revisado visualmente en Chrome a 1440 px y 390 px; sin desbordamiento móvil. Build/lint correctos y los 3 recorridos E2E siguen pasando. Capturas: `docs/screenshots/login-desktop.png` y `login-mobile.png`.

Fecha: 9 de diciembre de 2026. Fuente: plan maestro V3, leído completo.

## Sprint 0 — base implementada
- Directorio inicial: solo plan maestro. Node 22.19 y npm 10.9 disponibles.
- Stack: React, TypeScript, Vite, Tailwind, Lucide, Supabase alojado, Vercel.
- Documentación oficial Facturalo consultada; contrato escrito en FACTURALO_CONTRACT.md.
- Supabase aún no creado, confirmado por usuario. No declarar integración remota realizada.
- Práctica volátil en memoria permitida únicamente como vista de ensayo, sin persistencia ni autenticación simulada presentada como real.
- Producción fiscal bloqueada. Ninguna emisión real autorizada durante desarrollo.

## Sprints 1–6 — entrega local
- Login Supabase y permisos por membresía implementados. Auth alojado pendiente.
- Mesas/comandas, caja, turnos, notas internas y conversión, historial y exportaciones implementados.
- Realtime, outbox, leases, reconciliación, webhook y Storage privado preparados para despliegue.
- Administración: resumen de sedes, productos, alta de usuarios y nota de crédito de anulación total. No devuelve dinero automáticamente.
- Vercel configurado, README y guion de cinco minutos entregados. Sin despliegue remoto.
- El usuario pidió simplificar y presentar hoy: práctica disponible sin credenciales, claramente volátil.

## Verificaciones
41 pruebas automatizadas y 3 E2E en Chrome correctos. Lint y build correctos. Auditoría npm: 0 vulnerabilidades tras actualización. Capturas escritorio/móvil revisadas. Detalle y límites: QA.md.

## Límites del MVP
Pago mixto disponible en RPC, no en UI. No se editan comandas ya enviadas. Configuración avanzada de sedes/roles administrativa. Tasa inicial 18% hipotética solo MOCK; DEMO requiere confirmación. No se probaron concurrencia multiconexión, Realtime remoto, ni integraciones externas. Producción bloqueada.

## Bloqueos externos
Proyecto Supabase, despliegue remoto, credenciales reales de usuarios y token Facturalo demo no disponibles. Se preparan código, migraciones, seed, RPC y pruebas independientes.

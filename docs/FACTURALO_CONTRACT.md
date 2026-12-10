# Contrato Facturalo API v3

Revisado el 09/12/2026 contra documentación oficial. No se hicieron llamadas con tokens reales, validaciones de comprobantes ni emisiones. Adaptador preparado, integración DEMO pendiente de credenciales y pruebas reales.

## Autenticación y entorno
Base: `https://api.facturalo.pe/api/v3`. Header `Authorization` con el token directamente, **sin Bearer**. `sk_test_` identifica demo; `sk_live_` producción. El sistema rechaza live y producción sin excepción. `GET /empresa` devuelve `data.ruc` y `data.entorno`, verificados antes del procesamiento DEMO. Algunos ejemplos visuales de las páginas conservan un placeholder Bearer: prevalece la guía explícita de autenticación. [Autenticación](https://docs.facturalo.pe/autenticacion), [Empresa del token](https://docs.facturalo.pe/empresa-del-token).

## Operaciones utilizadas
| Método y ruta | Uso |
|---|---|
| POST `/documentos/enviar` | Boleta 03, factura 01 y nota de crédito 07 |
| POST `/documentos/validar` | Validación sin emisión, disponible para preflight manual; no se llama durante desarrollo |
| GET `/documentos/{id}` | Estado y archivos de un documento conocido |
| GET `/peticiones/{id}` | Buscar una petición mediante su request ID o X-Request-Id propio |
| GET `/empresas/{uuid}/establecimientos` | Obtener UUID del local; configuración administrativa |

[Consulta](https://docs.facturalo.pe/documentos/consultar), [Peticiones](https://docs.facturalo.pe/peticiones/consultar), [Validación](https://docs.facturalo.pe/documentos/validar), [Establecimientos](https://docs.facturalo.pe/empresas/establecimientos).

## Payload

Actualización 10/12/2026: el OpenAPI oficial de `/documentos/enviar` permite omitir `establecimiento` para usar el principal. Se habilita exclusivamente para la sede interna indicada en el secreto `FACTURALO_DEFAULT_BRANCH_ID`; un UUID explícito tiene prioridad. Usuario confirmó que el principal corresponde a Fatima, no Huaylas. Las demás sedes requieren su UUID. Fuente: https://docs.facturalo.pe/openapi.json.
Se conserva JSON canónico antes del primer envío. Campos raíz `webhook`, `establecimiento` y `documento`. Documento: `sunatTransaccion: "0101"`, `tipoComprobante`, `fechaEmision` fija en Lima, `formaPago: "CONTADO"`, `moneda: "PEN"`, `porcentajeIgv` confirmado para pruebas, `enviarCorreo: false`, `cliente` e `items`. Cliente es snapshot: `tipoDocumento`, `numeroDocumento`, `denominacion`, dirección opcional. Ítems: `unidadMedida: "NIU"`, `descripcion`, `cantidad`, `precioUnitario` incluido impuesto, `tipoIgv: "10"`. No se envían códigos ligados a inventario, pagos bancarios ni correos.

Se omiten serie y correlativo para que Facturalo sea la única autoridad de numeración. La consola debe tener configuradas las series de cada establecimiento y entorno. No se reutilizan series de capturas. [Numeración e idempotencia](https://docs.facturalo.pe/idempotencia), [Factura gravada](https://docs.facturalo.pe/documentos/factura/gravada).

Nota de crédito de anulación total: mismo endpoint, tipo 07, objeto `nota` con `documentoQueSeModifica` (FACTURA/BOLETA), `documentoQueSeModificaSerie`, `documentoQueSeModificaCorrelativo`, `tipoDeNotaDeCredito: "01"`, `sustento`. Solo administrador, original aceptado, una corrección total por original. No devuelve dinero automáticamente. [Nota de crédito](https://docs.facturalo.pe/documentos/factura/nota-credito).

## Estados y evidencia
| Estado documentado | Estado interno |
|---|---|
| EN_PROCESO, PENDIENTE_RESUMEN | PENDING |
| ACEPTADA + evidencia explícita `sunat.estado`, código y mensaje, entorno demo e ID | ACCEPTED (solo DEMO) |
| RECHAZADA con evidencia de rechazo | REJECTED |
| NO_ENVIADA, ANULADA, BAJA_RECHAZADA | ACTION_REQUIRED |
| Ausente, contradictorio, entorno inesperado | UNKNOWN |

Se conservan observaciones. HTTP 200, `success:true` y un PDF por sí solos no prueban aceptación. El código 1033 no se reenvía. El mapeo es conservador si el proveedor cambia su respuesta. [Estados](https://docs.facturalo.pe/estados), [Respuesta webhook](https://docs.facturalo.pe/webhooks/payload/sunat-respuesta).

## Idempotencia y recuperación

Verificación DEMO 10/12/2026: recuperación con la misma clave tras corregir serie API (petición 422 identificada, documento null). También se recuperó un fallo de inserción explícito `client_document_number cannot be null`, tras validar tipoDocumento 0/numeroDocumento 0 sin observaciones. La corrección excepcional del payload pendiente quedó auditada con copia anterior y conservó la clave; no aplica a un timeout genérico ni a documentos existentes. Resultado B002-00000001 aceptado DEMO, sin observaciones, archivos PDF/XML/CDR archivados. El receptor tipo 0 vacío se normaliza a número 0 antes de congelar nuevos payloads.
`Idempotency-Key` y `X-Request-Id`: UUID inmutable de la intención. El proveedor documenta replay de respuesta durante 24 horas; con numeración automática la clave permanece ligada al comprobante. Antes de recuperar un timeout se consulta el documento conocido o `/peticiones/{clave}`. Si la petición responde 404, se recupera con el mismo POST, cuerpo congelado y clave. Otros fallos de consulta no permiten reenviar. Nunca se asigna una clave nueva para resolver incertidumbre. [Idempotencia](https://docs.facturalo.pe/idempotencia).

402/403/401, 409 y 422 requieren atención. 429/5xx y errores de red conservan UNKNOWN; backoff con jitter y Retry-After. La cola posee lease de 180 segundos y límite de 12 intentos; no reintenta rechazos definitivos. Pago, venta e intención se guardan en una transacción antes de llamar al proveedor. [Errores](https://docs.facturalo.pe/errores).

## Webhooks y archivos
Firma `X-Facturalo-Firma`: HMAC-SHA256 sobre cuerpo original. Se valida con secreto del entorno; `id` del evento se deduplica. El webhook solo despierta la consulta autenticada, no impone estados. Eventos desconocidos o documentos no vinculados no actualizan ventas. La documentación describe reintentos con el mismo ID. [Webhooks](https://docs.facturalo.pe/webhooks).

`data.enlaces.pdf`, `xml`, `cdr` se archivan si existen, en Storage privado. Hosts permitidos explícitos, HTTPS, sin redirecciones ni credenciales a hosts externos, máximo 10 MB por archivo. No se inventan archivos. Falta de CDR se conserva separada de la aceptación y se vuelve a consultar. Lectura por sede/rol mediante URLs firmadas de 60 segundos. [Consulta de documentos](https://docs.facturalo.pe/documentos/consultar).

## Condiciones comerciales y límites
La documentación vigente describe planes por empresa/RUC y demo sin costo/cupo de comprobantes. Las tres sedes pertenecen al mismo RUC, pero la habilitación comercial concreta aún debe verificarse en la cuenta contratada. No mostramos un saldo ficticio. Notas internas son locales y nunca llaman a Facturalo. [Planes](https://docs.facturalo.pe/planes-y-saldo).

Pendiente: confirmar régimen/tasa con contador, datos fiscales y establecimientos, numeración existente, validación DEMO de payloads, archivos y webhooks reales, pruebas de caída contra el proveedor. Ningún resultado MOCK es evidencia SUNAT.

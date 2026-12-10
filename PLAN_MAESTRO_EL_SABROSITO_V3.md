# El Sabrosito — Plan maestro de desarrollo
Versión 3.0 | 9 de diciembre de 2026 | Especificación para Codex

## 1. Objetivo y entrega
Construir un POS web multi-sede para restaurante chifa, con experiencia premium, rápida y comprensible sin formación técnica. Prioridad absoluta: trazabilidad tributaria y evitar falsos positivos de aceptación SUNAT. Presentación: MVP demostrable con datos ficticios y entorno demo; no prometer producción mañana. No modificar TumiSoft ni usar sus credenciales. Las capturas aportadas son referencia funcional, no diseño a copiar.

## 2. Alcance cerrado
- Tres sedes, un RUC, cupo Facturalo compartido. Huaylas es el único nombre confirmado; otras sedes con nombres provisionales editables.
- Una base PostgreSQL con aislamiento lógico por sede, catálogo común y precios configurables por sede si se necesitan.
- Caja en computadora, mozos en celulares, administrador general. Acceso directo a la tarea del rol.
- Mesas, comandas, cobros, turnos de caja, historial, productos, boleta, factura, nota de venta interna y notas de crédito autorizadas para correcciones tributarias.
- Sin inventario, compras, recetas, clientes como entidad independiente, reservas, cotizaciones, créditos, guías, flujo alternativo de venta, módulo de contingencia, pasarela de pagos ni integración de impresoras de cocina en MVP. Impresión de documentos desde navegador/PDF opcional. No inventar seguimiento de preparación si no existe actor que lo actualice.
- Datos del receptor solo en el comprobante cuando sean necesarios; no CRM ni reutilización comercial. Retención tributaria y acceso restringido.

## 3. Experiencia y diseño
Marca provisional El Sabrosito, sin copiar logos de TumiSoft. Propuesta visual: fondo marfil #F7F7F3, texto #172B29, verde petróleo #126B60, acento cálido #D99A38, blanco; tipografía Inter o sistema, contraste AA, iconos Lucide, radios 12px, sombras suaves. Sin gradientes excesivos ni animaciones que ralenticen caja. Fotografías opcionales auténticas, sin imágenes repetidas; tarjetas compactas de texto si no hay fotos. Estados con texto e icono, no solo color. Botones táctiles >=44px, foco visible, teclado y búsqueda rápida. Moneda PEN, español peruano, zona America/Lima.
- Login: usuario y contraseña, mostrar contraseña, error claro, sede asignada por servidor. Admin puede cambiar sede autorizada. Sin banner publicitario.
- Caja `/caja`: entrada directa a cobrar. Izquierda cuentas abiertas/por cobrar con mesa, mozo, hora, total; derecha detalle y acción de cobro. Acceso secundario a mesas/nuevo pedido para atender mostrador o ayudar al mozo. Menú compacto: Cobrar, Mesas y pedidos, Ventas, Caja. No dashboard intermedio.
- Mozo `/mozos`: entrada directa a tomar pedido, selección de mesa, categorías Chifa/Caldo/Broaster/Gaseosas, búsqueda, tarjetas compactas, +/- cantidades, observación, barra inferior con total y enviar comanda. Mis mesas/pedidos como acceso secundario. No pagos ni datos tributarios. Responsive desde 360px.
- Admin: resumen por sede y consolidado, ventas/comprobantes, productos, usuarios/sedes, configuración, reportes y alertas. Contador opcional de solo lectura con exportación y documentos, sin emisión.
- Ventas: cargar hoy automáticamente, filtros por fecha, sede autorizada, tipo, estado tributario, pago y número. Detalle, PDF/XML/CDR disponibles, exportación CSV y XLSX, pendientes destacados. No tabla gigante con columnas innecesarias.
- Cobro: total prominente, método de pago en botones visuales, efectivo recibido/vuelto, tipo de documento antes de confirmar, campos condicionales, botón textual «Registrar cobro y emitir». Estados de pago y tributarios separados. Mostrar comprobante disponible o aviso pendiente sin exigir nuevo cobro.

### 3.1 Historial de ventas y control tributario (captura final)
La última captura de TumiFood muestra fecha, hora, documento y referencia, sede, receptor, estado interno FINALIZADO, estado SUNAT ACEPTADO, medio de pago/monto y descargas PDF/XML/CDR. La serie B002 es visible en Huaylas, pero no autoriza reutilizarla ni continuar su correlativo sin validación. No importar los documentos de la captura ni tratar su estado como evidencia independiente de SUNAT.
- Una sola pantalla Ventas y comprobantes, accesible desde caja y administración; cajero limitado a su sede, administrador consolidado, contador de solo lectura si se habilita. Abrir hoy automáticamente, permitir rangos de fechas inclusivos en Lima, filtros por sede, tipo (boleta/factura/nota de venta/nota de crédito), estado de pago, estado fiscal y método de pago; búsqueda por serie-correlativo, ID de venta y DNI/RUC solo cuando exista en el comprobante y el rol esté autorizado. Sin buscador de clientes ni registro independiente.
- Resumen compacto: total cobrado neto de devoluciones, número de ventas, aceptados, pendientes/inciertos y requieren atención. Contar ventas por ID único, no por cantidad de documentos; notas de crédito y conversiones no duplican ingresos. Definir explícitamente el rango y sede de cada métrica.
- Tabla principal: documento, fecha/hora, sede (si vista consolidada), medio de pago, monto, estado de pago y estado tributario. Orden reciente primero, paginación del servidor, estados de carga/vacío/error, filtros persistentes durante navegación. En móvil usar tarjetas compactas. No mostrar códigos de producto ni columnas de archivos separadas.
- Menú contextual con texto: ver detalle, imprimir/descargar PDF, descargar XML y CDR cuando existan, consultar estado, gestionar nota de crédito si autorizado y aplicable. No habilitar eliminación de ventas ni documentos emitidos. Reintento seguro solo según motor fiscal; sin reemisión ciega. No inventar botones de envío por correo ni funcionalidades deducidas de iconos ambiguos.
- Detalle lateral o página: líneas de venta, cantidades, precios e impuestos históricos, pago(s), turno, mesa, mozo/cajero, documento original/referenciado, receptor fiscal si corresponde, estado y evidencia tributaria, última consulta, código/motivo de error, cronología de intentos y archivos. Nota interna: estado fiscal «No aplica — documento interno», nunca «Aceptado SUNAT»; mostrar regularización pendiente cuando corresponda. Si falta CDR, indicar ausencia sin fabricar archivo ni alterar evidencia.
- Exportar CSV y XLSX según filtros y permisos, con fechas, sede, ID venta, documento, referencia, receptor fiscal cuando autorizado, importe, pagos, estado fiscal y fecha de última verificación. Proteger contra fórmulas inyectadas, auditar exportaciones y excluir secretos/payloads sensibles. No presentar exportación como archivo oficial SIRE.
- Vista rápida «Requieren atención» para pendientes vencidos, UNKNOWN, rechazados, fallos de cupo y evidencia faltante; acceso directo desde historial. Mostrar antigüedad, motivo y siguiente acción. Actualizar estado mediante reconciliación, no por edición manual. El cajero puede seguir cobrando mientras el motor recupera pendientes.

## 4. Flujos y reglas
1. Mozo/cajero abre mesa, agrega productos, confirma comanda; cada envío crea una tanda inmutable. Nuevos platos crean otra tanda. Cambios posteriores requieren motivo y auditoría; no borrado silencioso. Una cuenta activa por mesa; concurrencia protegida por DB. Solicitar cuenta opcional; caja puede cobrar cualquier cuenta abierta autorizada. Venta directa sin mesa permitida como acceso secundario.
2. Caja abre turno, selecciona cuenta, revisa total, registra pago externo ya verificado. Métodos iniciales: efectivo, Yape, Plin, Visa, Mastercard, Izipay, otros; configurables. No procesar dinero ni afirmar verificación bancaria. Izipay es terminal, no red de tarjeta: registrar como opción alternativa o metadato, nunca doble contabilización. Pago mixto opcional con suma exacta; efectivo calcula vuelto. Descuento solo autorizado, motivo registrado. Bloquear doble clic y cobros concurrentes.
3. Seleccionar boleta (03), factura (01) o nota de venta. Factura exige RUC y datos requeridos; boleta pide identificación según normativa vigente y esquema API. No inventar umbrales ni tasa IGV: confirmar régimen y tasa aplicable con contador antes de producción. Guardar snapshot de precios, impuestos y receptor. Nota interna con serie NV propia, PDF/ticket marcado SIN VALOR TRIBUTARIO, sin llamada API ni consumo de cupo; no sustituye CPE obligatorio. Mostrar pendiente de regularización cuando corresponda. Conversión a CPE enlazada a venta existente, sin nuevo cobro ni duplicar ingresos; impedir doble conversión. Boleta por defecto en producción cuando corresponde. Nota de crédito solo con permisos, referencia, motivo y reglas API/SUNAT; no eliminar CPE aceptados.
4. Pago y venta persistidos atómicamente con intención de emisión/outbox antes de llamar API. Liberar mesa tras cobro confirmado y registro durable de obligación tributaria; no bloquear servicio por caída externa. Mostrar alerta visible hasta resolver. Si falla DB no declarar pago registrado. Cierre de turno con efectivo esperado/contado/diferencia, totales por método; reportar pendientes tributarios incluso después del cierre.

## 5. Arquitectura definitiva: Supabase + Vercel
Una aplicación React + Vite + TypeScript + Tailwind CSS + Lucide, desplegada en Vercel, con @supabase/supabase-js. Un proyecto Supabase compartido por las tres sedes para la demo; producción en proyecto separado. Sin Express, Prisma, Docker obligatorio, servidor propio ni microservicios.
- Supabase Auth: correo y contraseña, perfiles vinculados a auth.users, asignaciones de rol y sede en tablas protegidas. No confiar en metadatos editables por el usuario. No implementar autenticación propia.
- Supabase PostgreSQL: migraciones SQL versionadas en supabase/migrations, seed de catálogo y datos ficticios reproducible. RLS en todas las tablas expuestas; políticas por membresía y rol para lectura y escritura. Denegar por defecto. Proteger también vistas, RPC y Storage. No permitir modificar roles desde el cliente.
- RPC transaccionales para abrir mesa, enviar comanda, cobrar, convertir nota y cerrar turno. Validar permisos, sede, importes y estado en servidor; bloquear filas y aplicar restricciones únicas. El cliente no puede escribir estados fiscales ni auditoría directamente. Preferir SECURITY INVOKER; si se requiere SECURITY DEFINER, fijar search_path, restringir EXECUTE y comprobar identidad y permisos explícitamente.
- Supabase Realtime para pedidos y cuentas, con RLS, suscripciones limitadas y refetch al reconectar. No prometer operación offline; mostrar aviso si no se puede persistir.
- Supabase Edge Functions (TypeScript/Deno) para Facturalo, reconciliación, webhooks y operaciones administrativas privilegiadas. Validar JWT y permisos en funciones de usuario; webhook público solo con autenticación/firma según contrato. Service role y token fiscal exclusivamente en secretos de Edge Functions, nunca en VITE_* ni navegador. Logs redactados.
- Supabase Cron invoca una Edge Function de procesamiento en intervalos configurables, mediante autenticación interna protegida (Vault si aplica). Outbox durable en PostgreSQL, claim atómico con lease, lotes acotados, recuperación de leases vencidos y consulta previa de emisiones inciertas. Intento inmediato tras cobro opcional; Cron garantiza recuperación sin depender del navegador. No mantener procesos residentes.
- Supabase Storage: buckets privados para PDF/XML/CDR; políticas por sede y URLs firmadas de corta duración tras autorización. No fabricar archivos faltantes.
- Vercel: build npm run build, salida dist, fallback SPA para rutas de React. Solo URL y clave pública de Supabase en variables frontend. HTTPS; separar previews de producción y no conectar previews a datos reales.
- Desarrollo sencillo: npm install y npm run dev; Supabase alojado para evitar Docker. Versionar SQL y funciones; documentar aplicación de migraciones y despliegue mediante CLI o dashboard. .env.example sin secretos. Validación de entradas, límites de solicitudes, backups y prueba de restauración antes de producción. Evaluar planes y límites comerciales de ambos proveedores antes de uso real.

### Modelo mínimo
Company, Branch (establecimiento y series), User, UserBranch, Role, Category, Product, BranchPrice (opcional), Table, Order, OrderItem, CommandBatch, CashShift, Sale, SaleItem, Payment, InternalNote, FiscalDocument, FiscalAttempt, OutboxJob, WebhookEvent, AuditLog. IDs UUID; dinero decimal exacto o céntimos, nunca float; timestamps UTC, fecha comercial Lima. FKs y restricciones compuestas por sede, índices por fecha/estado, una cuenta activa por mesa, unicidad de cobro y documento fiscal por intención, serie/correlativo por RUC/tipo, webhook deduplicado. No tabla Customer ni Stock. Datos de receptor como snapshot fiscal. No borrar ventas; reversión auditable. Migraciones y seed idempotentes.

### Contratos de acceso
Auth mediante SDK; consultas autorizadas mediante SDK y RLS. RPC sugeridas: open_order, submit_command, request_bill, checkout_sale, open_cash_shift, close_cash_shift, convert_internal_note. Edge Functions sugeridas: fiscal-process, fiscal-reconcile, facturalo-webhook, admin-users. Son nombres internos propuestos, no endpoints de Facturalo. Tipos generados desde PostgreSQL, errores claros y paginación. El checkout persiste venta, pago e intención fiscal en una sola transacción; ninguna llamada externa dentro de ella.

## 6. Facturalo: contrato crítico
Referencias de la versión anterior, pendientes de revalidación por Codex antes de integrar:
- https://docs.facturalo.pe/introduccion — API v3, demo por token sk_test_, producción sk_live_, idempotencia, webhook HMAC-SHA256, recuperación de pendientes.
- https://docs.facturalo.pe/planes-y-saldo — plan por RUC, demo sin cupo/costo; notas de venta no consumen; producción requiere plan API compatible; errores 402/403.
- https://docs.facturalo.pe/notas-venta — documento interno sin SUNAT/SIRE; implementaremos localmente.
- https://docs.facturalo.pe/documentos/validar — verificar ruta y condiciones de validación sin emisión ni cupo.
- https://docs.facturalo.pe/ — referencia API, SDK y documentos.
- https://orientacion.sunat.gob.pe/7030-06-comprobantes-de-pago-a-emitir y https://cpe.sunat.gob.pe/tipos_de_comprobantes/factura — obligaciones y tipos de CPE.

Antes de codificar adaptador, leer documentación vigente de emisión, consulta, numeración, establecimientos, estados, idempotencia, webhooks y notas de crédito. Crear docs/FACTURALO_CONTRACT.md con endpoints, payloads, autenticación, ejemplos sanitizados, estados reales, códigos y estrategia de recuperación. No inventar campos. Las rutas de emisión y consulta deben confirmarse en la documentación vigente, incluido el esquema y búsqueda por clave natural. Configurar establecimiento/serie por sede, preferir numeración automática del proveedor si está soportada y verificada; nunca dos autoridades de numeración. Series de ejemplo B001/F001, B002/F002, B003/F003 NO definitivas. Verificar correlativos existentes antes de migrar.

### Seguridad de emisión
- Adaptador FiscalProvider con mock determinista y Facturalo demo real. Config FISCAL_MODE=mock|demo|production; default mock, demo solo token sk_test_, producción bloqueada por defecto y exige habilitación explícita + token live + configuración validada. Bases/credenciales separadas; jamás mezclar demo con producción. Mock visible en toda pantalla/documento, no simular aceptación real.
- Estados internos: NOT_REQUIRED (nota interna, no implica cumplimiento), QUEUED, SENDING, PENDING, UNKNOWN, ACCEPTED, REJECTED, ACTION_REQUIRED. Mapear estados reales documentados; desconocidos nunca ACCEPTED. Pago separado PAID/UNPAID/REFUNDED. Aceptación solo con evidencia explícita del proveedor de resultado tributario; CDR cuando corresponda, distinguir aceptación con observaciones y resumen de boletas si aplica. HTTP 200 o PDF generado no equivalen a aceptación. Mostrar DEMO/SUNAT Beta cuando corresponda.
- Outbox transaccional; procesador Edge Function/Cron con bloqueo/lease y recuperación tras reinicio. Persistir intención, payload canónico, clave idempotente estable y respuesta antes de cambiar estado. Usar Idempotency-Key según contrato; nunca generar nueva clave para repetir misma intención. Timeout tras envío => UNKNOWN, consultar por ID/clave natural o mecanismo documentado antes de reenviar; si no hay forma segura, revisión manual. No reintentar automáticamente rechazo definitivo. Backoff con jitter, respetar 429/Retry-After, limitar intentos y alertar. No crear nuevo correlativo para resolver incertidumbre.
- Webhooks: verificar firma sobre cuerpo original según docs, deduplicar, validar empresa/entorno/documento, tolerar eventos fuera de orden; no degradar aceptación por evento viejo. Polling/reconciliación periódica de pendientes e inciertos incluso si webhook falla; alerta por antigüedad y plazos tributarios configurados con contador. Revisar aceptación vs disponibilidad de CDR por separado; recuperar archivos faltantes sin reemitir. Archivar PDF/XML/CDR y evidencia, acceso autorizado, no exponer URLs públicas en logs. Auditoría de intentos y cambios.
- 402/403: alerta de plan/saldo/permisos, conservar venta y obligación pendiente, no declarar aceptación. Mostrar uso real del proveedor si existe endpoint documentado; si no, estimación etiquetada, no afirmar cupo exacto. Compartir plan por RUC, no asignar cupos ficticios por sede.

## 7. Catálogo seed (capturas de Huaylas, precios PEN)
| Categoría | Producto | Precio |
|---|---|---:|
| Chifa | Lomo saltado | 16 |
| Chifa | Taper chifa | 1 |
| Chifa | Wantán media porción | 6 |
| Chifa | Chaufa en trozos | 16 |
| Chifa | Tallarín en trozos | 16 |
| Chifa | Tortilla con arroz blanco | 15 |
| Chifa | Sopa de pollo | 12 |
| Chifa | Sopa wantán | 12 |
| Chifa | Wantán frito | 12 |
| Chifa | Arroz chaufa | 13 |
| Chifa | Aeropuerto | 14 |
| Chifa | Salvaje | 14 |
| Chifa | Combinado | 16 |
| Chifa | Tallarín chifa | 15 |
| Chifa | Chaufa con tortilla | 16 |
| Chifa | Pollo con verduras | 16 |
| Caldo | Taper | 1 |
| Caldo | Presa chica | 13 |
| Caldo | Presa mediana | 15 |
| Caldo | Presa grande | 17 |
| Broaster | Pecho con chaufa | 17 |
| Broaster | Ala con chaufa | 13 |
| Broaster | Pierna con chaufa | 15 |
| Gaseosas | Inka Kola gordita 625 ml | 5 |
| Gaseosas | Inka Kola mediana 296 ml | 3 |
| Gaseosas | Inka Kola litro | 7 |
| Gaseosas | Inka Kola 600 ml | 4 |
| Gaseosas | Inka Kola litro y medio | 9 |
| Gaseosas | Inka Kola 3.0 L | 14 |
| Gaseosas | Coca Cola mediana 296 ml | 3 |
| Gaseosas | Coca Cola litro | 7 |
| Gaseosas | Coca Cola 600 ml | 4 |
| Gaseosas | Coca Cola litro y medio | 9 |
| Gaseosas | Coca Cola 3.0 L | 14 |
| Gaseosas | San Luis sin gas 750 ml | 3 |

35 productos visibles. Contador antiguo de gaseosas inconsistente; usar 12 visibles. Taper y Wantán media porción confirmados. Precios de otras sedes pendientes; seed compartido solo para demo. Mesas, usuarios y ventas ficticios, claramente etiquetados.

## 8. Sprints y criterios de aceptación
Ejecutar en orden, mantener docs/PROGRESS.md con tareas, pruebas, decisiones y bloqueos. No esperar aprobación entre sprints salvo secreto, decisión irreversible o bloqueo real. No declarar terminado sin pruebas.

| Sprint | Entrega | Criterio |
|---|---|---|
| 0 | Inspección repo, contrato API, scaffold, diseño, seed | README ejecutable, mock seguro, migraciones y lint/typecheck |
| 1 | Login, roles, sedes, catálogo, UI premium | Caja entra a cobrar; mozo a mesas; acceso cruzado rechazado |
| 2 | Mesas, comandas, sincronización | Pedido móvil aparece en caja; tandas y concurrencia correctas |
| 3 | Cobro, turnos, nota interna, historial | Pago único, vuelto correcto, conversión sin doble ingreso |
| 4 | Motor fiscal, mock, demo real si token disponible | Boleta/factura, estados, archivos, timeout y recuperación probados |
| 5 | Admin, alertas, exportación, notas de crédito | Reporte por sede y consolidado; CSV/XLSX; detalle y archivos autorizados; corrección auditable |
| 6 | QA, seguridad, despliegue demo | E2E, responsive, documentación y guion de presentación |

Para mañana priorizar vertical completa S0–S4 con mock si no hay token, más historial y alertas mínimos; no sacrificar seguridad para aparentar avance. Sprint 5–6 según tiempo real. No prometer duración exacta. Si faltan credenciales de Supabase, preparar migraciones, interfaz y pruebas unitarias; solicitar URL y clave pública del proyecto y acceso autorizado para desplegar funciones. No sustituir persistencia por localStorage ni declarar integración completada.

## 9. Pruebas obligatorias
Unitarias (dinero, estados, permisos), integración DB/API, Playwright E2E móvil/escritorio. Casos: pedido de dos chaufa + sopa + gaseosa = S/42; pago efectivo 50 vuelto 8; pago mixto suma exacta; dos cajeros intentan cobrar misma cuenta; doble clic; mozo intenta cobrar; usuario sede A intenta leer/modificar B; interrupción del procesador de outbox después de enviar antes de guardar respuesta; timeout ambiguo; HTTP 200 con pendiente; rechazo; webhook inválido, duplicado y fuera de orden; 429/500/402; CDR ausente; reconciliación tras caída; nota interna sin llamada fiscal; conversión una sola vez; nota de crédito autorizada; reporte no duplica ingresos; demo bloquea live token; filtros y paginación por sede; exportación coincide con filtros y no duplica ingresos; archivos ausentes no se fabrican; nota interna nunca figura aceptada; usuario no autorizado no descarga documentos ajenos. Ejecutar pruebas y guardar resultados reales, no inventar éxito.

## 10. Presentación próxima (prioridad inmediata)
Guion 5 minutos: login mozo Huaylas → mesa → 2 chaufa, sopa, gaseosa → enviar → caja ve S/42 → registra Yape (simulado) → boleta demo/mock → historial muestra estado y evidencia → simular timeout y recuperación sin duplicar → admin cambia sede y muestra aislamiento y consolidado. Mostrar nota interna y conversión si implementadas. Etiquetar datos ficticios y modo. Preparar README con comandos exactos, usuarios demo locales, reset seed seguro y limitaciones. No mostrar credenciales reales.

## 11. Pendientes antes de producción (no bloquean demo)
RUC/razón social, nombres/direcciones/códigos de las tres sedes, series y correlativos previos, plan API y token demo/live por canal seguro, régimen/tasa IGV y reglas de identificación, política de notas internas y regularización, procedimiento legal ante contingencias aunque no haya módulo, medios de pago finales, número de mesas, autorización de notas de crédito, retención y consulta de documentos, infraestructura, backups, monitoreo y prueba de aceptación real autorizada con contador. No migrar clientes ni datos históricos sin solicitud expresa. Validar con contador el flujo tributario completo, incluidos plazos y boletas/resúmenes. No activar producción hasta superar estas puertas.


## 12. Puertas de entrega y orden de prioridad
P0: recorrido vertical completo con persistencia, aislamiento, caja, comandas, tres tipos de documento y un historial que evidencie pago separado de estado fiscal. P1: reconciliación robusta, exportaciones, notas de crédito y administración. P2: refinamiento visual adicional. Para la presentación, mostrar únicamente funciones implementadas y distinguir MOCK de DEMO real. No presentar la simulación como prueba de SUNAT. Si el contrato oficial o token no están disponibles, documentar el bloqueo y continuar con mock. Verificar con el proveedor el cupo compartido y el entorno de pruebas antes de afirmar condiciones comerciales vigentes.

## 13. Puesta en marcha simplificada
1. Crear proyecto Supabase de demo y configurar Auth.
2. Aplicar migraciones, RLS, RPC, buckets privados y seed; crear usuarios demo mediante mecanismo administrativo seguro.
3. Configurar URL y clave pública en .env.local, ejecutar npm install y npm run dev.
4. Desplegar Edge Functions en modo mock, configurar Cron y probar recuperación. Token demo solo en secretos si está disponible.
5. Publicar frontend en Vercel con variables públicas y probar flujo completo en dos dispositivos.
6. Mantener producción bloqueada. Documentar comandos reales, pruebas ejecutadas y bloqueos.

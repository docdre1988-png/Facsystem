# Roadmap Operativo — El Sabrosito / El Sabrosón (DEMO hoy y paso a Producción)

Fecha de corte: **15/12/2026**  
Estado actual verificado: `typecheck`, `lint` y **53/53 pruebas automatizadas** aprobadas. Frontend publicado en Vercel (`https://sabrosonfacsystem.vercel.app`) y conectado a Supabase (`hehapuucrxabmmxkephi`) con `APP_ORIGIN` actualizado y **Facturalo DEMO** operativo solo en la sede **Fatima**.

---

## 1. Diagnóstico honesto para HOY (15/12/2026)

### Qué SÍ puede quedar funcionando HOY MISMO
1. **Operación completa en Vercel + Supabase + Facturalo DEMO (`sk_test_`):**
   - Toma de pedidos por mozos desde celular, cuentas en caja en tiempo real (Realtime), apertura/cierre de turnos, cobros con múltiples medios de pago, Notas de Venta internas (`NV`), Boletas/Facturas en **Facturalo DEMO**, historial, descarga de PDF/XML/CDR y exportación CSV/XLSX.
2. **Habilitación de las 3 sedes en DEMO** (Huaylas, Fatima y Tupac).
3. **Inicio del trámite legal/técnico en Facturalo y SUNAT** (Alta PSE y configuración Live) para poder emitir comprobantes reales.

### Qué NO se debe forzar HOY para emisión real SUNAT (y por qué)
1. **Regla de SUNAT (Alta PSE):** según la especificación oficial de Facturalo (`POST /empresas/{uuid}/alta-pse`), al autorizar a Facturalo como PSE con tu RUC y Clave SOL principal, **SUNAT exige que la fecha de inicio sea como mínimo el día siguiente** (salvo que tu RUC ya tenga el PSE de Facturalo vigente desde antes). Si haces el Alta PSE hoy 15/12, entra en vigor mañana 16/12.
2. **Bloqueo intencional de `production` en el código actual:** por seguridad tributaria, la versión actual **bloquea el modo `production`** en PostgreSQL, Edge Functions, Webhook, adaptador fiscal y frontend. Intentar poner un token `sk_live_` ahora mismo fallará deliberadamente hasta aplicar los cambios de la **Fase 3**.

---

## 2. Fase 1 — Dejar funcionando HOY en DEMO conectado (sin errores)

Ejecuta estos pasos en orden para validar hoy mismo todo el sistema real en línea:

### 1.1 Validación autenticada en Vercel (`https://sabrosonfacsystem.vercel.app`)
- [ ] **No usar el botón «Explorar la práctica local» para operar:** esa vista vive solo en memoria del navegador y se borra al recargar. Ingresar siempre con **correo y contraseña** de Supabase Auth.
- [ ] **Verificar usuarios reales por rol y sede:**
  - Confirmar que existan cuentas activas para `admin`, `cashier` y `waiter` en Huaylas, Fatima y Tupac (`admin-users` en la pestaña *Equipo y sedes*, o ejecutando `npm run seed:users` temporalmente y **eliminando `SUPABASE_SERVICE_ROLE_KEY` de `.env.local` al terminar**).
- [ ] **Prueba en 2 dispositivos reales (celular + PC) sobre la URL de Vercel en sede Fatima:**
  1. Abrir turno de caja en PC (`Mi caja`).
  2. Desde celular (usuario Mozo), abrir una mesa y enviar comanda.
  3. Confirmar en PC (usuario Caja) que la cuenta aparece sin recargar la página.
  4. Probar 4 cobros reales en DEMO:
     - **Nota de Venta (`NV`)**: debe quedar en `NOT_REQUIRED`, serie `NV-...`, sin generar trabajo en `outbox_jobs`.
     - **Boleta <= S/ 700 (`03`, Sin documento)**: debe emitir `B002-...` vía Cron (`<= 1 min`), archivar PDF/XML/CDR y mostrar estado `Aceptado · DEMO`.
     - **Boleta > S/ 700 (`03`)**: verificar que exige DNI (8 dígitos) o RUC (11 dígitos) + nombre antes de permitir cobrar.
     - **Factura (`01`)**: con RUC válido de 11 dígitos y razón social, verificar `F002-...` y descarga de PDF/XML/CDR.
  5. Verificar aislamiento entre sedes: un cajero/mozo asignado solo a Fatima no debe ver pedidos ni ventas de Huaylas ni Tupac.

### 1.2 Completar Facturalo DEMO para Huaylas y Tupac
Hoy solo **Fatima** emite en DEMO (usa el establecimiento principal vía `FACTURALO_DEFAULT_BRANCH_ID`). **Huaylas** y **Tupac** tienen `provider_establishment = NULL`.
- [ ] En Facturalo (`console.facturalo.pe`), crear o verificar los 3 establecimientos del RUC y obtener sus UUIDs (`GET /empresas/{uuid}/establecimientos`).
- [ ] En Facturalo **Desarrolladores → Numeración API (entorno Demo)**, asignar series dedicadas por cada establecimiento para:
  - Boleta (`03`), Factura (`01`), Nota de Crédito Boleta (`07`) y Nota de Crédito Factura (`07`).
  - *Ejemplo:* Huaylas `B001`/`F001`/`BC01`/`FC01`, Fatima `B002`/`F002`/`BC02`/`FC02`, Tupac `B003`/`F003`/`BC03`/`FC03`.
- [ ] Actualizar en Supabase (`public.branches`) el campo `provider_establishment` de Huaylas (`20000000-0000-4000-8000-000000000001`), Fatima (`...0002`) y Tupac (`...0003`).
- [ ] Probar 1 boleta y 1 factura DEMO en **Huaylas** y en **Tupac**, más **1 Nota de Crédito DEMO** desde *Detalle de venta* (aún no probada contra Facturalo).
- [ ] Hacer `commit` de la actualización pendiente en `docs/PROGRESS.md` tras confirmar las pruebas en Vercel.

### 1.3 Verificar impresión física del restaurante
- [ ] Confirmar si en caja usarán **impresora térmica (ticketera 80 mm / 58 mm)** o impresora A4.
- [ ] **Nota técnica importante:** actualmente `archiveFiles()` en `supabase/functions/_shared/runtime.ts` descarga y guarda `enlaces.pdf` (formato A4). Facturalo también devuelve `enlaces.pdfTicket` (80 mm) y `enlaces.pdfTicket58` (58 mm). Si en caja usan ticketera térmica, conviene ajustar `archiveFiles()` / `SaleDetail.tsx` para archivar y abrir `pdfTicket` (o ofrecer ambos botones).

---

## 3. Fase 2 — Checklist completo de Facturalo y SUNAT (obligatorio para Producción)

Sin completar **todos** estos puntos, no se debe activar producción:

### 3.1 Requisitos comerciales y tributarios (negocio + contador)
1. **Plan de pago activo en Facturalo con API en Producción:**
   - El Plan Gratis (20 comprobantes/mes) **no incluye API de producción (`sk_live_`)**. Contratar un plan compatible para el RUC compartido de las 3 sedes y verificar el cupo mensual real.
2. **Confirmar régimen y tasa de IGV con tu contador (CRÍTICO en 2026):**
   - Actualmente el sistema usa `1800` (18%) solo como valor de prueba DEMO.
   - En Perú en **2026**, los restaurantes MYPE que cumplen requisitos de la Ley N.° 31556 y modificatorias tributan **10.5% de IGV** (`tax_bps = 1050` → `porcentajeIgv: 10.5`; en 2027 pasa a 15%). Quienes no califican tributan **18%** (`tax_bps = 1800`).
   - Confirmar por escrito con tu contador qué tasa corresponde al RUC antes de emitir el primer comprobante real.
3. **Datos reales del negocio:**
   - RUC de 11 dígitos (estado Activo y Habido en SUNAT), razón social exacta, nombres/direcciones definitivas de las 3 sedes y precios reales de los 35 productos (hoy la tabla `products` comparte un mismo precio para las 3 sedes).
   - Verificar con el contador si corresponde cobrar **ICBPER** (bolsas plásticas para llevar) o **recargo al consumo** (hoy el payload envía solo ítems gravados `tipoIgv: "10"` sin cargos adicionales).
   - Política de emisión: definir cuándo el cajero emite Boleta (`03`) vs Nota interna (`NV`, solo control interno; en SUNAT la boleta es obligatoria según umbral legal o solicitud del cliente).

### 3.2 Configuración obligatoria en Facturalo (`console.facturalo.pe`)
4. **Verificar Clave SOL y ejecutar Alta PSE:**
   - Ingresar Usuario SOL y Clave SOL **principal** de la empresa y activar la firma PSE en Facturalo (*Activar firma / Alta PSE*).
   - Programar `fechaInicio` (mínimo día siguiente si aún no está vigente).
   - Verificar con `GET /empresa` usando el token `sk_live_` que:
     - `data.ruc` coincide con tu RUC real,
     - `data.firma.listaParaProduccion === true`,
     - `data.firma.altaPse === "ya_vigente"` o fecha ya iniciada.
5. **Establecimientos anexos en SUNAT y Facturalo:**
   - Dar de alta los 3 locales (Huaylas, Fatima, Tupac) en SUNAT (Ficha RUC) y verificar que tengan su UUID propio en Facturalo (`GET /empresas/{uuid}/establecimientos`).
6. **Numeración API en entorno LIVE / Producción:**
   - En **Desarrolladores → Numeración API → entorno Live**, configurar las series por cada establecimiento: Boleta (`03`), Factura (`01`), Nota de Crédito Boleta (`07`) y Nota de Crédito Factura (`07`).
   - **Regla anti-duplicados (error 1033):** si tu RUC ya emitió antes con otro sistema (ej. TumiSoft), usar **series nuevas** dedicadas exclusivamente a esta API (ej. `B011`/`F011`) o configurar el correlativo exacto siguiente (`último emitido en SUNAT + 1`). Nunca dos sistemas usando la misma serie.
7. **Credenciales y Webhook de Producción:**
   - Copiar `sk_live_...` del entorno Producción (nunca en `VITE_*`, solo en Supabase Edge Secrets).
   - Configurar Webhook de Producción apuntando a `https://<PROJECT_REF_PROD>.supabase.co/functions/v1/facturalo-webhook` con los eventos `documento.sunat.respuesta`, `documento.error` y `documento.anulado`, y guardar `whsec_live_...`.

---

## 4. Fase 3 — Cambios técnicos necesarios en el código para desbloquear Producción

Cuando vayas a habilitar producción, hay que modificar estos puntos exactos (y actualizar las pruebas unitarias):

1. **Nueva migración SQL en `supabase/migrations/`:**
   - Permitir `'production'` en `companies.fiscal_mode` (`check (fiscal_mode in ('mock','demo','production'))`) y en `fiscal_documents.mode` (`check (mode in ('mock','demo','production'))`).
   - Actualizar `finish_fiscal_job` (`202612090002_fiscal.sql`) para exigir descarga de `pdf`, `xml` y `cdr` también cuando `d.mode = 'production'`.
   - Actualizar `receive_fiscal_webhook` (`202612090002_fiscal.sql`) para aceptar documentos cuyo `mode` coincida con el entorno configurado (`demo` o `production`).
   - Actualizar `sales_history` (`202612090001_core.sql`) para incluir `d->>'mode' in ('demo','production')` al detectar documentos con CDR faltante en el filtro `ATTENTION`.
   - Actualizar `companies.name` (quitar `· DEMO`), `companies.tax_bps` (según contador) y `branches.provider_establishment`.
2. **Motor fiscal (`supabase/functions/_shared/fiscal.ts`):**
   - En `validateMode(mode, token)`: habilitar `mode === 'production'` exigiendo `token.startsWith('sk_live_')`, y mantener prohibición estricta de `sk_live_` en `mock`/`demo` y de `sk_test_` en `production`.
   - Confirmar el valor literal de `data.entorno` que retorna Facturalo con `sk_live_` en `GET /empresa`, `POST /documentos/enviar` y `GET /documentos/{id}` (en OpenAPI aparece `'prod'` en claves/webhooks; verificar en vivo con `GET /empresa` antes de desplegar) y validarlo en `mapResponse()` y `verifyCompany()`, además de comprobar `body?.data?.firma?.listaParaProduccion === true` en producción.
   - En `buildPayload()`: cambiar `if (d.mode === 'demo')` en Nota de Crédito (`kind === '07'`) por `if (d.mode !== 'mock')` para que envíe el objeto `nota` en producción (hoy entraría en la rama MOCK).
3. **Webhook (`supabase/functions/facturalo-webhook/index.ts`):**
   - Permitir `FISCAL_MODE` igual a `'demo'` o `'production'` y validar que `body.entorno` coincida exactamente (`'demo'` para demo, `'prod'` para producción según OpenAPI).
4. **Latencia y capacidad de cola en hora punta (`_shared/runtime.ts` y `202612090002_fiscal.sql`):**
   - Hoy `pg_cron` corre cada 60 segundos y `claim_fiscal_jobs` procesa máximo **2 documentos por minuto** (`limit least(greatest(p_limit, 1), 2)`).
   - Evaluar en carga real del restaurante: si en hora punta se cobran más de 2 mesas por minuto o el cliente espera su boleta impresa al instante, ampliar el límite del lote (ej. 5–10) o disparar el procesamiento inmediato desde servidor tras `checkout_sale`, conservando `pg_cron` para reintentos y recuperación.
5. **Interfaz (`src/lib/domain.ts`, `src/components/ui.tsx`, `src/App.tsx`, `src/components/SaleDetail.tsx`, `src/components/Admin.tsx`):**
   - Ampliar `FiscalMode` a `'mock' | 'demo' | 'production'`.
   - Mostrar badge claro **FACTURALO PRODUCCIÓN** / **Aceptado SUNAT** cuando `mode === 'production'`, y asegurarse de que la impresión de comprobantes aceptados en producción no imprima la marca `"SIN VALOR TRIBUTARIO"`.
6. **Pruebas (`tests/fiscal.test.ts`, `tests/database.test.ts`):**
   - Actualizar pruebas para validar aislamiento estricto entre `mock`, `demo` (`sk_test_`) y `production` (`sk_live_`), más payload de Nota de Crédito en producción.

---

## 5. Fase 4 — Infraestructura de Producción (separada de DEMO)

1. **Proyecto Supabase nuevo y exclusivo para Producción** (no reutilizar la base DEMO con ventas ficticias):
   - Evaluar plan **Supabase Pro** (evita pausas automáticas por inactividad y habilita backups diarios).
   - Ejecutar migraciones, extensión `pg_cron` + `pg_net`, Vault (`sabrosito_project_url` y `sabrosito_cron_secret` nuevos), `setup-cron.sql` y catálogo/precios definitivos (sin datos de prueba ficticios).
   - Crear usuarios reales del restaurante (contraseñas fuertes >= 12 caracteres, sin correos `.test`).
2. **Secretos en Supabase Producción (Edge Functions → Secrets):**
   - `FISCAL_MODE=production`
   - `FACTURALO_TOKEN=sk_live_...`
   - `FACTURALO_WEBHOOK_SECRET=whsec_live_...`
   - `FACTURALO_COMPANY_RUC=<RUC_REAL>`
   - `FACTURALO_DEFAULT_BRANCH_ID=` (idealmente dejar los 3 UUIDs explícitos en `branches.provider_establishment`)
   - `FISCAL_CRON_SECRET=<aleatorio >= 32 caracteres>`
   - `APP_ORIGIN=<URL_FINAL_VERCEL_PRODUCCION>`
3. **Proyecto/entorno Vercel de Producción:**
   - Configurar únicamente `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del proyecto Supabase de producción (nunca llaves privadas ni tokens de Facturalo).
   - Verificar CSP en `vercel.json` (`connect-src 'self' https://*.supabase.co wss://*.supabase.co` — funciona con cualquier proyecto `*.supabase.co`).
4. **Prueba controlada en vivo (antes de abrir al público):**
   - Emitir **1 boleta real de S/ 1.00** y **1 factura real** (si aplica) por sede, verificar que `GET /documentos/{id}` y el portal SOL de SUNAT muestren el comprobante `ACEPTADA` con PDF, XML y CDR descargables, y luego anularlos con Nota de Crédito `07` (o esperar confirmación contable).
5. **Operación y contingencia diaria:**
   - Si Facturalo o SUNAT sufren lentitud temporal, el cajero puede seguir cobrando: la venta queda guardada y `pg_cron` concilia el comprobante automáticamente.
   - Si se corta el internet del local, la app mostrará alerta de «Sin conexión» y bloqueará registrar pagos hasta recuperar red; definir con tu contador el procedimiento de contingencia física (boletas/facturas impresas de contingencia) si hubiera corte prolongado de internet.
   - Capacitar brevemente a mozos y cajeros y revisar diariamente la vista **Requieren atención** en *Ventas y comprobantes*.

---

## 6. Limitaciones actuales del MVP a tener en cuenta

- **Pago mixto:** soportado en la base de datos (`checkout_sale`), pero en la interfaz de caja se cobra con **un solo medio de pago por venta**.
- **Edición de catálogo y sedes desde UI:** en *Productos* solo se pueden **editar** nombre, precio y estado activo de los 35 productos existentes (para agregar productos nuevos o mesas nuevas, hoy se hace por SQL o agregando un RPC `create_product`).
- **Precios por sede:** hoy las 3 sedes comparten el mismo precio de lista en `products`.
- **Edición de comandas enviadas:** las comandas enviadas son inmutables por diseño (para corregir una venta emitida se usa Nota de Crédito de anulación total tras aceptación).

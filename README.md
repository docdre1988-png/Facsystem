# El Sabrosito · POS

Aplicación React + Vite + TypeScript, Tailwind y Lucide. Backend preparado para Supabase alojado (sin Docker). Producción fiscal bloqueada.

## Presentar hoy

```powershell
npm install
npm run dev
```

Abre la dirección que muestra Vite (normalmente http://localhost:5173). En el ingreso selecciona **Caja**, **Mozo** o **Admin** bajo «Explorar la demostración». No requiere contraseña. Son perfiles de práctica, no usuarios Supabase.

La práctica tiene tres sedes, 35 productos exactos, mesas, comandas, cobro, turnos, historial, CSV/XLSX y notas internas convertibles. Todo está marcado MOCK. **Los datos de práctica viven solo en memoria: recargar reinicia la sesión y no se sincronizan entre dispositivos.** No usar para ventas reales.

Guion de cinco minutos: [docs/PRESENTACION.md](docs/PRESENTACION.md).

## Conectar Supabase cuando esté disponible

1. Crear un proyecto **de demostración**. Copiar Project URL y publishable/anon key desde Project Settings → API.
2. Copiar `.env.example` a `.env.local` y completar los dos valores `VITE_`. Reiniciar Vite.
3. En SQL Editor ejecutar, en orden, todos los archivos de `supabase/migrations/`, luego `supabase/seed.sql`. Las migraciones se aplican una vez; el seed puede repetirse sin borrar ventas ni cambiar precios existentes.
4. Crear usuarios: añadir temporalmente a `.env.local` `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_USER_PASSWORD` (12+ caracteres) y `CONFIRM_DEMO_PROJECT=yes`. Ejecutar `npm run seed:users`. La service_role se obtiene en API Keys, se usa únicamente en este script administrativo y nunca lleva prefijo VITE_. Retirarla del archivo después de crear usuarios.
5. Se crean `admin@demo.elsabrosito.test`, `caja1@demo.elsabrosito.test`, `mozo1@demo.elsabrosito.test` y equivalentes 2/3. La contraseña es la que elegiste en DEMO_USER_PASSWORD. **Todavía no existen en un servidor**, porque el proyecto no fue suministrado.
6. Ingresar con correo y contraseña. El rol y las sedes salen de tablas protegidas, no de metadatos del cliente. Cada sede comienza sin turno: abrir caja antes de cobrar.

### Motor fiscal y recuperación

Con Supabase CLI instalado/autenticado:

```powershell
supabase link --project-ref TU_PROJECT_REF
supabase functions deploy fiscal-process
supabase functions deploy fiscal-reconcile
supabase functions deploy facturalo-webhook
supabase functions deploy admin-users
```

Configurar en Dashboard → Edge Functions → Secrets los valores de `.env.edge.example`. Usar `FISCAL_MODE=mock`, `APP_ORIGIN` igual al origen del frontend y un `FISCAL_CRON_SECRET` aleatorio de al menos 32 caracteres. Las funciones verifican autenticación internamente; `verify_jwt=false` está declarado para distinguir Cron, webhooks y usuarios.

Activar pg_cron y pg_net. Crear en Vault `sabrosito_project_url` (URL Supabase) y `sabrosito_cron_secret` (mismo secreto del procesador). Ejecutar `supabase/setup-cron.sql`. Cron procesa dos intenciones por minuto, con lease recuperable. El navegador no es responsable de mantener la cola activa.

Para Facturalo DEMO: usar exclusivamente token `sk_test_`, definir RUC del token, establecimiento UUID por sede y numeración automática en consola Facturalo. Confirmar explícitamente la tasa de prueba en `companies.tax_bps`, activar `tax_confirmed`, y poner `fiscal_mode='demo'` tanto en DB como en secretos. El 18% del seed es una hipótesis **solo MOCK**, no una determinación del régimen del restaurante. No reutilizar series del sistema anterior. Consultar [contrato](docs/FACTURALO_CONTRACT.md).

Storage es privado; las descargas generan enlaces de 60 segundos sujetos a RLS. No se fabrican PDF/XML/CDR faltantes. Notas internas y tickets MOCK se imprimen desde navegador; «Guardar como PDF» permite conservar la copia interna.

## Vercel

Importar el repositorio o ejecutar Vercel CLI desde esta carpeta. Framework Vite, build `npm run build`, salida `dist`; `vercel.json` incluye rutas SPA y cabeceras. Configurar **solo** URL y clave pública de Supabase. Mantener previews en un proyecto de demo. No se ha publicado aún una URL Vercel.

## Verificaciones

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

E2E usa Google Chrome instalado y Playwright. Las pruebas SQL ejecutan PostgreSQL embebido con PGlite y roles reales; auth/storage se inicializan en un arnés de pruebas. No equivalen a pruebas de Supabase alojado, conexiones concurrentes independientes, Realtime entre dispositivos ni SUNAT. Resultados y límites: [docs/PROGRESS.md](docs/PROGRESS.md).

## Estructura

- `src/components`: caja, comandas, historial, turnos, administración.
- `src/lib/api.ts`: consultas Supabase y RPC; `practice.ts`: ensayo volátil aislado.
- `supabase/migrations`: tablas, RLS, transacciones, outbox, Storage y Realtime.
- `supabase/functions`: adaptadores fiscales, reconciliación, webhook y usuarios.
- `tests`: dinero, contratos, permisos, transacciones y presentación E2E.

Fuera del MVP: inventario, CRM, bancos y pasarelas. Pago mixto está soportado por la RPC pero no se expone en la interfaz. Las notas de crédito cubren anulación total autorizada; no ejecutan devoluciones de dinero. La configuración avanzada de sedes/roles se realiza administrativamente. Antes de producción faltan datos fiscales, validación contable, backups/restauración y pruebas remotas completas.

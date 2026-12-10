# Verificación

## Actualización — 10/12/2026
- 53 pruebas automatizadas y cinco recorridos Chrome aprobados. Build y lint verificados.
- Integración remota ejecutada contra Supabase con identidades y sedes temporales aisladas: cuatro mozos concurrentes, tres roles en navegadores separados, sincronización automática, cambios durante formulario de cobro, idempotencia de cuatro intentos simultáneos, bloqueo de una segunda clave, RLS entre sedes, resumen administrativo entre sedes y recuperación tras desconexión de caja. Sin llamadas fiscales; limpieza de fixtures completada.
- Script reproducible opt-in: `node --env-file=.env.local scripts/test-realtime-remote.mjs --run`. Requiere Supabase CLI autenticada, Chrome y Vite en 127.0.0.1:5173. Crea solo notas internas en sedes de ensayo, nunca CPE. Su archivo de limpieza queda en `.supabase` si el proceso se interrumpe.
- Capturas: `docs/screenshots/realtime-caja.png` y `realtime-admin.png`.
- Boleta y factura Demo aceptadas; nota de venta verificada sin cola fiscal. Pendientes: red/dispositivos físicos del local, carga sostenida, restauración de respaldos y habilitación Live. El bloque siguiente conserva los resultados históricos iniciales, no el estado actual.

## Verificación inicial — 09/12/2026

Ejecutado localmente en Windows, Node 22 y Chrome:
- `npm test`: 41 pruebas correctas de dinero, catálogo, exportaciones, motor fiscal y PostgreSQL/RLS/transacciones.
- `npm run lint` y `npm run build`: correctos.
- `npm run test:e2e`: 3 pruebas correctas: cobro S/42/vuelto S/8 y XLSX, pedido móvil 360px, administrador con tres sedes.
- Auditoría después de actualizar fflate: 0 vulnerabilidades.
- Capturas en `docs/screenshots`: caja y móvil inspeccionadas visualmente.

Corregidos: ambigüedad en columnas de políticas RLS de empresa y Storage, sintaxis del modal y dependencias vulnerables. La suite comprueba que cajero no lee otra sede y mozo no accede a archivos fiscales.

No ejecutado: Supabase alojado, Auth real, Realtime entre dispositivos, Cron/Edge desplegados, Storage remoto ni Facturalo DEMO/SUNAT. No se probaron conexiones PostgreSQL concurrentes independientes: PGlite serializa peticiones. Faltan validación contable y restauración de backups. No confundir pruebas locales con integración remota.

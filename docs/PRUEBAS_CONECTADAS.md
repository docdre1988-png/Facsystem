# Puesta en marcha de pruebas conectadas

Estado: práctica local operativa. Supabase remoto y Facturalo DEMO pendientes de configurar. Ninguna prueba local equivale a emisión fiscal real.

## Datos necesarios

- Supabase: Project URL y clave pública publishable/anon. Van en `.env.local` según `.env.example`.
- Facturalo: token DEMO, RUC de la empresa y UUID del establecimiento de Huaylas, Fatima y Tupac. El token va exclusivamente en secretos de Edge Functions según `.env.edge.example`.
- Confirmar configuración de series en Facturalo y tasa aplicable para las pruebas. El adaptador delega la numeración al proveedor.

## Orden de conexión

1. Aplicar todas las migraciones en orden y `supabase/seed.sql`, siguiendo README. Crear usuarios y permisos con el script administrativo; las claves privadas nunca se envían al navegador.
2. Mantener facturación MOCK mientras se prueba Supabase: mozo y caja en dos navegadores, misma sede, enviar una comanda y comprobar que aparece sin recargar. Cobrar una vez, recargar y comprobar que venta y comprobante persisten. Verificar aislamiento entre sedes y cierre de sesión.
3. Desplegar las cuatro Edge Functions descritas en README y configurar Cron, Vault y secretos. Verificar procesamiento de la cola sin mantener abierto el navegador.
4. Configurar los establecimientos, datos fiscales y secretos DEMO; activar `demo` en la empresa y en Edge Functions de forma coordinada. El adaptador verifica el RUC y entorno del token antes de emitir.
5. Probar boleta y factura DEMO, consulta posterior, PDF/XML/CDR y webhook. Confirmar que un fallo de emisión conserva el cobro y no lo duplica. Probar recuperación con la misma clave de idempotencia.

No activar producción: esta versión la bloquea. Falta comprobar el recorrido completo contra los servicios del usuario.

## Correcciones locales verificadas

Se restablece la sede al cerrar sesión para recargar correctamente el siguiente perfil. Hay salida visible en la barra superior, sedes definitivas y mejores tamaños/contraste. Prueba automatizada: mozo envía, sale, caja entra en la misma pestaña, encuentra la comanda, cobra y admin puede iniciar y cerrar sesión. La práctica continúa aislada por pestaña y se pierde al recargar.

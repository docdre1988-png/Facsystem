# Presentación de cinco minutos

## 0:00 — Ingreso
Abrir `npm run dev` y elegir Caja en la demostración. Decir: «Esta sesión usa datos ficticios y facturación MOCK; no emite a SUNAT». No introducir credenciales reales.

## 0:30 — La cuenta
La mesa 03 tiene 2 Arroz chaufa (26), Sopa de pollo (12) y Coca Cola 600 ml (4): S/42. Mostrar mesa, mozo, consumos y total.

## 1:15 — Cobrar
Cobrar cuenta → Efectivo → recibido 50 → vuelto 8. Elegir boleta, confirmar el pago externo y registrar. Enseñar «Pago registrado» separado de «Aceptación simulada». No afirmar verificación bancaria.

## 2:00 — Historial
Abrir Ventas y comprobantes. Mostrar filtros, detalle, estado y exportación Excel. Los archivos XML/CDR no disponibles aparecen deshabilitados.

## 2:45 — Mozo
Cerrar sesión con el icono al pie del menú, elegir Mozo sin recargar. Mesa 01 → añadir productos → observación → enviar comanda. Volver a Caja de la misma forma: la cuenta está disponible en esta sesión. Explicar que la sincronización entre dispositivos requiere conectar Supabase.

## 3:30 — Recuperación
En otro cobro seleccionar «Escenario de simulación fiscal» → timeout. La venta queda cobrada y el comprobante incierto. En detalle pulsar «Consultar estado»: el simulador recupera sin cobrar de nuevo. En Supabase lo hará Cron.

## 4:15 — Administración
Cerrar sesión, elegir Admin. Mostrar las tres sedes, resumen y alertas. Sedes 2 y 3 tienen nombres provisionales. Si queda tiempo, cobrar una nota interna y convertirla a boleta: se conserva una sola venta.

## 5:00 — Cierre
«El flujo operativo está implementado para demostración. El siguiente paso es conectar Supabase y validar Facturalo DEMO con las credenciales y datos del negocio». Recargar reinicia la práctica; no prometer persistencia de esta sesión.

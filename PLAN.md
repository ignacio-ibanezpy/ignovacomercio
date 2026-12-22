# PLAN.md — IgnovaComercio

## Estado actual

- **Rama:** `feat/auditoria-pagos-ticket`.
- **Fases 1, 2 y 4:** implementadas y conservadas en esta rama.
- **Auditoría de pagos y comprobante 80 mm:** implementada y conservada.
- **Fase 3 (storefront público `/tienda/:slug`):** no existía una rama `feat/fase-3` en el repo; se implementó en esta rama reemplazando `StorefrontPlaceholder.jsx`.
- **Importación masiva desde Excel en `/admin/productos`:** implementada con `xlsx` (SheetJS).
- **Despliegue:** `docker-compose.yml` y `nginx.conf` versionados en Git; Nginx sirve SPA con `try_files $uri $uri/ /index.html;`.

## Fases del proyecto

### Fase 1 — Base, esquema, RLS y ventas atómicas

- [x] Proyecto React + Vite + Tailwind CSS.
- [x] `supabase/schema.sql`: `stores`, `categories`, `products`, `sales`, `sale_items`, `expenses`.
- [x] Vista pública `catalog_products` sin `cost_price`, `min_stock` ni `sku`.
- [x] RLS y privilegios: la tienda pública solo lee; `sales` solo se escriben por `register_sale`.
- [x] RPC `register_sale` atómica e idempotente.

### Fase 2 — Auth, onboarding, productos, POS y ticket

- [x] Supabase Auth: login, registro, logout y rutas protegidas.
- [x] Onboarding de tienda después del primer login.
- [x] Panel admin adaptable con navegación lateral/drawer.
- [x] Productos: listado, búsqueda, filtro, creación, edición y eliminación.
- [x] Categorías: CRUD.
- [x] POS con carrito, stock, métodos de pago, venta idempotente y ticket imprimible 80 mm.

### Fase 3 — Storefront público (`/tienda/:slug`)

- [x] Reemplazo del placeholder por la tienda pública real.
- [x] Header del negocio: nombre, descripción, logo, dirección, horarios, color primario y WhatsApp.
- [x] Buscador y filtro por categorías.
- [x] Grilla de productos activos desde `catalog_products`.
- [x] Badge **Agotado** cuando `stock <= 0` y bloqueo de compra.
- [x] Stock actualizado automáticamente (refresco cada 5 s, foco/visibilidad y suscripción Realtime si está disponible).
- [x] Carrito lateral (`CartDrawer`) con control de cantidades y total.
- [x] Envío de pedido formateado por WhatsApp (`wa.me`), sin escritura pública en Supabase.

### Fase 4 — Dashboard, ventas, egresos y configuración

- [x] Dashboard con KPIs de hoy/mes, últimos movimientos y alertas de stock.
- [x] Ventas con filtros por fecha y reapertura de ticket.
- [x] Egresos con registro, filtro y eliminación.
- [x] Configuración de tienda y link público.

### Actualización de pagos y comprobante

- [x] `payment_reference` y `cash_received` en `sales` mediante migración.
- [x] `register_sale` de 8 parámetros compatible con clientes anteriores.
- [x] Origen POS/WhatsApp, efectivo con vuelto, transferencia/tarjeta/QR con referencia.
- [x] Comprobante 80 mm o PDF.

### Importación masiva de productos desde Excel

- [x] Librería `xlsx` (SheetJS) instalada.
- [x] Botón **Importar Excel** en `/admin/productos`.
- [x] Descarga de `plantilla_productos.xlsx` con columnas y 2 filas de ejemplo.
- [x] Carga de `.xlsx` o `.csv`.
- [x] Vista previa con filas válidas y filas con error (nombre/categoría faltantes, precio/costo/stock inválidos, URL inválida).
- [x] Creación automática de categorías inexistentes en la tienda.
- [x] Insert masivo de productos válidos.
- [x] Resumen final con importados y omitidos.

## Verificación

Comandos ejecutados en la rama actual:

- `npm test`
- `npm run test:db`
- `npm run build`
- `npm run lint`

## Despliegue

`docker-compose.yml` monta `./dist` y `./nginx.conf` en `nginx:alpine`, expone `8080:80` y Nginx resuelve rutas SPA con `try_files $uri $uri/ /index.html;`.

Actualización en `192.168.100.201:8080`:

```bash
git pull
npm ci
npm run build
docker compose up -d --force-recreate
```

Abrir `http://192.168.100.201:8080`.

## Bloque A — listo para producción

- [x] Bucket público `product-images` y políticas RLS de Storage por carpeta `{store_id}/`.
- [x] Subida de imágenes desde el formulario de producto con compresión Canvas (máx. 1000 px, WebP/JPEG 0.8), vista previa y campo URL opcional.
- [x] Anulación de ventas con `void_sale`, motivo opcional, badge Anulada y reposición automática de stock.
- [x] Ventas anuladas excluidas de Dashboard y resúmenes.
- [x] Descuento en POS en Gs. o % con validación y reflejo en ticket.
- [x] Recuperación de contraseña desde `/login` y ruta `/reset-password`.
- [x] `public/_redirects` para Cloudflare Pages y carga dinámica de `xlsx`.
- [x] Migración: `supabase/migrations/20261222_bloque_a_storage_anulacion_descuentos.sql`.

# IgnovaComercio

Base de la Fase 1: proyecto React + Vite + Tailwind CSS, rutas mínimas y esquema de Supabase con RLS y RPC de ventas atómica.

## Requisitos

- Node.js 20.19+ (probado con 26.7)
- Un proyecto de Supabase

## Puesta en marcha

1. Instalar dependencias:

   ```bash
   npm install
   ```

2. Crear `.env` en la raíz con las credenciales públicas del proyecto Supabase (nunca usar `service_role` en el frontend):

   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu_anon_key
   ```

3. Aplicar `supabase/schema.sql` completo en el SQL Editor de Supabase.

4. Levantar la app:

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev`: servidor de desarrollo.
- `npm run build`: build de producción.
- `npm run preview`: previsualizar el build.
- `npm run lint`: oxlint.
- `npm test`: pruebas unitarias de formato de Guaraníes, slugs, carrito, validaciones y errores.
- `npm run test:db`: pruebas de esquema, RLS y `register_sale` con PGlite (Postgres en WASM, sin Docker).
- `npm run test:all`: ejecuta ambas suites.

## Superficie pública de datos

- `anon` solo puede leer `stores`, `categories` y la vista `catalog_products`.
- `catalog_products` expone únicamente productos activos y las columnas `id`, `store_id`, `category_id`, `name`, `description`, `sale_price`, `stock`, `image_url`, `active`, `created_at`.
- La tabla base `products` (que incluye `cost_price`, `min_stock` y `sku`) queda solo para el dueño autenticado a través de RLS. El storefront debe consultar `catalog_products`, no `products`.
- `sales` y `sale_items` solo se leen por el dueño; se escriben exclusivamente con `register_sale`.
- El esquema revoca `CREATE` sobre `public` y los privilegios por defecto de tablas/funciones para `anon` y `authenticated`. Verificar estos privilegios en el proyecto Supabase real antes de desplegar.

## Alcance de las pruebas

`npm run test:db` ejecuta `supabase/schema.sql` en PGlite (Postgres en WASM) con un stub de `auth.uid()` y prueba RLS, privilegios, restricciones y la RPC `register_sale`.

No reemplaza una prueba contra un proyecto Supabase real: PGlite usa una sola conexión (no ejercita carreras de stock ni reintentos concurrentes) y no replica la configuración de Auth, PostgREST ni los privilegios por defecto de Supabase. Antes de producción conviene probar el SQL en un proyecto de staging y hacer una prueba concurrente de dos ventas sobre el mismo producto.

## Fase 1

Incluye:

- `supabase/schema.sql`: tablas `stores`, `categories`, `products`, `sales`, `sale_items`, `expenses`; vista `catalog_products`; restricciones; índices; RLS; y RPC `register_sale`.
- Cáscara de rutas: `/`, `/tienda/:slug`, `/login`, `/registro` y `/admin/*`.
- Reglas acordadas: la tienda pública no escribe en la base, `expenses` es solo para gastos operativos y la tienda se crea en onboarding después del primer login.

No incluye todavía autenticación, storefront, panel, Storage ni configuración de despliegue.

## Fase 2

Incluye:

- Autenticación con Supabase Auth: login, registro, cierre de sesión, `AuthContext` y rutas protegidas.
- Onboarding: si el usuario autenticado no tiene tienda, se le pide nombre, slug, WhatsApp, color y datos opcionales antes de entrar al panel.
- Layout del panel con navegación adaptable (sidebar en escritorio, drawer en mobile).
- Productos: listado con búsqueda y filtro por categoría, indicadores de stock, creación, edición y eliminación. La imagen se carga por URL (`image_url`); no hay subida de archivos todavía.
- Categorías: creación, edición y eliminación; al borrar una categoría sus productos quedan sin categoría.
- Punto de venta: catálogo de productos activos, carrito con control de stock, cliente opcional, canal (`pos` o `whatsapp`), método de pago y cobro mediante la RPC `register_sale`. El stock se descuenta en el servidor y la venta es idempotente por `client_request_id`.
- Ticket: modal con el detalle de la venta y estilos `@media print` para imprimir solo el comprobante (80 mm).
- Carrito adaptable: panel lateral en escritorio y modal con barra inferior en mobile.

No incluye todavía historial de ventas, egresos, dashboard, configuración de la tienda ni Storage (el storefront público se implementó en la Fase 3).

## Fase 4

Incluye:

- **Dashboard (`/admin`):** KPIs del mes y de hoy (Ventas totales, Costo de mercadería, Egresos y Ganancia Neta Real), últimos movimientos mezclando ventas y egresos, y alertas de stock bajo/agotado.
- **Ventas (`/admin/ventas`):** resumen del rango, filtros por fecha (Hoy, 7 días, Este mes, Todo o rango personalizado), listado adaptable y reapertura del ticket de cada venta.
- **Egresos (`/admin/egresos`):** registro rápido con descripción, monto y categoría; filtro por fecha, resumen del rango y eliminación con confirmación.
- **Configuración (`/admin/configuracion`):** edición de nombre, descripción, WhatsApp, dirección, horarios y color primario; botón para copiar el link público `/tienda/:slug` (el slug no se edita para no romper links compartidos).

Fórmulas y criterios:

- `Ganancia Neta Real = Ventas totales − Costo de mercadería − Egresos`. Los egresos son solo gastos operativos; el costo de mercadería sale de `sales.total_cost`.
- Los límites de día y mes se calculan en `America/Asuncion` y se envían a Supabase como rangos UTC.
- Los historiales muestran hasta 200 registros del rango; los totales corresponden a ese listado y se avisa en pantalla cuando se alcanza el límite.
- El dashboard y los historiales leen `sales`, `expenses` y `products` bajo RLS; no requieren cambios en `supabase/schema.sql`.

## Actualización de pagos y comprobante

Esta iteración agrega a `sales` las columnas `payment_reference` (texto, nullable, máximo 120 caracteres) y `cash_received` (entero, nullable, monto abonado en efectivo). `register_sale` pasa a 8 parámetros: los dos nuevos (`p_payment_reference` y `p_cash_received`) tienen valor por defecto `null`, por lo que clientes viejos siguen funcionando.

### Cómo actualizar Supabase sin borrar datos

1. Abrí el SQL Editor de tu proyecto Supabase.
2. Ejecutá completo el archivo `supabase/migrations/20261221_payment_reference_cash_received.sql`.
   - Agrega las columnas y constraints con `ALTER TABLE` (las filas históricas quedan con `NULL`).
   - Reemplaza la función `register_sale` de 6 parámetros por la de 8.
   - Recarga la caché de PostgREST con `NOTIFY pgrst, 'reload schema'`.
3. No hace falta volver a correr `supabase/schema.sql` en una base existente (ese archivo ya incluye los cambios para instalaciones nuevas).

### Cambios de UX incluidos

- **Origen de la venta:** "Mostrador (POS)" o "Pedido por WhatsApp"; este último registra la venta y descuenta stock de un pedido ya cerrado por WhatsApp.
- **Efectivo:** campo "Abona con (Gs.)", botones Exacto / 50.000 / 100.000, cálculo de vuelto o faltante en vivo y bloqueo del cobro si el monto no alcanza.
- **Transferencia:** referencia opcional "N.º de comprobante / Banco".
- **Tarjeta:** tipo Débito/Crédito y referencia opcional; se guarda como `Débito · 4821` o `Crédito`.
- **QR:** N.º de operación opcional y aviso para verificar la acreditación.
- **Comprobante:** rediseñado para impresión térmica de 80 mm o PDF; muestra encabezado del negocio, número legible, origen, pago, referencia, ítems con precio unitario/subtotal, total, abonado y vuelto. Al reabrirlo desde Ventas indica que es una venta ya registrada.

## Fase 3: storefront público (`/tienda/:slug`)

Incluye:

- **Header del negocio:** nombre, descripción, logo por URL, dirección, horarios, color primario y acceso directo a WhatsApp.
- **Catálogo público:** buscador por nombre/descripción, filtro por categorías y grilla de productos activos leída desde `catalog_products` (sin costos, stock mínimo ni SKU).
- **Stock actualizado:** refresco automático cada 5 segundos, al enfocar la pestaña y suscripción Realtime a `catalog_products`; los productos con `stock <= 0` muestran el badge **Agotado** y no se pueden agregar. El carrito se sincroniza si cambia el stock o el precio.
- **Carrito lateral (`CartDrawer`):** control de cantidades limitado al stock real, nombre opcional del cliente y total en guaraníes.
- **Pedido por WhatsApp:** arma el mensaje formateado con ítems, cantidades, subtotales, total y cliente, y abre `wa.me`. El storefront no escribe ni registra ventas en Supabase.

## Importación masiva desde Excel (`/admin/productos`)

- Botón **Importar Excel** que abre un modal con descarga de `plantilla_productos.xlsx`, carga de archivos `.xlsx` o `.csv` y vista previa fila por fila antes de confirmar.
- Columnas de la plantilla y del archivo: `nombre` (obligatoria, máx. 120), `categoria` (obligatoria; se crea automáticamente si no existe), `precio` (obligatoria, entero en Gs. ≥ 0, sin puntos ni símbolo), `costo` (opcional, entero ≥ 0, default 0), `stock` (opcional, entero ≥ 0, default 0), `descripcion` (opcional) e `imagen_url` (opcional, URL `http://` o `https://`).
- La vista previa marca filas válidas y filas con error (nombre/categoría faltantes, precios inválidos, URL inválida, etc.).
- Al confirmar, crea las categorías faltantes de la tienda y hace el insert masivo de los productos válidos. Muestra un resumen final del tipo `15 productos importados, 2 omitidos por error`.

## Despliegue con Docker

`docker-compose.yml` sirve `dist/` con Nginx en el puerto `8080` y `nginx.conf` usa `try_files $uri $uri/ /index.html;` para que funcionen las rutas SPA como `/tienda/:slug` y `/admin/*`.

En el servidor `192.168.100.201`, desde la carpeta del proyecto:

```bash
git pull
npm ci
npm run build
docker compose up -d --force-recreate
```

Luego abrir `http://192.168.100.201:8080`.

## Bloque A — listo para producción

### Migración SQL

Ejecutar completa en el SQL Editor de Supabase:

`supabase/migrations/20261222_bloque_a_storage_anulacion_descuentos.sql`

Incluye:

- Bucket público `product-images` con lectura pública y escritura limitada a la carpeta `{store_id}/` del dueño autenticado.
- Columnas `status`, `voided_at`, `void_reason` y `discount_amount` en `sales`.
- RPC `void_sale(p_sale_id, p_reason)` que anula una venta completada y repone el stock de sus ítems.
- RPC `register_sale` de 9 parámetros con `p_discount_amount` opcional (default 0), validado contra el subtotal.

### Funcionalidades

- **Subida de imágenes:** en `/admin/productos` se puede subir una foto, verla en vista previa, quitarla o seguir usando una URL `image_url`. La imagen se redimensiona en el cliente a máximo 1000 px y se comprime a WebP/JPEG (calidad 0.8) antes de subirla a `product-images`.
- **Anulación de ventas:** botón **Anular venta** en `/admin/ventas`, modal con motivo opcional, badge **Anulada** y reposición automática de stock. Las ventas anuladas no suman en Dashboard ni en resúmenes.
- **Descuentos en POS:** control rápido en Gs. o %, con Subtotal, Descuento y Total a pagar en pantalla y en el ticket imprimible.
- **Recuperación de contraseña:** enlace **¿Olvidaste tu contraseña?** en `/login` y ruta `/reset-password`.
- **Cloudflare Pages:** `public/_redirects` contiene `/* /index.html 200`; `xlsx` se carga de forma dinámica solo al abrir la importación.

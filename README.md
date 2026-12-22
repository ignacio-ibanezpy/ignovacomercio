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
- `npm run test:db`: pruebas de esquema, RLS y `register_sale` con PGlite (Postgres en WASM, sin Docker).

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

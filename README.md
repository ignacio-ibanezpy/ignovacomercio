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

## Fase 1

Incluye:

- `supabase/schema.sql`: tablas `stores`, `categories`, `products`, `sales`, `sale_items`, `expenses`; restricciones; índices; RLS; y RPC `register_sale`.
- Cáscara de rutas: `/`, `/tienda/:slug`, `/login`, `/registro` y `/admin/*`.
- Reglas acordadas: la tienda pública no escribe en la base, `expenses` es solo para gastos operativos y la tienda se crea en onboarding después del primer login.

No incluye todavía autenticación, storefront, panel, Storage ni configuración de despliegue.

-- IgnovaComercio — Fase 1: esquema, RLS y RPC de ventas.
-- Ejecutar completo en el SQL Editor de Supabase (o con psql) sobre un proyecto limpio.
--
-- Decisiones aplicadas:
--   * La tienda pública es solo lectura: no existe escritura anónima en ninguna tabla.
--   * El catálogo público se lee desde la vista catalog_products (sin cost_price, min_stock ni sku);
--     la tabla base products queda solo para el dueño.
--   * sales y sale_items solo se escriben mediante register_sale(); el dueño únicamente los lee.
--   * sales.client_request_id hace idempotente el registro de ventas desde el POS.
--   * El costo de la mercadería vendida queda en sales.total_cost / sale_items.unit_cost;
--     expenses es solo para gastos operativos.
--
-- Ejemplo de llamada desde supabase-js (usuario autenticado, dueño de la tienda):
--   const { data, error } = await supabase.rpc('register_sale', {
--     p_store_id: storeId,
--     p_items: [{ product_id, quantity }],
--     p_payment_method: 'efectivo',
--     p_channel: 'pos',
--     p_customer_name: null,
--     p_client_request_id: crypto.randomUUID(),
--     p_payment_reference: null,   // ej: 'Transferencia 00123', 'Débito · 4821'
--     p_cash_received: 250000,     // solo efectivo; null = pago exacto
--   })

begin;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null
    constraint stores_name_check check (char_length(btrim(name)) between 1 and 120),
  slug text not null
    constraint stores_slug_key unique
    constraint stores_slug_format check (
      char_length(slug) between 2 and 80
      and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ),
  description text,
  whatsapp text
    constraint stores_whatsapp_format check (whatsapp is null or whatsapp ~ '^[0-9]{8,15}$'),
  address text,
  hours text,
  logo_url text,
  primary_color text not null default '#0f172a'
    constraint stores_primary_color_format check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null
    constraint categories_name_check check (char_length(btrim(name)) between 1 and 80)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null
    constraint products_name_check check (char_length(btrim(name)) between 1 and 160),
  description text,
  sku text,
  cost_price integer not null default 0
    constraint products_cost_price_check check (cost_price >= 0),
  sale_price integer not null
    constraint products_sale_price_check check (sale_price >= 0),
  stock integer not null default 0
    constraint products_stock_check check (stock >= 0),
  min_stock integer not null default 5
    constraint products_min_stock_check check (min_stock >= 0),
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  total integer not null
    constraint sales_total_check check (total >= 0),
  total_cost integer not null default 0
    constraint sales_total_cost_check check (total_cost >= 0),
  payment_method text not null
    constraint sales_payment_method_check check (payment_method in ('efectivo', 'transferencia', 'tarjeta', 'qr')),
  channel text not null default 'pos'
    constraint sales_channel_check check (channel in ('pos', 'whatsapp')),
  customer_name text
    constraint sales_customer_name_check check (
      customer_name is null or char_length(btrim(customer_name)) between 1 and 120
    ),
  payment_reference text
    constraint sales_payment_reference_check check (
      payment_reference is null or char_length(btrim(payment_reference)) between 1 and 120
    ),
  cash_received integer
    constraint sales_cash_received_check check (
      cash_received is null
      or (payment_method = 'efectivo' and cash_received >= total)
    ),
  status text not null default 'completed'
    constraint sales_status_check check (status in ('completed', 'voided')),
  voided_at timestamptz,
  void_reason text
    constraint sales_void_reason_check check (
      void_reason is null or char_length(btrim(void_reason)) between 1 and 500
    ),
  discount_amount integer not null default 0
    constraint sales_discount_amount_check check (discount_amount >= 0),
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  constraint sales_store_request_key unique (store_id, client_request_id)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null
    constraint sale_items_product_name_check check (char_length(btrim(product_name)) > 0),
  quantity integer not null
    constraint sale_items_quantity_check check (quantity > 0),
  unit_price integer not null
    constraint sale_items_unit_price_check check (unit_price >= 0),
  unit_cost integer not null default 0
    constraint sale_items_unit_cost_check check (unit_cost >= 0)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  description text not null
    constraint expenses_description_check check (char_length(btrim(description)) > 0),
  amount integer not null
    constraint expenses_amount_check check (amount > 0),
  category text not null default 'General'
    constraint expenses_category_check check (char_length(btrim(category)) between 1 and 60),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

create index categories_store_id_idx on public.categories (store_id);
create index products_category_id_idx on public.products (category_id);
create index products_store_active_idx on public.products (store_id, active);
create index sales_store_created_at_idx on public.sales (store_id, created_at desc);
create index sale_items_sale_id_idx on public.sale_items (sale_id);
create index sale_items_product_id_idx on public.sale_items (product_id);
create index expenses_store_created_at_idx on public.expenses (store_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Catálogo público (vista)
-- ---------------------------------------------------------------------------
-- Superficie de lectura para /tienda/:slug. La tabla products contiene cost_price,
-- min_stock y sku, así que el público solo accede a esta vista con columnas explícitas.
-- Se ejecuta con los privilegios de su dueño (postgres); mantener el filtro active = true.

create view public.catalog_products
with (security_barrier = true)
as
select
  p.id,
  p.store_id,
  p.category_id,
  p.name,
  p.description,
  p.sale_price,
  p.stock,
  p.image_url,
  p.active,
  p.created_at
from public.products p
where p.active = true;

comment on view public.catalog_products is
  'Catálogo público de solo lectura: productos activos sin cost_price, min_stock ni sku.';

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.stores enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;

-- stores: lectura pública para el storefront; escritura solo del dueño.
create policy stores_select_public
  on public.stores for select
  to anon, authenticated
  using (true);

create policy stores_insert_owner
  on public.stores for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy stores_update_owner
  on public.stores for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy stores_delete_owner
  on public.stores for delete
  to authenticated
  using (auth.uid() = owner_id);

-- categories: lectura pública; escritura solo del dueño de la tienda.
create policy categories_select_public
  on public.categories for select
  to anon, authenticated
  using (true);

create policy categories_insert_owner
  on public.categories for insert
  to authenticated
  with check (
    exists (
      select 1 from public.stores s
      where s.id = categories.store_id and s.owner_id = auth.uid()
    )
  );

create policy categories_update_owner
  on public.categories for update
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = categories.store_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.stores s
      where s.id = categories.store_id and s.owner_id = auth.uid()
    )
  );

create policy categories_delete_owner
  on public.categories for delete
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = categories.store_id and s.owner_id = auth.uid()
    )
  );

-- products: la tabla base solo la lee su dueño (incluye cost_price). El catálogo público
-- se lee desde la vista catalog_products.
create policy products_select_owner
  on public.products for select
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = products.store_id and s.owner_id = auth.uid()
    )
  );

create policy products_insert_owner
  on public.products for insert
  to authenticated
  with check (
    exists (
      select 1 from public.stores s
      where s.id = products.store_id and s.owner_id = auth.uid()
    )
    and (
      products.category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = products.category_id and c.store_id = products.store_id
      )
    )
  );

create policy products_update_owner
  on public.products for update
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = products.store_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.stores s
      where s.id = products.store_id and s.owner_id = auth.uid()
    )
    and (
      products.category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = products.category_id and c.store_id = products.store_id
      )
    )
  );

create policy products_delete_owner
  on public.products for delete
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = products.store_id and s.owner_id = auth.uid()
    )
  );

-- sales: solo lectura del dueño. Las altas van exclusivamente por register_sale().
create policy sales_select_owner
  on public.sales for select
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = sales.store_id and s.owner_id = auth.uid()
    )
  );

-- sale_items: solo lectura del dueño, a través de la venta padre.
create policy sale_items_select_owner
  on public.sale_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.sales sa
      join public.stores s on s.id = sa.store_id
      where sa.id = sale_items.sale_id and s.owner_id = auth.uid()
    )
  );

-- expenses: solo el dueño de la tienda.
create policy expenses_select_owner
  on public.expenses for select
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = expenses.store_id and s.owner_id = auth.uid()
    )
  );

create policy expenses_insert_owner
  on public.expenses for insert
  to authenticated
  with check (
    exists (
      select 1 from public.stores s
      where s.id = expenses.store_id and s.owner_id = auth.uid()
    )
  );

create policy expenses_update_owner
  on public.expenses for update
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = expenses.store_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.stores s
      where s.id = expenses.store_id and s.owner_id = auth.uid()
    )
  );

create policy expenses_delete_owner
  on public.expenses for delete
  to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = expenses.store_id and s.owner_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Privilegios (defensa en profundidad además de RLS)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

-- Endurece el schema para objetos de fases siguientes (en Supabase los privilegios por
-- defecto suelen incluir a anon/authenticated; verificar siempre en el proyecto real).
revoke create on schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

revoke all on table
  public.stores,
  public.categories,
  public.products,
  public.sales,
  public.sale_items,
  public.expenses
from anon, authenticated;

revoke all on table public.catalog_products from anon, authenticated;

-- Público: datos de tienda, categorías y catálogo de productos activos (sin columnas sensibles).
grant select on table public.stores, public.categories, public.catalog_products to anon, authenticated;

-- Autenticados: la tabla base products queda limitada por RLS a las filas del dueño.
grant select on table public.products, public.sales, public.sale_items, public.expenses to authenticated;

grant insert, update, delete on table
  public.stores,
  public.categories,
  public.products,
  public.expenses
to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: register_sale
-- ---------------------------------------------------------------------------
-- Registra la venta, sus ítems y descuenta stock de forma atómica.
--   * Solo authenticated; valida que auth.uid() sea dueño de p_store_id.
--   * Ignora precios/costos/nombres enviados por el cliente: los lee de products.
--   * subtotal = Σ(quantity × sale_price); total = subtotal - p_discount_amount;
--     total_cost = Σ(quantity × cost_price). Los precios quedan como snapshot en sale_items.
--   * p_discount_amount debe ser >= 0 y <= subtotal.
--   * Efectivo: p_cash_received es opcional (null = pago exacto); si viene, debe
--     ser >= total final. Para métodos que no son efectivo se guarda null.
--   * Agrupa productos repetidos y bloquea filas en orden estable (FOR UPDATE).
--   * Si un producto falla, toda la operación se revierte.
--   * Reintentos con el mismo p_client_request_id devuelven la venta ya creada,
--     aunque el carrito enviado difiera (idempotencia por clave, no por payload).
--   * Los últimos tres parámetros tienen default para no romper clientes viejos.

create or replace function public.register_sale(
  p_store_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_channel text,
  p_customer_name text,
  p_client_request_id uuid,
  p_payment_reference text default null,
  p_cash_received integer default null,
  p_discount_amount integer default 0
)
returns public.sales
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_payment_method text := lower(btrim(coalesce(p_payment_method, '')));
  v_channel text := lower(btrim(coalesce(p_channel, 'pos')));
  v_customer_name text := nullif(btrim(coalesce(p_customer_name, '')), '');
  v_payment_reference text := nullif(btrim(coalesce(p_payment_reference, '')), '');
  v_cash_received integer := p_cash_received;
  v_discount_amount integer := coalesce(p_discount_amount, 0);
  v_request_id uuid := coalesce(p_client_request_id, gen_random_uuid());
  v_sale public.sales;
  v_item record;
  v_product record;
  v_subtotal bigint := 0;
  v_total bigint := 0;
  v_total_cost bigint := 0;
begin
  if v_owner_id is null then
    raise exception 'Tenés que iniciar sesión para registrar una venta.'
      using errcode = '28000';
  end if;

  if p_store_id is null or not exists (
    select 1 from public.stores s
    where s.id = p_store_id and s.owner_id = v_owner_id
  ) then
    raise exception 'La tienda no existe o no tenés permiso para operar en ella.'
      using errcode = '42501';
  end if;

  if v_payment_method not in ('efectivo', 'transferencia', 'tarjeta', 'qr') then
    raise exception 'Método de pago inválido. Valores permitidos: efectivo, transferencia, tarjeta o qr.'
      using errcode = '22023';
  end if;

  if v_channel not in ('pos', 'whatsapp') then
    raise exception 'Canal de venta inválido. Valores permitidos: pos o whatsapp.'
      using errcode = '22023';
  end if;

  if v_customer_name is not null and char_length(v_customer_name) > 120 then
    raise exception 'El nombre del cliente no puede superar los 120 caracteres.'
      using errcode = '22023';
  end if;

  if v_payment_reference is not null and char_length(v_payment_reference) > 120 then
    raise exception 'La referencia de pago no puede superar los 120 caracteres.'
      using errcode = '22023';
  end if;

  if v_cash_received is not null and v_cash_received < 0 then
    raise exception 'El monto abonado no puede ser negativo.'
      using errcode = '22023';
  end if;

  if v_discount_amount < 0 then
    raise exception 'El descuento no puede ser negativo.'
      using errcode = '22023';
  end if;

  if v_payment_method <> 'efectivo' then
    v_cash_received := null;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as elem
    where jsonb_typeof(elem) is distinct from 'object'
       or jsonb_typeof(elem -> 'product_id') is distinct from 'string'
       or coalesce(elem ->> 'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(elem -> 'quantity') is distinct from 'number'
       or coalesce(elem ->> 'quantity', '') !~ '^[0-9]+$'
  ) then
    raise exception 'Formato de ítems inválido: cada ítem requiere product_id válido y una cantidad entera positiva.'
      using errcode = '22023';
  end if;

  -- Crea la venta o recupera la ya existente si es un reintento idempotente.
  insert into public.sales (
    store_id, total, total_cost, payment_method, channel, customer_name,
    payment_reference, cash_received, client_request_id
  )
  values (
    p_store_id, 0, 0, v_payment_method, v_channel, v_customer_name,
    v_payment_reference, v_cash_received, v_request_id
  )
  on conflict (store_id, client_request_id) do nothing
  returning * into v_sale;

  if not found then
    select s.*
      into v_sale
    from public.sales s
    where s.store_id = p_store_id
      and s.client_request_id = v_request_id;

    if not found then
      raise exception 'No se pudo recuperar la venta existente.' using errcode = 'P0001';
    end if;

    return v_sale;
  end if;

  -- Bloquea los productos en orden estable para evitar condiciones de carrera y deadlocks.
  for v_item in
    select x.product_id, sum(x.quantity) as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    group by x.product_id
    order by x.product_id
  loop
    if v_item.product_id is null
       or v_item.quantity is null
       or v_item.quantity <= 0
       or v_item.quantity > 2147483647 then
      raise exception 'Cada ítem requiere un product_id válido y una cantidad entera positiva.'
        using errcode = '22023';
    end if;

    select p.id, p.name, p.sale_price, p.cost_price, p.stock
      into v_product
    from public.products p
    where p.id = v_item.product_id
      and p.store_id = p_store_id
    for update;

    if not found then
      raise exception 'El producto % no pertenece a la tienda.', v_item.product_id
        using errcode = '22023';
    end if;

    if v_product.stock < v_item.quantity then
      raise exception 'Stock insuficiente para "%": disponible %, solicitado %.',
        v_product.name, v_product.stock, v_item.quantity
        using errcode = 'P0001';
    end if;

    update public.products
      set stock = stock - (v_item.quantity)::integer
      where id = v_product.id;

    insert into public.sale_items (
      sale_id, product_id, product_name, quantity, unit_price, unit_cost
    )
    values (
      v_sale.id,
      v_product.id,
      v_product.name,
      (v_item.quantity)::integer,
      v_product.sale_price,
      v_product.cost_price
    );

    v_subtotal := v_subtotal + (v_product.sale_price::bigint * (v_item.quantity)::bigint);
    v_total_cost := v_total_cost + (v_product.cost_price::bigint * (v_item.quantity)::bigint);
  end loop;

  if v_subtotal > 2147483647 or v_total_cost > 2147483647 then
    raise exception 'El total de la venta supera el máximo permitido.' using errcode = '22003';
  end if;

  if v_discount_amount::bigint > v_subtotal then
    raise exception 'El descuento no puede superar el subtotal.'
      using errcode = '22023';
  end if;

  v_total := v_subtotal - v_discount_amount;

  -- Efectivo: sin monto informado se asume pago exacto; si se informa, debe cubrir el total.
  if v_payment_method = 'efectivo' then
    if v_cash_received is null then
      v_cash_received := v_total::integer;
    elsif v_cash_received < v_total then
      raise exception 'El monto abonado (Gs. %) no alcanza para cubrir el total (Gs. %).',
        v_cash_received, v_total
        using errcode = '22023';
    end if;
  end if;

  update public.sales
    set total = v_total::integer,
        total_cost = v_total_cost::integer,
        discount_amount = v_discount_amount,
        cash_received = v_cash_received
    where id = v_sale.id
    returning * into v_sale;

  return v_sale;
end;
$$;

revoke all on function public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer, integer) from public;
revoke all on function public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer, integer) from anon;
grant execute on function public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer, integer) to authenticated;

comment on function public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer, integer) is
  'Registra una venta con descuento opcional, guarda referencia/abonado y descuenta stock atómicamente. Solo el dueño autenticado de la tienda puede ejecutarla.';

-- ---------------------------------------------------------------------------
-- RPC: void_sale
-- ---------------------------------------------------------------------------
-- Anula una venta sin borrarla, repone el stock de sus ítems y guarda el motivo.
-- Solo el dueño autenticado de la tienda puede anular; una venta anulada no se
-- puede volver a anular (evita reponer stock dos veces).

create or replace function public.void_sale(
  p_sale_id uuid,
  p_reason text default null
)
returns public.sales
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_sale public.sales;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_item record;
begin
  if v_owner_id is null then
    raise exception 'Tenés que iniciar sesión para anular una venta.'
      using errcode = '28000';
  end if;

  select s.*
    into v_sale
  from public.sales s
  join public.stores st on st.id = s.store_id
  where s.id = p_sale_id
    and st.owner_id = v_owner_id
  for update of s;

  if not found then
    raise exception 'La venta no existe o no tenés permiso para anularla.'
      using errcode = '42501';
  end if;

  if v_sale.status <> 'completed' then
    raise exception 'La venta ya fue anulada.'
      using errcode = '22023';
  end if;

  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'El motivo de anulación no puede superar los 500 caracteres.'
      using errcode = '22023';
  end if;

  -- Repone cantidades en orden estable de producto para evitar deadlocks.
  for v_item in
    select si.product_id, sum(si.quantity)::integer as quantity
    from public.sale_items si
    where si.sale_id = v_sale.id
      and si.product_id is not null
    group by si.product_id
    order by si.product_id
  loop
    update public.products
      set stock = stock + v_item.quantity
      where id = v_item.product_id
        and store_id = v_sale.store_id;
  end loop;

  update public.sales
    set status = 'voided',
        voided_at = now(),
        void_reason = v_reason
    where id = v_sale.id
    returning * into v_sale;

  return v_sale;
end;
$$;

revoke all on function public.void_sale(uuid, text) from public;
revoke all on function public.void_sale(uuid, text) from anon;
grant execute on function public.void_sale(uuid, text) to authenticated;

comment on function public.void_sale(uuid, text) is
  'Anula una venta completada, repone stock y guarda motivo opcional. Solo el dueño autenticado de la tienda puede ejecutarla.';

-- ---------------------------------------------------------------------------
-- Storage: bucket público product-images
-- ---------------------------------------------------------------------------
-- Lectura pública para el storefront. Escritura solo para usuarios autenticados
-- dentro de la carpeta {store_id}/ de una tienda propia.

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "product_images_select_public" on storage.objects;
create policy "product_images_select_public"
  on storage.objects for select
  to public
  using (bucket_id = 'product-images');

drop policy if exists "product_images_insert_owner" on storage.objects;
create policy "product_images_insert_owner"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.stores s
      where s.owner_id = auth.uid()
        and s.id::text = (storage.foldername(storage.objects.name))[1]
    )
  );

drop policy if exists "product_images_update_owner" on storage.objects;
create policy "product_images_update_owner"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.stores s
      where s.owner_id = auth.uid()
        and s.id::text = (storage.foldername(storage.objects.name))[1]
    )
  )
  with check (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.stores s
      where s.owner_id = auth.uid()
        and s.id::text = (storage.foldername(storage.objects.name))[1]
    )
  );

drop policy if exists "product_images_delete_owner" on storage.objects;
create policy "product_images_delete_owner"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (
      select 1 from public.stores s
      where s.owner_id = auth.uid()
        and s.id::text = (storage.foldername(storage.objects.name))[1]
    )
  );

commit;

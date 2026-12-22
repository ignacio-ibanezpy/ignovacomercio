-- Migración incremental Bloque A (NO borra datos).
-- Incluye:
--   * Bucket público product-images y políticas de Storage por carpeta {store_id}/.
--   * Anulación de ventas: status, voided_at, void_reason y RPC void_sale (repone stock).
--   * Descuentos en POS: discount_amount y register_sale de 9 parámetros.
-- Ejecutar completa una sola vez en el SQL Editor de Supabase. Es segura de reejecutar.

begin;

-- ---------------------------------------------------------------------------
-- Ventas: anulación y descuentos
-- ---------------------------------------------------------------------------

alter table public.sales
  add column if not exists status text not null default 'completed';
alter table public.sales add column if not exists voided_at timestamptz;
alter table public.sales add column if not exists void_reason text;
alter table public.sales
  add column if not exists discount_amount integer not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sales'::regclass
      and conname = 'sales_status_check'
  ) then
    alter table public.sales
      add constraint sales_status_check
      check (status in ('completed', 'voided'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sales'::regclass
      and conname = 'sales_void_reason_check'
  ) then
    alter table public.sales
      add constraint sales_void_reason_check
      check (
        void_reason is null
        or char_length(btrim(void_reason)) between 1 and 500
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.sales'::regclass
      and conname = 'sales_discount_amount_check'
  ) then
    alter table public.sales
      add constraint sales_discount_amount_check
      check (discount_amount >= 0);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: register_sale (9 parámetros, con descuento)
-- ---------------------------------------------------------------------------

drop function if exists public.register_sale(uuid, jsonb, text, text, text, uuid);
drop function if exists public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer);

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
-- RPC: void_sale (anulación con reposición de stock)
-- ---------------------------------------------------------------------------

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

notify pgrst, 'reload schema';

commit;

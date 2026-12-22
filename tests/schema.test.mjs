import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const OWNER_A = '00000000-0000-4000-8000-000000000001'
const OWNER_B = '00000000-0000-4000-8000-000000000002'
const STORE_A = '10000000-0000-4000-8000-000000000001'
const STORE_B = '10000000-0000-4000-8000-000000000002'
const CAT_A = '20000000-0000-4000-8000-000000000001'
const CAT_B = '20000000-0000-4000-8000-000000000002'
const PRODUCT_A = '30000000-0000-4000-8000-000000000001'
const PRODUCT_A_INACTIVE = '30000000-0000-4000-8000-000000000002'
const PRODUCT_B = '30000000-0000-4000-8000-000000000003'
const SALE_A = '40000000-0000-4000-8000-000000000001'
const SALE_B = '40000000-0000-4000-8000-000000000002'
const SALE_ITEM_A = '50000000-0000-4000-8000-000000000001'
const SALE_ITEM_B = '50000000-0000-4000-8000-000000000002'
const EXPENSE_A = '60000000-0000-4000-8000-000000000001'
const EXPENSE_B = '60000000-0000-4000-8000-000000000002'
const REQUEST_A = '70000000-0000-4000-8000-000000000001'
const REQUEST_B = '70000000-0000-4000-8000-000000000002'

const TABLES = ['stores', 'categories', 'products', 'sales', 'sale_items', 'expenses']

let db

// Stubs mínimos de Supabase Auth para probar RLS y RPC en Postgres real (PGlite).
const bootstrapSql = `
  create schema auth;
  create table auth.users (id uuid primary key);

  create or replace function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create role anon nologin;
  create role authenticated nologin;

  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;

  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null references storage.buckets (id),
    name text not null,
    owner uuid,
    created_at timestamptz not null default now()
  );
  alter table storage.objects enable row level security;

  create or replace function storage.foldername(name text)
  returns text[]
  language sql
  immutable
  as $$ select string_to_array(name, '/') $$;

  grant usage on schema storage to anon, authenticated;
  grant select on storage.buckets to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
`

async function resetSession() {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', '', false)")
}

async function asRole(role, userId, fn) {
  await resetSession()
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.exec(`set role ${role}`)
  try {
    return await fn()
  } finally {
    await resetSession()
  }
}

const asAnon = (fn) => asRole('anon', '', fn)
const asUser = (userId, fn) => asRole('authenticated', userId, fn)

function registerSale(userId, payload) {
  const {
    storeId = STORE_A,
    items,
    paymentMethod = 'efectivo',
    channel = 'pos',
    customerName = null,
    requestId = null,
    paymentReference = null,
    cashReceived = null,
    discountAmount = 0,
  } = payload

  return asUser(userId, async () => {
    const { rows } = await db.query(
      `select * from public.register_sale($1::uuid, $2::jsonb, $3::text, $4::text, $5::text, $6::uuid, $7::text, $8::integer, $9::integer)`,
      [
        storeId,
        JSON.stringify(items),
        paymentMethod,
        channel,
        customerName,
        requestId,
        paymentReference,
        cashReceived,
        discountAmount,
      ],
    )
    return rows[0]
  })
}

function voidSale(userId, saleId, reason = null) {
  return asUser(userId, async () => {
    const { rows } = await db.query(
      'select * from public.void_sale($1::uuid, $2::text)',
      [saleId, reason],
    )
    return rows[0]
  })
}

async function stockOf(productId) {
  const { rows } = await db.query('select stock from public.products where id = $1', [productId])
  return rows[0].stock
}

before(async () => {
  const schemaSql = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
  db = await PGlite.create()
  await db.exec(bootstrapSql)
  await db.exec(schemaSql)
})

after(async () => {
  if (db) await db.close()
})

beforeEach(async () => {
  await resetSession()
  await db.exec(`
    truncate table
      public.expenses,
      public.sale_items,
      public.sales,
      public.products,
      public.categories,
      public.stores,
      auth.users,
      storage.objects
    cascade;
  `)

  await db.query('insert into auth.users (id) values ($1), ($2)', [OWNER_A, OWNER_B])

  await db.query(
    `insert into public.stores (id, owner_id, name, slug, whatsapp) values
      ($1, $2, 'Tienda A', 'tienda-a', '595981111111'),
      ($3, $4, 'Tienda B', 'tienda-b', '595982222222')`,
    [STORE_A, OWNER_A, STORE_B, OWNER_B],
  )

  await db.query(
    `insert into public.categories (id, store_id, name) values
      ($1, $2, 'Ropa'),
      ($3, $4, 'Tecnología')`,
    [CAT_A, STORE_A, CAT_B, STORE_B],
  )

  await db.query(
    `insert into public.products (id, store_id, category_id, name, cost_price, sale_price, stock, active) values
      ($1, $2, $3, 'Remera', 60000, 100000, 10, true),
      ($4, $2, $3, 'Remera descontinuada', 30000, 50000, 5, false),
      ($5, $6, $7, 'Celular', 120000, 200000, 7, true)`,
    [
      PRODUCT_A,
      STORE_A,
      CAT_A,
      PRODUCT_A_INACTIVE,
      PRODUCT_B,
      STORE_B,
      CAT_B,
    ],
  )

  await db.query(
    `insert into public.sales (id, store_id, total, total_cost, payment_method, channel, client_request_id) values
      ($1, $2, 100000, 60000, 'efectivo', 'pos', $3),
      ($4, $5, 200000, 120000, 'qr', 'whatsapp', $6)`,
    [SALE_A, STORE_A, REQUEST_A, SALE_B, STORE_B, REQUEST_B],
  )

  await db.query(
    `insert into public.sale_items (id, sale_id, product_id, product_name, quantity, unit_price, unit_cost) values
      ($1, $2, $3, 'Remera', 1, 100000, 60000),
      ($4, $5, $6, 'Celular', 1, 200000, 120000)`,
    [SALE_ITEM_A, SALE_A, PRODUCT_A, SALE_ITEM_B, SALE_B, PRODUCT_B],
  )

  await db.query(
    `insert into public.expenses (id, store_id, description, amount, category) values
      ($1, $2, 'Alquiler', 500000, 'Local'),
      ($3, $4, 'Internet', 150000, 'Servicios')`,
    [EXPENSE_A, STORE_A, EXPENSE_B, STORE_B],
  )
})

test('crea las 6 tablas con RLS habilitado', async () => {
  const { rows } = await db.query(`
    select c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('stores', 'categories', 'products', 'sales', 'sale_items', 'expenses')
    order by c.relname
  `)

  assert.deepEqual(rows.map((row) => row.relname), [...TABLES].sort())
  assert.ok(rows.every((row) => row.relrowsecurity === true))
})

test('anon lee el catálogo público solo por la vista y sin datos sensibles', async () => {
  const stores = await asAnon(async () => (await db.query('select id from public.stores')).rows)
  const categories = await asAnon(async () => (await db.query('select id from public.categories')).rows)
  const products = await asAnon(
    async () => (await db.query('select * from public.catalog_products order by id')).rows,
  )

  assert.equal(stores.length, 2)
  assert.equal(categories.length, 2)
  assert.deepEqual(products.map((row) => row.id), [PRODUCT_A, PRODUCT_B])
  assert.deepEqual(Object.keys(products[0]).sort(), [
    'active',
    'category_id',
    'created_at',
    'description',
    'id',
    'image_url',
    'name',
    'sale_price',
    'stock',
    'store_id',
  ])
  assert.equal('cost_price' in products[0], false)
  assert.equal('min_stock' in products[0], false)
  assert.equal('sku' in products[0], false)

  await assert.rejects(
    asAnon(() => db.query('select * from public.products')),
    /permission denied/i,
    'anon no debe poder leer la tabla base products (expone cost_price)',
  )
  await assert.rejects(
    asAnon(() => db.query('select cost_price from public.catalog_products')),
    /does not exist/i,
  )
})

test('anon no puede leer datos privados ni escribir', async () => {
  for (const table of ['sales', 'sale_items', 'expenses']) {
    await assert.rejects(
      asAnon(() => db.query(`select * from public.${table}`)),
      /permission denied/i,
      `anon no debería leer ${table}`,
    )
  }

  await assert.rejects(
    asAnon(() =>
      db.query("insert into public.stores (owner_id, name, slug) values ($1, 'Intrusa', 'intrusa')", [
        OWNER_A,
      ]),
    ),
    /permission denied/i,
  )
  await assert.rejects(
    asAnon(() => db.query('update public.products set sale_price = 1 where id = $1', [PRODUCT_A])),
    /permission denied/i,
  )
  await assert.rejects(
    asAnon(() => db.query('delete from public.categories where id = $1', [CAT_A])),
    /permission denied/i,
  )
})

test('el dueño gestiona sus productos y no los de otra tienda', async () => {
  const updated = await asUser(OWNER_A, async () =>
    (
      await db.query('update public.products set sale_price = 120000 where id = $1 returning sale_price', [
        PRODUCT_A,
      ])
    ).rows,
  )
  assert.equal(updated[0].sale_price, 120000)

  const foreign = await asUser(OWNER_A, async () =>
    (await db.query('update public.products set sale_price = 1 where id = $1 returning id', [PRODUCT_B]))
      .rows,
  )
  assert.equal(foreign.length, 0)

  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query("insert into public.products (store_id, name, sale_price) values ($1, 'Intruso', 1000)", [
        STORE_B,
      ]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query('update public.products set store_id = $1 where id = $2', [STORE_B, PRODUCT_A]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query('update public.products set category_id = $1 where id = $2', [CAT_B, PRODUCT_A]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () => db.query('update public.products set stock = -1 where id = $1', [PRODUCT_A])),
    /check constraint/i,
  )

  const ownCategory = await asUser(OWNER_A, async () =>
    (
      await db.query('update public.products set category_id = $1 where id = $2 returning category_id', [
        CAT_A,
        PRODUCT_A,
      ])
    ).rows,
  )
  assert.equal(ownCategory[0].category_id, CAT_A)
  assert.equal(await stockOf(PRODUCT_A), 10)
})

test('cada dueño ve solo sus productos en la tabla base y el catálogo ajeno activo por la vista', async () => {
  const baseByA = await asUser(OWNER_A, async () =>
    (await db.query('select id, cost_price from public.products order by id')).rows,
  )
  const baseByB = await asUser(OWNER_B, async () =>
    (await db.query('select id from public.products order by id')).rows,
  )
  const catalogByB = await asUser(OWNER_B, async () =>
    (await db.query('select id from public.catalog_products order by id')).rows,
  )

  assert.deepEqual(baseByA.map((row) => row.id), [PRODUCT_A, PRODUCT_A_INACTIVE])
  assert.equal(baseByA[0].cost_price, 60000)
  assert.deepEqual(baseByB.map((row) => row.id), [PRODUCT_B])
  assert.deepEqual(catalogByB.map((row) => row.id), [PRODUCT_A, PRODUCT_B])
})

test('el dueño edita su tienda, pero no la ajena ni puede cambiar owner_id o usar slugs inválidos', async () => {
  const updated = await asUser(OWNER_A, async () =>
    (await db.query("update public.stores set name = 'Tienda A SA' where id = $1 returning name", [STORE_A]))
      .rows,
  )
  assert.equal(updated[0].name, 'Tienda A SA')

  const foreign = await asUser(OWNER_A, async () =>
    (await db.query("update public.stores set name = 'Hackeada' where id = $1 returning id", [STORE_B]))
      .rows,
  )
  assert.equal(foreign.length, 0)

  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query('update public.stores set owner_id = $1 where id = $2', [OWNER_B, STORE_A]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () => db.query("update public.stores set slug = 'Con Espacios' where id = $1", [STORE_A])),
    /check constraint/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () => db.query("update public.stores set slug = 'tienda-b' where id = $1", [STORE_A])),
    /duplicate key|unique/i,
  )
})

test('el dueño gestiona solo sus categorías', async () => {
  const created = await asUser(OWNER_A, async () =>
    (
      await db.query(
        "insert into public.categories (store_id, name) values ($1, 'Accesorios') returning id, name",
        [STORE_A],
      )
    ).rows,
  )
  assert.equal(created[0].name, 'Accesorios')

  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query("insert into public.categories (store_id, name) values ($1, 'Intrusa')", [STORE_B]),
    ),
    /row-level security/i,
  )

  const foreign = await asUser(OWNER_A, async () =>
    (await db.query("update public.categories set name = 'Hackeada' where id = $1 returning id", [CAT_B]))
      .rows,
  )
  assert.equal(foreign.length, 0)

  const deletedOwn = await asUser(OWNER_A, async () =>
    (await db.query('delete from public.categories where id = $1 returning id', [created[0].id])).rows,
  )
  assert.equal(deletedOwn.length, 1)

  const stillThere = await asUser(OWNER_A, async () =>
    (await db.query('select id from public.categories where id = $1', [CAT_B])).rows,
  )
  assert.equal(stillThere.length, 1)
})

test('el dueño gestiona solo sus egresos y no ve los ajenos', async () => {
  const visible = await asUser(OWNER_A, async () =>
    (await db.query('select id from public.expenses')).rows,
  )
  assert.deepEqual(visible.map((row) => row.id), [EXPENSE_A])

  const created = await asUser(OWNER_A, async () =>
    (
      await db.query(
        "insert into public.expenses (store_id, description, amount, category) values ($1, 'Luz', 80000, 'Servicios') returning id",
        [STORE_A],
      )
    ).rows,
  )
  assert.ok(created[0].id)

  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query("insert into public.expenses (store_id, description, amount) values ($1, 'Intruso', 1000)", [
        STORE_B,
      ]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query("insert into public.expenses (store_id, description, amount) values ($1, 'Cero', 0)", [
        STORE_A,
      ]),
    ),
    /check constraint/i,
  )

  const foreignUpdate = await asUser(OWNER_A, async () =>
    (await db.query('update public.expenses set amount = 1 where id = $1 returning id', [EXPENSE_B])).rows,
  )
  const foreignDelete = await asUser(OWNER_A, async () =>
    (await db.query('delete from public.expenses where id = $1 returning id', [EXPENSE_B])).rows,
  )
  assert.equal(foreignUpdate.length, 0)
  assert.equal(foreignDelete.length, 0)

  const ownUpdate = await asUser(OWNER_A, async () =>
    (await db.query('update public.expenses set amount = 550000 where id = $1 returning amount', [EXPENSE_A]))
      .rows,
  )
  const ownDelete = await asUser(OWNER_A, async () =>
    (await db.query('delete from public.expenses where id = $1 returning id', [created[0].id])).rows,
  )
  assert.equal(ownUpdate[0].amount, 550000)
  assert.equal(ownDelete.length, 1)
})

test('un dueño no puede mover categorías ni egresos a otra tienda ni crear tiendas para otro usuario', async () => {
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query('update public.categories set store_id = $1 where id = $2', [STORE_B, CAT_A]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query('update public.expenses set store_id = $1 where id = $2', [STORE_B, EXPENSE_A]),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query("insert into public.stores (owner_id, name, slug) values ($1, 'Tienda de B', 'tienda-de-b')", [
        OWNER_B,
      ]),
    ),
    /row-level security/i,
  )

  const category = await db.query('select store_id from public.categories where id = $1', [CAT_A])
  const expense = await db.query('select store_id from public.expenses where id = $1', [EXPENSE_A])
  assert.equal(category.rows[0].store_id, STORE_A)
  assert.equal(expense.rows[0].store_id, STORE_A)
})

test('ventas y sale_items son solo lectura para el dueño y no aceptan escritura directa', async () => {
  const sales = await asUser(OWNER_A, async () => (await db.query('select id from public.sales')).rows)
  const items = await asUser(OWNER_A, async () =>
    (await db.query('select id from public.sale_items')).rows,
  )
  assert.deepEqual(sales.map((row) => row.id), [SALE_A])
  assert.deepEqual(items.map((row) => row.id), [SALE_ITEM_A])

  const newRequest = randomUUID()
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query(
        `insert into public.sales (store_id, total, total_cost, payment_method, channel, client_request_id)
         values ($1, 1000, 0, 'efectivo', 'pos', $2)`,
        [STORE_A, newRequest],
      ),
    ),
    /permission denied/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query(
        `insert into public.sale_items (sale_id, product_id, product_name, quantity, unit_price, unit_cost)
         values ($1, $2, 'Remera', 1, 1000, 0)`,
        [SALE_A, PRODUCT_A],
      ),
    ),
    /permission denied/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () => db.query('update public.sales set total = 1 where id = $1', [SALE_A])),
    /permission denied/i,
  )
  await assert.rejects(
    asUser(OWNER_A, () => db.query('delete from public.sales where id = $1', [SALE_A])),
    /permission denied/i,
  )
})

test('register_sale calcula totales con precios de la base, toma snapshots y descuenta stock', async () => {
  const sale = await registerSale(OWNER_A, {
    items: [
      { product_id: PRODUCT_A, quantity: 2, unit_price: 1, unit_cost: 1 },
      { product_id: PRODUCT_A_INACTIVE, quantity: 1, unit_price: 1 },
    ],
    paymentMethod: 'transferencia',
    channel: 'whatsapp',
    customerName: '  Ana  ',
    requestId: randomUUID(),
    paymentReference: '  Transferencia 00123  ',
  })

  assert.equal(sale.total, 250000)
  assert.equal(sale.total_cost, 150000)
  assert.equal(sale.payment_method, 'transferencia')
  assert.equal(sale.channel, 'whatsapp')
  assert.equal(sale.customer_name, 'Ana')
  assert.equal(sale.payment_reference, 'Transferencia 00123')
  assert.equal(sale.cash_received, null)
  assert.equal(await stockOf(PRODUCT_A), 8)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 4)

  const items = await asUser(OWNER_A, async () =>
    (
      await db.query(
        `select product_id, product_name, quantity, unit_price, unit_cost
         from public.sale_items where sale_id = $1 order by product_id`,
        [sale.id],
      )
    ).rows,
  )
  assert.deepEqual(items, [
    { product_id: PRODUCT_A, product_name: 'Remera', quantity: 2, unit_price: 100000, unit_cost: 60000 },
    {
      product_id: PRODUCT_A_INACTIVE,
      product_name: 'Remera descontinuada',
      quantity: 1,
      unit_price: 50000,
      unit_cost: 30000,
    },
  ])

  // Auditoría financiera: total y total_cost son exactamente la suma de los snapshots de sale_items.
  const { rows: sums } = await db.query(
    `select sum(quantity * unit_price)::int as total,
            sum(quantity * unit_cost)::int as total_cost
     from public.sale_items
     where sale_id = $1`,
    [sale.id],
  )
  assert.deepEqual(sums[0], { total: sale.total, total_cost: sale.total_cost })
  assert.equal(sums[0].total, 2 * 100000 + 1 * 50000)
  assert.equal(sums[0].total_cost, 2 * 60000 + 1 * 30000)

  // Los snapshots no cambian si después se actualizan los precios del producto.
  await db.query('update public.products set sale_price = 999999, cost_price = 888888 where id = $1', [
    PRODUCT_A,
  ])
  const { rows: storedSale } = await db.query(
    'select total, total_cost from public.sales where id = $1',
    [sale.id],
  )
  const { rows: storedSums } = await db.query(
    `select sum(quantity * unit_price)::int as total,
            sum(quantity * unit_cost)::int as total_cost
     from public.sale_items
     where sale_id = $1`,
    [sale.id],
  )
  assert.deepEqual(storedSale[0], { total: 250000, total_cost: 150000 })
  assert.deepEqual(storedSums[0], storedSale[0])
})

test('register_sale agrupa líneas repetidas del mismo producto', async () => {
  const sale = await registerSale(OWNER_A, {
    items: [
      { product_id: PRODUCT_A, quantity: 1 },
      { product_id: PRODUCT_A, quantity: 2 },
    ],
    requestId: randomUUID(),
  })

  assert.equal(sale.total, 300000)
  assert.equal(sale.total_cost, 180000)
  assert.equal(await stockOf(PRODUCT_A), 7)

  const { rows } = await db.query(
    'select quantity, unit_price from public.sale_items where sale_id = $1',
    [sale.id],
  )
  assert.deepEqual(rows, [{ quantity: 3, unit_price: 100000 }])
})

test('register_sale es idempotente con el mismo client_request_id', async () => {
  const requestId = randomUUID()
  const payload = {
    items: [{ product_id: PRODUCT_A, quantity: 2 }],
    paymentMethod: 'qr',
    channel: 'whatsapp',
    requestId,
  }

  const first = await registerSale(OWNER_A, payload)
  const second = await registerSale(OWNER_A, payload)

  assert.equal(second.id, first.id)
  assert.equal(await stockOf(PRODUCT_A), 8)

  const { rows } = await db.query('select id from public.sales where client_request_id = $1', [requestId])
  assert.equal(rows.length, 1)
})

test('register_sale devuelve la venta original si se repite la clave con otro carrito', async () => {
  const requestId = randomUUID()
  const first = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    requestId,
  })
  const replay = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A_INACTIVE, quantity: 1 }],
    paymentMethod: 'tarjeta',
    channel: 'whatsapp',
    requestId,
  })

  assert.equal(replay.id, first.id)
  assert.equal(replay.total, first.total)
  assert.equal(replay.payment_method, 'efectivo')
  assert.equal(await stockOf(PRODUCT_A), 9)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 5)
})

test('register_sale revierte todo si el total supera el máximo de integer', async () => {
  await db.query('update public.products set sale_price = 2147483647 where id = $1', [PRODUCT_A])
  const requestId = randomUUID()

  await assert.rejects(
    registerSale(OWNER_A, {
      items: [{ product_id: PRODUCT_A, quantity: 2 }],
      requestId,
    }),
    /supera el máximo permitido/i,
  )

  assert.equal(await stockOf(PRODUCT_A), 10)

  const { rows } = await db.query('select id from public.sales where client_request_id = $1', [requestId])
  assert.equal(rows.length, 0)
})

test('register_sale revierte todo si un producto no tiene stock suficiente', async () => {
  const requestId = randomUUID()

  await assert.rejects(
    registerSale(OWNER_A, {
      items: [
        { product_id: PRODUCT_A, quantity: 2 },
        { product_id: PRODUCT_A_INACTIVE, quantity: 6 },
      ],
      requestId,
    }),
    /stock insuficiente/i,
  )

  assert.equal(await stockOf(PRODUCT_A), 10)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 5)

  const { rows } = await db.query('select id from public.sales where client_request_id = $1', [requestId])
  assert.equal(rows.length, 0)
})

test('register_sale revierte todo si un producto es de otra tienda', async () => {
  const requestId = randomUUID()

  await assert.rejects(
    registerSale(OWNER_A, {
      items: [
        { product_id: PRODUCT_A, quantity: 1 },
        { product_id: PRODUCT_B, quantity: 1 },
      ],
      requestId,
    }),
    /no pertenece a la tienda/i,
  )

  assert.equal(await stockOf(PRODUCT_A), 10)
  assert.equal(await stockOf(PRODUCT_B), 7)

  const { rows } = await db.query('select id from public.sales where client_request_id = $1', [requestId])
  assert.equal(rows.length, 0)
})

test('register_sale rechaza pagos, canales, carrito y cantidades inválidas sin tocar el stock', async () => {
  const invalidCases = [
    { items: [{ product_id: PRODUCT_A, quantity: 1 }], paymentMethod: 'cheque', pattern: /método de pago inválido/i },
    { items: [{ product_id: PRODUCT_A, quantity: 1 }], channel: 'web', pattern: /canal de venta inválido/i },
    { items: [], pattern: /carrito está vacío/i },
    { items: 'no-es-un-array', pattern: /carrito está vacío/i },
    { items: [{ product_id: PRODUCT_A, quantity: 0 }], pattern: /cantidad entera positiva/i },
    { items: [{ product_id: PRODUCT_A, quantity: 1.5 }], pattern: /formato de ítems inválido/i },
    { items: [{ product_id: PRODUCT_A, quantity: -1 }], pattern: /formato de ítems inválido/i },
    { items: [{ product_id: 'no-es-uuid', quantity: 1 }], pattern: /formato de ítems inválido/i },
    { items: [{ quantity: 1 }], pattern: /formato de ítems inválido/i },
    { items: [{ product_id: randomUUID(), quantity: 1 }], pattern: /no pertenece a la tienda/i },
    {
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      customerName: 'x'.repeat(121),
      pattern: /120 caracteres/i,
    },
  ]

  const { rows: beforeRows } = await db.query('select count(*)::int as count from public.sales')

  for (const testCase of invalidCases) {
    await assert.rejects(
      registerSale(OWNER_A, {
        items: testCase.items,
        paymentMethod: testCase.paymentMethod,
        channel: testCase.channel,
        customerName: testCase.customerName,
        requestId: randomUUID(),
      }),
      testCase.pattern,
    )
  }

  const { rows: afterRows } = await db.query('select count(*)::int as count from public.sales')
  assert.equal(afterRows[0].count, beforeRows[0].count)
  assert.equal(await stockOf(PRODUCT_A), 10)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 5)
})

test('register_sale guarda abonado y referencia, y calcula el vuelto con el total', async () => {
  const cashSale = await registerSale(OWNER_A, {
    items: [
      { product_id: PRODUCT_A, quantity: 1 },
      { product_id: PRODUCT_A_INACTIVE, quantity: 2 },
    ],
    paymentMethod: 'efectivo',
    cashReceived: 250000,
    paymentReference: '  Recibo 001  ',
    requestId: randomUUID(),
  })

  assert.equal(cashSale.total, 200000)
  assert.equal(cashSale.total_cost, 120000)
  assert.equal(cashSale.cash_received, 250000)
  assert.equal(cashSale.cash_received - cashSale.total, 50000)
  assert.equal(cashSale.payment_reference, 'Recibo 001')

  const exactSale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    paymentMethod: 'efectivo',
    requestId: randomUUID(),
  })
  assert.equal(exactSale.cash_received, exactSale.total)
  assert.equal(exactSale.cash_received - exactSale.total, 0)

  const cardSale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A_INACTIVE, quantity: 1 }],
    paymentMethod: 'tarjeta',
    paymentReference: 'Crédito · 4821',
    cashReceived: 999999,
    channel: 'whatsapp',
    requestId: randomUUID(),
  })
  assert.equal(cardSale.payment_reference, 'Crédito · 4821')
  assert.equal(cardSale.cash_received, null)
  assert.equal(cardSale.channel, 'whatsapp')
})

test('register_sale rechaza efectivo insuficiente, abonado negativo y referencias largas sin tocar stock', async () => {
  const { rows: beforeRows } = await db.query('select count(*)::int as count from public.sales')
  const invalidCases = [
    {
      items: [{ product_id: PRODUCT_A, quantity: 2 }],
      paymentMethod: 'efectivo',
      cashReceived: 150000,
      pattern: /no alcanza/i,
    },
    {
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      paymentMethod: 'efectivo',
      cashReceived: -1,
      pattern: /negativo/i,
    },
    {
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      paymentMethod: 'transferencia',
      paymentReference: 'x'.repeat(121),
      pattern: /120 caracteres/i,
    },
  ]

  for (const testCase of invalidCases) {
    await assert.rejects(
      registerSale(OWNER_A, {
        items: testCase.items,
        paymentMethod: testCase.paymentMethod,
        cashReceived: testCase.cashReceived,
        paymentReference: testCase.paymentReference,
        requestId: randomUUID(),
      }),
      testCase.pattern,
    )
  }

  assert.equal(await stockOf(PRODUCT_A), 10)
  const { rows: afterRows } = await db.query('select count(*)::int as count from public.sales')
  assert.equal(afterRows[0].count, beforeRows[0].count)
})

test('register_sale exige dueño de la tienda y no es ejecutable por anon', async () => {
  await assert.rejects(
    registerSale(OWNER_B, {
      storeId: STORE_A,
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      requestId: randomUUID(),
    }),
    /no tenés permiso/i,
  )

  await assert.rejects(
    registerSale(OWNER_A, {
      storeId: STORE_B,
      items: [{ product_id: PRODUCT_A, quantity: 1 }],
      requestId: randomUUID(),
    }),
    /no tenés permiso/i,
  )

  await assert.rejects(
    asAnon(() =>
      db.query(
        `select * from public.register_sale($1::uuid, $2::jsonb, 'efectivo', 'pos', null, $3::uuid)`,
        [STORE_A, JSON.stringify([{ product_id: PRODUCT_A, quantity: 1 }]), randomUUID()],
      ),
    ),
    /permission denied/i,
  )

  assert.equal(await stockOf(PRODUCT_A), 10)
})

test('la migración de pagos se aplica sobre una base existente y mantiene register_sale operativa', async () => {
  // Simula una base existente: agrega la firma vieja de 6 parámetros antes de migrar.
  await db.exec(`
    create or replace function public.register_sale(
      p_store_id uuid,
      p_items jsonb,
      p_payment_method text,
      p_channel text,
      p_customer_name text,
      p_client_request_id uuid
    )
    returns public.sales
    language sql
    as $$ select null::public.sales $$;
  `)
  const { rows: beforeFunctions } = await db.query(`
    select count(*)::int as count
    from pg_proc
    where proname = 'register_sale' and pronamespace = 'public'::regnamespace
  `)
  assert.equal(beforeFunctions[0].count, 2)

  const migrationSql = await readFile(
    new URL('../supabase/migrations/20261221_payment_reference_cash_received.sql', import.meta.url),
    'utf8',
  )
  await db.exec(migrationSql)

  const { rows: afterFunctions } = await db.query(`
    select pg_get_function_identity_arguments(oid) as args
    from pg_proc
    where proname = 'register_sale' and pronamespace = 'public'::regnamespace
  `)
  // La base de pruebas ya trae la firma nueva de 9 parámetros; la migración agrega la de 8.
  assert.equal(afterFunctions.length, 2)
  const commaCounts = afterFunctions.map((row) => (row.args.match(/,/g) ?? []).length).sort()
  assert.deepEqual(commaCounts, [7, 8])

  const { rows: columns } = await db.query(`
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'sales'
      and column_name in ('payment_reference', 'cash_received')
    order by column_name
  `)
  assert.deepEqual(columns.map((column) => column.column_name), ['cash_received', 'payment_reference'])

  const sale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    paymentMethod: 'efectivo',
    cashReceived: 150000,
    paymentReference: 'Recibo migrado',
    requestId: randomUUID(),
  })
  assert.equal(sale.total, 100000)
  assert.equal(sale.cash_received, 150000)
  assert.equal(sale.payment_reference, 'Recibo migrado')

  // Defensa en profundidad: la DB tampoco acepta efectivo insuficiente ni abonado en no-efectivo.
  await assert.rejects(
    db.query(
      `insert into public.sales (store_id, total, total_cost, payment_method, channel, cash_received, client_request_id)
       values ($1, 1000, 0, 'efectivo', 'pos', 500, $2)`,
      [STORE_A, randomUUID()],
    ),
    /check constraint/i,
  )
  await assert.rejects(
    db.query(
      `insert into public.sales (store_id, total, total_cost, payment_method, channel, cash_received, client_request_id)
       values ($1, 1000, 0, 'tarjeta', 'pos', 1000, $2)`,
      [STORE_A, randomUUID()],
    ),
    /check constraint/i,
  )

  const { rows: anonPrivileges } = await db.query(`
    select
      has_function_privilege(
        'anon',
        'public.register_sale(uuid,jsonb,text,text,text,uuid,text,integer)',
        'EXECUTE'
      ) as legacy_allowed,
      has_function_privilege(
        'anon',
        'public.register_sale(uuid,jsonb,text,text,text,uuid,text,integer,integer)',
        'EXECUTE'
      ) as discount_allowed
  `)
  assert.equal(anonPrivileges[0].legacy_allowed, false)
  assert.equal(anonPrivileges[0].discount_allowed, false)
})

test('register_sale valida y aplica descuentos sobre el subtotal', async () => {
  const sale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 2 }],
    paymentMethod: 'efectivo',
    cashReceived: 200000,
    discountAmount: 30000,
    requestId: randomUUID(),
  })

  assert.equal(sale.total, 170000)
  assert.equal(sale.discount_amount, 30000)
  assert.equal(sale.total_cost, 120000)
  assert.equal(sale.cash_received, 200000)
  assert.equal(await stockOf(PRODUCT_A), 8)

  const { rows: beforeRows } = await db.query('select count(*)::int as count from public.sales')
  const invalidCases = [
    { discountAmount: -1, pattern: /descuento no puede ser negativo/i },
    { discountAmount: 200001, pattern: /descuento no puede superar el subtotal/i },
    {
      discountAmount: 150000,
      paymentMethod: 'efectivo',
      cashReceived: 49999,
      pattern: /no alcanza/i,
    },
  ]

  for (const testCase of invalidCases) {
    await assert.rejects(
      registerSale(OWNER_A, {
        items: [{ product_id: PRODUCT_A, quantity: 2 }],
        paymentMethod: testCase.paymentMethod ?? 'tarjeta',
        cashReceived: testCase.cashReceived ?? null,
        discountAmount: testCase.discountAmount,
        requestId: randomUUID(),
      }),
      testCase.pattern,
    )
  }

  assert.equal(await stockOf(PRODUCT_A), 8)
  const { rows: afterRows } = await db.query('select count(*)::int as count from public.sales')
  assert.equal(afterRows[0].count, beforeRows[0].count)

  const fullDiscount = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    paymentMethod: 'tarjeta',
    discountAmount: 100000,
    requestId: randomUUID(),
  })
  assert.equal(fullDiscount.total, 0)
  assert.equal(fullDiscount.discount_amount, 100000)
})

test('void_sale anula la venta, repone stock, guarda motivo y rechaza doble anulación', async () => {
  const sale = await registerSale(OWNER_A, {
    items: [
      { product_id: PRODUCT_A, quantity: 2 },
      { product_id: PRODUCT_A_INACTIVE, quantity: 1 },
    ],
    paymentMethod: 'tarjeta',
    discountAmount: 10000,
    requestId: randomUUID(),
  })

  assert.equal(sale.total, 240000)
  assert.equal(await stockOf(PRODUCT_A), 8)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 4)

  const voided = await voidSale(OWNER_A, sale.id, '  Cliente desistió  ')
  assert.equal(voided.status, 'voided')
  assert.equal(voided.void_reason, 'Cliente desistió')
  assert.ok(voided.voided_at)
  assert.equal(voided.total, 240000)
  assert.equal(voided.discount_amount, 10000)
  assert.equal(await stockOf(PRODUCT_A), 10)
  assert.equal(await stockOf(PRODUCT_A_INACTIVE), 5)

  await assert.rejects(voidSale(OWNER_A, sale.id, 'otra vez'), /ya fue anulada/i)
  assert.equal(await stockOf(PRODUCT_A), 10)

  await assert.rejects(voidSale(OWNER_B, sale.id, 'ajena'), /no existe o no tenés permiso/i)
  assert.equal(await stockOf(PRODUCT_A), 10)

  const otherSale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    requestId: randomUUID(),
  })
  await assert.rejects(voidSale(OWNER_A, otherSale.id, 'x'.repeat(501)), /500 caracteres/i)

  const { rows } = await db.query('select status from public.sales where id = $1', [otherSale.id])
  assert.equal(rows[0].status, 'completed')
  assert.equal(await stockOf(PRODUCT_A), 9)

  await assert.rejects(
    asAnon(() =>
      db.query('select * from public.void_sale($1::uuid, $2::text)', [otherSale.id, 'x']),
    ),
    /permission denied/i,
  )
})

test('bucket product-images es público y las políticas limitan escritura a la carpeta de la tienda', async () => {
  const { rows: buckets } = await db.query(
    "select id, public from storage.buckets where id = 'product-images'",
  )
  assert.equal(buckets.length, 1)
  assert.equal(buckets[0].public, true)

  const inserted = await asUser(OWNER_A, async () =>
    (
      await db.query(
        "insert into storage.objects (bucket_id, name) values ('product-images', $1) returning id, name",
        [`${STORE_A}/foto.webp`],
      )
    ).rows,
  )
  assert.equal(inserted.length, 1)
  assert.equal(inserted[0].name, `${STORE_A}/foto.webp`)

  await assert.rejects(
    asUser(OWNER_A, () =>
      db.query(
        "insert into storage.objects (bucket_id, name) values ('product-images', $1)",
        [`${STORE_B}/intrusa.webp`],
      ),
    ),
    /row-level security/i,
  )
  await assert.rejects(
    asAnon(() =>
      db.query(
        "insert into storage.objects (bucket_id, name) values ('product-images', $1)",
        [`${STORE_A}/anon.webp`],
      ),
    ),
    /row-level security/i,
  )

  const anonVisible = await asAnon(async () =>
    (
      await db.query(
        "select name from storage.objects where bucket_id = 'product-images' order by name",
      )
    ).rows,
  )
  assert.deepEqual(
    anonVisible.map((row) => row.name),
    [`${STORE_A}/foto.webp`],
  )

  const foreignUpdate = await asUser(OWNER_B, async () =>
    (
      await db.query('update storage.objects set name = $1 returning id', [
        `${STORE_A}/hack.webp`,
      ])
    ).rows,
  )
  const foreignDelete = await asUser(OWNER_B, async () =>
    (await db.query('delete from storage.objects returning id')).rows,
  )
  assert.equal(foreignUpdate.length, 0)
  assert.equal(foreignDelete.length, 0)

  const ownUpdate = await asUser(OWNER_A, async () =>
    (
      await db.query('update storage.objects set name = $1 returning name', [
        `${STORE_A}/nueva.webp`,
      ])
    ).rows,
  )
  assert.equal(ownUpdate[0].name, `${STORE_A}/nueva.webp`)

  const ownDelete = await asUser(OWNER_A, async () =>
    (await db.query('delete from storage.objects returning id')).rows,
  )
  assert.equal(ownDelete.length, 1)
})

test('la migración del Bloque A se aplica sobre una base existente y es idempotente', async () => {
  await db.exec(`
    drop function if exists public.register_sale(uuid, jsonb, text, text, text, uuid, text, integer, integer);
    drop function if exists public.void_sale(uuid, text);
    alter table public.sales drop column if exists status;
    alter table public.sales drop column if exists voided_at;
    alter table public.sales drop column if exists void_reason;
    alter table public.sales drop column if exists discount_amount;
  `)

  const paymentMigrationSql = await readFile(
    new URL('../supabase/migrations/20261221_payment_reference_cash_received.sql', import.meta.url),
    'utf8',
  )
  await db.exec(paymentMigrationSql)

  const bloqueASql = await readFile(
    new URL(
      '../supabase/migrations/20261222_bloque_a_storage_anulacion_descuentos.sql',
      import.meta.url,
    ),
    'utf8',
  )
  await db.exec(bloqueASql)
  await db.exec(bloqueASql)

  const { rows: columns } = await db.query(`
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'sales'
      and column_name in ('status', 'voided_at', 'void_reason', 'discount_amount')
    order by column_name
  `)
  assert.deepEqual(
    columns.map((column) => column.column_name),
    ['discount_amount', 'status', 'void_reason', 'voided_at'],
  )

  const { rows: existingSale } = await db.query(
    'select status, discount_amount from public.sales where id = $1',
    [SALE_A],
  )
  assert.equal(existingSale[0].status, 'completed')
  assert.equal(existingSale[0].discount_amount, 0)

  const { rows: functions } = await db.query(`
    select proname, pg_get_function_identity_arguments(oid) as args
    from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('register_sale', 'void_sale')
  `)
  assert.equal(functions.filter((row) => row.proname === 'register_sale').length, 1)
  assert.equal(functions.filter((row) => row.proname === 'void_sale').length, 1)

  const { rows: bucket } = await db.query(
    "select public from storage.buckets where id = 'product-images'",
  )
  assert.equal(bucket[0].public, true)

  const sale = await registerSale(OWNER_A, {
    items: [{ product_id: PRODUCT_A, quantity: 1 }],
    discountAmount: 1000,
    requestId: randomUUID(),
  })
  assert.equal(sale.total, 99000)
  assert.equal(sale.discount_amount, 1000)

  const voided = await voidSale(OWNER_A, sale.id, 'prueba migración')
  assert.equal(voided.status, 'voided')
  assert.equal(await stockOf(PRODUCT_A), 10)
})

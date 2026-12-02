-- ============================================================
-- Racik · Supabase schema
-- Postgres 15+ / Supabase. Jalankan di SQL Editor atau `supabase db push`.
-- Uang: NUMERIC(14,2). Waktu: TIMESTAMPTZ. ID: UUID.
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- Enums
-- ------------------------------------------------------------
do $$ begin
  create type member_role as enum ('owner', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type menu_status as enum ('aktif', 'draf', 'arsip');
exception when duplicate_object then null; end $$;

do $$ begin
  create type stock_movement_type as enum ('masuk', 'pakai', 'waste', 'opname');
exception when duplicate_object then null; end $$;

do $$ begin
  create type sales_channel as enum ('dine-in', 'takeaway', 'delivery', 'online');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_method as enum ('qris', 'tunai', 'kartu');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ai_message_role as enum ('user', 'assistant');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------
-- businesses
-- ------------------------------------------------------------
create table if not exists businesses (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  category      text not null default 'Coffee shop',
  city          text,
  scale         text,
  employees     smallint not null default 1 check (employees >= 0),
  open_hours    text,
  sales_model   text,
  target_margin numeric(5,2) not null default 60 check (target_margin between 0 and 100),
  waste_pct     numeric(5,2) not null default 5 check (waste_pct between 0 and 100),
  price_rounding integer not null default 500 check (price_rounding >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ------------------------------------------------------------
-- business_members (dasar RLS + peran owner/staff)
-- ------------------------------------------------------------
create table if not exists business_members (
  business_id uuid not null references businesses (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        member_role not null default 'staff',
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);

create index if not exists business_members_user_idx
  on business_members (user_id);

-- ------------------------------------------------------------
-- ingredients
-- ------------------------------------------------------------
create table if not exists ingredients (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references businesses (id) on delete cascade,
  name              text not null,
  purchase_unit     text not null,             -- kg, liter, pack
  usage_unit        text not null,             -- gram, ml, pcs
  conversion_factor numeric(12,3) not null default 1 check (conversion_factor > 0),
  purchase_price    numeric(14,2) not null default 0 check (purchase_price >= 0),
  current_stock     numeric(14,3) not null default 0,
  min_stock         numeric(14,3) not null default 0,
  lead_time_days    smallint not null default 1 check (lead_time_days >= 0),
  safety_stock      numeric(14,3) not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (business_id, name)
);

create index if not exists ingredients_business_idx
  on ingredients (business_id);

-- ------------------------------------------------------------
-- menus
-- ------------------------------------------------------------
create table if not exists menus (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references businesses (id) on delete cascade,
  name               text not null,
  category           text not null,
  selling_price      numeric(14,2) not null default 0 check (selling_price >= 0),
  hpp_cached         numeric(14,2) not null default 0 check (hpp_cached >= 0),
  hpp_calculated_at  timestamptz,
  status             menu_status not null default 'aktif',
  channels           text[] not null default '{dine-in,takeaway}',
  target_margin      numeric(5,2) check (target_margin between 0 and 100),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (business_id, name)
);

create index if not exists menus_business_status_idx
  on menus (business_id, status);

-- ------------------------------------------------------------
-- recipes (baris bahan per menu)
-- ------------------------------------------------------------
create table if not exists recipes (
  id            uuid primary key default gen_random_uuid(),
  menu_id       uuid not null references menus (id) on delete cascade,
  ingredient_id uuid not null references ingredients (id) on delete restrict,
  qty_usage     numeric(14,3) not null check (qty_usage > 0),
  yield_pct     numeric(5,2) not null default 100 check (yield_pct > 0 and yield_pct <= 100),
  waste_pct     numeric(5,2) not null default 0 check (waste_pct >= 0 and waste_pct <= 100),
  created_at    timestamptz not null default now(),
  unique (menu_id, ingredient_id)
);

create index if not exists recipes_menu_idx on recipes (menu_id);
create index if not exists recipes_ingredient_idx on recipes (ingredient_id);

-- ------------------------------------------------------------
-- riwayat harga bahan (append-only)
-- ------------------------------------------------------------
create table if not exists ingredient_price_history (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses (id) on delete cascade,
  ingredient_id  uuid not null references ingredients (id) on delete cascade,
  purchase_price numeric(14,2) not null check (purchase_price >= 0),
  occurred_at    timestamptz not null default now(),
  note           text,
  created_at     timestamptz not null default now()
);

create index if not exists ingredient_price_history_idx
  on ingredient_price_history (ingredient_id, occurred_at desc);

-- ------------------------------------------------------------
-- riwayat harga menu (append-only)
-- ------------------------------------------------------------
create table if not exists menu_price_history (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  menu_id     uuid not null references menus (id) on delete cascade,
  old_price   numeric(14,2) not null default 0,
  new_price   numeric(14,2) not null default 0,
  changed_at  timestamptz not null default now(),
  note        text,
  created_at  timestamptz not null default now()
);

create index if not exists menu_price_history_idx
  on menu_price_history (menu_id, changed_at desc);

-- ------------------------------------------------------------
-- sales / sale_items
-- ------------------------------------------------------------
create table if not exists sales (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses (id) on delete cascade,
  occurred_at    timestamptz not null default now(),
  channel        sales_channel not null default 'dine-in',
  payment_method payment_method not null default 'qris',
  discount       numeric(14,2) not null default 0 check (discount >= 0),
  total          numeric(14,2) not null default 0 check (total >= 0),
  note           text,
  idempotency_key text,
  voided_at      timestamptz,
  created_at     timestamptz not null default now()
);

create unique index if not exists sales_business_idempotency_idx
  on sales (business_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists sales_business_time_idx
  on sales (business_id, occurred_at desc);

create table if not exists sale_items (
  id         uuid primary key default gen_random_uuid(),
  sale_id    uuid not null references sales (id) on delete cascade,
  menu_id    uuid not null references menus (id) on delete restrict,
  qty        integer not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_hpp   numeric(14,2) not null default 0 check (unit_hpp >= 0),
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists sale_items_sale_idx on sale_items (sale_id);
create index if not exists sale_items_menu_idx on sale_items (menu_id);

-- ------------------------------------------------------------
-- stock_movements (append-only)
-- ------------------------------------------------------------
create table if not exists stock_movements (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses (id) on delete cascade,
  ingredient_id uuid not null references ingredients (id) on delete cascade,
  type          stock_movement_type not null,
  qty           numeric(14,3) not null,   -- masuk +, pakai/waste -
  unit_cost     numeric(14,2) not null default 0 check (unit_cost >= 0),
  occurred_at   timestamptz not null default now(),
  note          text,
  created_at    timestamptz not null default now()
);

create index if not exists stock_movements_business_time_idx
  on stock_movements (business_id, occurred_at desc);
create index if not exists stock_movements_ingredient_idx
  on stock_movements (ingredient_id, occurred_at desc);

-- ------------------------------------------------------------
-- expenses
-- ------------------------------------------------------------
create table if not exists expenses (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  category    text not null,
  amount      numeric(14,2) not null check (amount >= 0),
  occurred_at timestamptz not null default now(),
  note        text,
  created_at  timestamptz not null default now()
);

create index if not exists expenses_business_time_idx
  on expenses (business_id, occurred_at desc);

-- ------------------------------------------------------------
-- ai_insights / ai_messages
-- ------------------------------------------------------------
create table if not exists ai_insights (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  type         text not null,
  payload      jsonb not null default '{}'::jsonb,
  period_start date not null,
  period_end   date not null,
  created_at   timestamptz not null default now(),
  check (period_end >= period_start)
);

create index if not exists ai_insights_business_idx
  on ai_insights (business_id, created_at desc);

create table if not exists ai_messages (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  role        ai_message_role not null,
  content     text not null,
  tool_calls  jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists ai_messages_business_idx
  on ai_messages (business_id, created_at);

-- ------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['businesses', 'ingredients', 'menus'] loop
    execute format(
      'drop trigger if exists %I_touch on %I; create trigger %I_touch before update on %I for each row execute function touch_updated_at();',
      t, t, t, t
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- HPP view: dipakai untuk validasi hpp_cached
-- HPP per porsi = (Σ qty × harga satuan pakai ÷ yield) × (1 + waste)
-- harga satuan pakai = purchase_price ÷ conversion_factor
-- ------------------------------------------------------------
create or replace view menu_hpp
with (security_invoker = true) as
select
  m.id                                              as menu_id,
  m.business_id,
  m.name,
  m.selling_price,
  coalesce(round(sum(
    (r.qty_usage * (i.purchase_price / i.conversion_factor) / (r.yield_pct / 100))
    * (1 + r.waste_pct / 100)
  ), 2), 0)                                         as hpp,
  m.selling_price - coalesce(round(sum(
    (r.qty_usage * (i.purchase_price / i.conversion_factor) / (r.yield_pct / 100))
    * (1 + r.waste_pct / 100)
  ), 2), 0)                                         as profit,
  case
    when m.selling_price > 0 then round(
      coalesce(sum(
        (r.qty_usage * (i.purchase_price / i.conversion_factor) / (r.yield_pct / 100))
        * (1 + r.waste_pct / 100)
      ), 0) / m.selling_price * 100, 1)
    else 0
  end                                               as food_cost_pct
from menus m
left join recipes r on r.menu_id = m.id
left join ingredients i on i.id = r.ingredient_id
group by m.id;

-- ------------------------------------------------------------
-- Ringkasan penjualan harian (untuk chart laporan)
-- ------------------------------------------------------------
create or replace view daily_sales
with (security_invoker = true) as
select
  s.business_id,
  (s.occurred_at at time zone 'Asia/Jakarta')::date as day,
  count(distinct s.id)                              as transactions,
  sum(si.qty)                                       as cups,
  sum(si.qty * si.unit_price) - sum(s.discount)     as revenue,
  sum(si.qty * si.unit_hpp)                         as hpp
from sales s
join sale_items si on si.sale_id = s.id
group by s.business_id, 2;

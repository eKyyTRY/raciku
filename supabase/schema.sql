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

alter type stock_movement_type add value if not exists 'reconcile';
alter type stock_movement_type add value if not exists 'void_restore';

do $$ begin
  create type sales_channel as enum ('dine-in', 'takeaway', 'delivery', 'online');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_method as enum ('qris', 'tunai', 'kartu');
exception when duplicate_object then null; end $$;

alter type payment_method add value if not exists 'transfer';

do $$ begin
  create type ai_message_role as enum ('user', 'assistant');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------
-- businesses
-- ------------------------------------------------------------
create table if not exists businesses (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users (id) on delete cascade,
  name                text not null,
  category            text not null default 'Coffee shop',
  city                text,
  scale               text,
  employees           smallint not null default 1 check (employees >= 0),
  open_hours          text,
  sales_model         text,
  target_margin       numeric(5,2) not null default 60 check (target_margin between 0 and 100),
  waste_pct           numeric(5,2) not null default 5 check (waste_pct between 0 and 100),
  price_rounding      integer not null default 500 check (price_rounding >= 0),
  default_channel_mdr jsonb not null default '{"Dine in":0,"Take away":0,"Ojol":20,"Pre-order":0,"QRIS":0.7,"Tunai":0,"Kartu":1.5,"Transfer":0}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

alter table businesses
  add column if not exists default_channel_mdr jsonb not null default '{"Dine in":0,"Take away":0,"Ojol":20,"Pre-order":0,"QRIS":0.7,"Tunai":0,"Kartu":1.5,"Transfer":0}'::jsonb;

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
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  name                text not null,
  purchase_unit       text not null,             -- kg, liter, pack
  usage_unit          text not null,             -- gram, ml, pcs
  conversion_factor   numeric(12,3) not null default 1 check (conversion_factor > 0),
  purchase_price      numeric(14,2) not null default 0 check (purchase_price >= 0),
  current_stock       numeric(14,3) not null default 0,
  min_stock           numeric(14,3) not null default 0,
  daily_usage         numeric(14,3) not null default 0,
  lead_time_days      smallint not null default 1 check (lead_time_days >= 0),
  safety_stock        numeric(14,3) not null default 0,
  avg_unit_cost       numeric(14,4) not null default 0,
  last_valid_avg_cost numeric(14,4) not null default 0,
  inventory_value     numeric(14,2) not null default 0,
  needs_verification  boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (business_id, name)
);

alter table ingredients add column if not exists daily_usage numeric(14,3) not null default 0;
alter table ingredients add column if not exists avg_unit_cost numeric(14,4) not null default 0;
alter table ingredients add column if not exists last_valid_avg_cost numeric(14,4) not null default 0;
alter table ingredients add column if not exists inventory_value numeric(14,2) not null default 0;
alter table ingredients add column if not exists needs_verification boolean not null default false;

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
  id                       uuid primary key default gen_random_uuid(),
  business_id              uuid not null references businesses (id) on delete cascade,
  occurred_at              timestamptz not null default now(),
  channel                  sales_channel not null default 'dine-in',
  payment_method           payment_method not null default 'qris',
  discount                 numeric(14,2) not null default 0 check (discount >= 0),
  mdr_pct                  numeric(5,2) not null default 0 check (mdr_pct >= 0 and mdr_pct <= 100),
  mdr_amount               numeric(14,2) not null default 0 check (mdr_amount >= 0),
  total                    numeric(14,2) not null default 0 check (total >= 0),
  status                   text not null default 'completed' check (status in ('completed', 'voided')),
  negative_stock_triggered boolean not null default false,
  note                     text,
  idempotency_key          text,
  voided_at                timestamptz,
  created_at               timestamptz not null default now()
);

alter table sales add column if not exists mdr_pct numeric(5,2) not null default 0;
alter table sales add column if not exists mdr_amount numeric(14,2) not null default 0;
alter table sales add column if not exists status text not null default 'completed';
alter table sales add column if not exists negative_stock_triggered boolean not null default false;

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
  unit_hpp   numeric(14,4) not null default 0 check (unit_hpp >= 0),
  cogs_total numeric(14,2) not null default 0 check (cogs_total >= 0),
  note       text,
  created_at timestamptz not null default now()
);

alter table sale_items add column if not exists cogs_total numeric(14,2) not null default 0;

create index if not exists sale_items_sale_idx on sale_items (sale_id);
create index if not exists sale_items_menu_idx on sale_items (menu_id);

-- ------------------------------------------------------------
-- stock_movements (append-only)
-- ------------------------------------------------------------
create table if not exists stock_movements (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses (id) on delete cascade,
  ingredient_id  uuid not null references ingredients (id) on delete cascade,
  type           stock_movement_type not null,
  qty            numeric(14,3) not null,   -- masuk +, pakai/waste -
  unit_cost      numeric(14,4) not null default 0 check (unit_cost >= 0),
  total_value    numeric(14,2) not null default 0,
  balance_after  numeric(14,3) not null default 0,
  avg_cost_after numeric(14,4) not null default 0,
  price_variance numeric(14,2) not null default 0,
  reference_type text,
  reference_id   uuid,
  occurred_at    timestamptz not null default now(),
  note           text,
  created_at     timestamptz not null default now()
);

alter table stock_movements add column if not exists total_value numeric(14,2) not null default 0;
alter table stock_movements add column if not exists balance_after numeric(14,3) not null default 0;
alter table stock_movements add column if not exists avg_cost_after numeric(14,4) not null default 0;
alter table stock_movements add column if not exists price_variance numeric(14,2) not null default 0;
alter table stock_movements add column if not exists reference_type text;
alter table stock_movements add column if not exists reference_id uuid;

create index if not exists stock_movements_business_time_idx
  on stock_movements (business_id, occurred_at desc);
create index if not exists stock_movements_ingredient_idx
  on stock_movements (ingredient_id, occurred_at desc);

-- ------------------------------------------------------------
-- purchases (belanja stok tunai / tempo + rekonsiliasi)
-- ------------------------------------------------------------
create table if not exists purchases (
  id                      uuid primary key default gen_random_uuid(),
  business_id             uuid not null references businesses (id) on delete cascade,
  ingredient_id           uuid not null references ingredients (id) on delete restrict,
  qty_purchase            numeric(14,3) not null check (qty_purchase > 0),
  qty_usage_added         numeric(14,3) not null check (qty_usage_added > 0),
  total_cost              numeric(14,2) not null check (total_cost >= 0),
  unit_cost_usage         numeric(14,4) not null default 0 check (unit_cost_usage >= 0),
  payment_type            text not null default 'tunai' check (payment_type in ('tunai', 'tempo')),
  supplier_name           text not null default 'Supplier',
  due_date                date,
  paid_amount             numeric(14,2) not null default 0 check (paid_amount >= 0),
  status                  text not null default 'lunas' check (status in ('lunas', 'belum_lunas')),
  reconciled_negative_qty numeric(14,3) not null default 0,
  price_variance          numeric(14,2) not null default 0,
  occurred_at             timestamptz not null default now(),
  note                    text,
  created_at              timestamptz not null default now()
);

create index if not exists purchases_business_time_idx
  on purchases (business_id, occurred_at desc);

-- ------------------------------------------------------------
-- expenses
-- ------------------------------------------------------------
create table if not exists expenses (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses (id) on delete cascade,
  category      text not null,
  amount        numeric(14,2) not null check (amount >= 0),
  payment_type  text not null default 'tunai' check (payment_type in ('tunai', 'tempo')),
  supplier_name text,
  due_date      date,
  paid_amount   numeric(14,2) not null default 0 check (paid_amount >= 0),
  status        text not null default 'lunas' check (status in ('lunas', 'belum_lunas')),
  occurred_at   timestamptz not null default now(),
  note          text,
  created_at    timestamptz not null default now()
);

alter table expenses add column if not exists payment_type text not null default 'tunai';
alter table expenses add column if not exists supplier_name text;
alter table expenses add column if not exists due_date date;
alter table expenses add column if not exists paid_amount numeric(14,2) not null default 0;
alter table expenses add column if not exists status text not null default 'lunas';

create index if not exists expenses_business_time_idx
  on expenses (business_id, occurred_at desc);

-- ------------------------------------------------------------
-- recurring_expenses (biaya rutin untuk prediksi arus kas)
-- ------------------------------------------------------------
create table if not exists recurring_expenses (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses (id) on delete cascade,
  name         text not null,
  category     text not null,
  amount       numeric(14,2) not null check (amount >= 0),
  frequency    text not null default 'bulanan' check (frequency in ('bulanan', 'mingguan')),
  day_of_month smallint check (day_of_month between 1 and 31),
  day_of_week  smallint check (day_of_week between 0 and 6),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists recurring_expenses_business_idx
  on recurring_expenses (business_id, active);

-- ------------------------------------------------------------
-- owner_transactions (setor modal, prive, beli aset)
-- ------------------------------------------------------------
create table if not exists owner_transactions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  type        text not null check (type in ('setor_modal', 'prive', 'beli_aset')),
  amount      numeric(14,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  note        text,
  created_at  timestamptz not null default now()
);

create index if not exists owner_transactions_business_time_idx
  on owner_transactions (business_id, occurred_at desc);

-- ------------------------------------------------------------
-- stock_verifications (antrean stok minus POS -> nota/opname)
-- ------------------------------------------------------------
create table if not exists stock_verifications (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses (id) on delete cascade,
  ingredient_id       uuid not null references ingredients (id) on delete cascade,
  sale_id             uuid not null references sales (id) on delete cascade,
  shortage_qty        numeric(14,3) not null check (shortage_qty > 0),
  estimated_unit_cost numeric(14,4) not null default 0 check (estimated_unit_cost >= 0),
  occurred_at         timestamptz not null default now(),
  resolved_at         timestamptz,
  resolved_by         text check (resolved_by in ('purchase', 'opname', 'void')),
  resolution_note     text,
  created_at          timestamptz not null default now()
);

create index if not exists stock_verifications_business_idx
  on stock_verifications (business_id, resolved_at);

-- ------------------------------------------------------------
-- journal_entries / journal_lines (SAK EMKM append-only GL)
-- ------------------------------------------------------------
create table if not exists journal_entries (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  source_type text not null check (
    source_type in ('opening', 'sale', 'void', 'purchase', 'payable_settlement', 'expense', 'owner_tx', 'waste', 'opname')
  ),
  source_id   text not null,
  summary     text not null,
  created_at  timestamptz not null default now()
);

create index if not exists journal_entries_business_time_idx
  on journal_entries (business_id, occurred_at desc);

create table if not exists journal_lines (
  id               uuid primary key default gen_random_uuid(),
  journal_entry_id uuid not null references journal_entries (id) on delete cascade,
  account_code     text not null,
  account_name     text not null,
  debit            numeric(14,2) not null default 0 check (debit >= 0),
  credit           numeric(14,2) not null default 0 check (credit >= 0),
  created_at       timestamptz not null default now(),
  check ((debit = 0 and credit > 0) or (credit = 0 and debit > 0))
);

create index if not exists journal_lines_entry_idx
  on journal_lines (journal_entry_id);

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
  foreach t in array array['businesses', 'ingredients', 'menus', 'recurring_expenses'] loop
    execute format(
      'drop trigger if exists %I_touch on %I; create trigger %I_touch before update on %I for each row execute function touch_updated_at();',
      t, t, t, t
    );
  end loop;
end $$;

-- ------------------------------------------------------------
-- HPP view: Moving Weighted Average dengan fallback last_valid_avg_cost
-- ------------------------------------------------------------
create or replace view menu_hpp
with (security_invoker = true) as
select
  m.id                                              as menu_id,
  m.business_id,
  m.name,
  m.selling_price,
  coalesce(round(sum(
    (r.qty_usage * (
      case
        when i.current_stock > 0 and i.avg_unit_cost > 0 then i.avg_unit_cost
        when i.last_valid_avg_cost > 0 then i.last_valid_avg_cost
        else i.purchase_price / i.conversion_factor
      end
    ) / (r.yield_pct / 100)) * (1 + r.waste_pct / 100)
  ), 2), 0)                                         as hpp,
  m.selling_price - coalesce(round(sum(
    (r.qty_usage * (
      case
        when i.current_stock > 0 and i.avg_unit_cost > 0 then i.avg_unit_cost
        when i.last_valid_avg_cost > 0 then i.last_valid_avg_cost
        else i.purchase_price / i.conversion_factor
      end
    ) / (r.yield_pct / 100)) * (1 + r.waste_pct / 100)
  ), 2), 0)                                         as profit,
  case
    when m.selling_price > 0 then round(
      coalesce(sum(
        (r.qty_usage * (
          case
            when i.current_stock > 0 and i.avg_unit_cost > 0 then i.avg_unit_cost
            when i.last_valid_avg_cost > 0 then i.last_valid_avg_cost
            else i.purchase_price / i.conversion_factor
          end
        ) / (r.yield_pct / 100)) * (1 + r.waste_pct / 100)
      ), 0) / m.selling_price * 100, 1)
    else 0
  end                                               as food_cost_pct
from menus m
left join recipes r on r.menu_id = m.id
left join ingredients i on i.id = r.ingredient_id
group by m.id;

-- ------------------------------------------------------------
-- Ringkasan penjualan harian (agregasi per sale_id sebelum diskon/MDR)
-- ------------------------------------------------------------
create or replace view daily_sales
with (security_invoker = true) as
with sale_totals as (
  select
    s.id                                              as sale_id,
    s.business_id,
    (s.occurred_at at time zone 'Asia/Jakarta')::date as day,
    s.discount,
    s.mdr_amount,
    coalesce(sum(si.qty), 0)                          as cups,
    coalesce(sum(si.qty * si.unit_price), 0)          as gross_revenue,
    coalesce(sum(
      case
        when si.cogs_total > 0 then si.cogs_total
        else si.qty * si.unit_hpp
      end
    ), 0)                                             as cogs_total
  from sales s
  join sale_items si on si.sale_id = s.id
  where s.voided_at is null and s.status = 'completed'
  group by s.id, s.business_id, 3, s.discount, s.mdr_amount
)
select
  business_id,
  day,
  count(*)                                            as transactions,
  sum(cups)                                           as cups,
  sum(greatest(0, gross_revenue - discount))          as revenue,
  sum(greatest(0, gross_revenue - discount - mdr_amount)) as net_cash_revenue,
  sum(cogs_total)                                     as hpp
from sale_totals
group by business_id, day;

-- ------------------------------------------------------------
-- Server-only account & workspace sync tables (accessed strictly via service_role)
-- ------------------------------------------------------------
create table if not exists racik_accounts (
  id               text primary key,
  email            text not null unique,
  name             text not null,
  password_hash    text not null,
  business         text not null,
  workspace_key    text not null,
  role             text not null check (role in ('owner', 'cashier')),
  plan             text not null default 'Gratis',
  permissions      jsonb not null default '{}'::jsonb,
  active           boolean not null default true,
  is_primary_owner boolean not null default false,
  password_changed_at timestamptz,
  password_reset_token_hash text,
  password_reset_expires_at timestamptz,
  email_verified_at timestamptz default now(),
  email_verification_code_hash text,
  email_verification_expires_at timestamptz,
  created_at       timestamptz not null default now()
);

alter table racik_accounts
  add column if not exists password_changed_at timestamptz,
  add column if not exists password_reset_token_hash text,
  add column if not exists password_reset_expires_at timestamptz,
  add column if not exists email_verified_at timestamptz default now(),
  add column if not exists email_verification_code_hash text,
  add column if not exists email_verification_expires_at timestamptz;

create index if not exists racik_accounts_workspace_idx
  on racik_accounts (workspace_key);

create table if not exists racik_workspaces (
  workspace_key text primary key,
  snapshot      jsonb not null,
  updated_at    timestamptz not null default now(),
  updated_by    text not null
);

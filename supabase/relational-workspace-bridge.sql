-- Relational storage bridge for Racik's business data.
-- The legacy workspace snapshot table is used only by the one-time backfill.

begin;

alter table public.businesses
  alter column owner_id drop not null,
  add column if not exists workspace_key text,
  add column if not exists racik_metadata jsonb not null default '{}'::jsonb;

update public.businesses
set racik_metadata = '{}'::jsonb
where racik_metadata is null;
alter table public.businesses
  alter column racik_metadata set default '{}'::jsonb,
  alter column racik_metadata set not null;

create unique index if not exists businesses_workspace_key_uidx
  on public.businesses (workspace_key)
  where workspace_key is not null;

alter table public.purchases drop constraint if exists purchases_payment_type_check;
alter table public.purchases add constraint purchases_payment_type_check
  check (payment_type in ('tunai', 'bank', 'tempo'));
alter table public.expenses drop constraint if exists expenses_payment_type_check;
alter table public.expenses add constraint expenses_payment_type_check
  check (payment_type in ('tunai', 'bank', 'tempo'));

alter table public.ingredients
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.menus
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.recipes
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.sales
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.sale_items
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.purchases
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.expenses
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.recurring_expenses
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.owner_transactions
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.stock_movements
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.stock_verifications
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.journal_entries
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;
alter table public.journal_lines
  add column if not exists racik_app_id text,
  add column if not exists racik_payload jsonb;

create unique index if not exists ingredients_racik_app_id_uidx on public.ingredients (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists menus_racik_app_id_uidx on public.menus (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists sales_racik_app_id_uidx on public.sales (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists purchases_racik_app_id_uidx on public.purchases (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists expenses_racik_app_id_uidx on public.expenses (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists recurring_expenses_racik_app_id_uidx on public.recurring_expenses (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists owner_transactions_racik_app_id_uidx on public.owner_transactions (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists stock_movements_racik_app_id_uidx on public.stock_movements (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists stock_verifications_racik_app_id_uidx on public.stock_verifications (business_id, racik_app_id) where racik_app_id is not null;
create unique index if not exists journal_entries_racik_app_id_uidx on public.journal_entries (business_id, racik_app_id) where racik_app_id is not null;

create table if not exists public.racik_recipe_documents (
  business_id uuid not null references public.businesses(id) on delete cascade,
  menu_app_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (business_id, menu_app_id)
);

create table if not exists public.racik_workspace_metadata (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
alter table public.racik_workspace_metadata
  add column if not exists updated_by text not null default '';

create table if not exists public.racik_workspace_rows (
  business_id uuid not null references public.businesses(id) on delete cascade,
  entity_type text not null check (entity_type in ('modifier_group', 'custom_account', 'store_session', 'activity')),
  app_id text not null,
  payload jsonb not null,
  primary key (business_id, entity_type, app_id)
);

alter table public.racik_recipe_documents enable row level security;
alter table public.racik_workspace_metadata enable row level security;
alter table public.racik_workspace_rows enable row level security;

-- This application uses server routes with a server-only Supabase key.
-- Close direct browser access even if the earlier policies.sql was not applied.
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.ingredients enable row level security;
alter table public.menus enable row level security;
alter table public.recipes enable row level security;
alter table public.ingredient_price_history enable row level security;
alter table public.menu_price_history enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.purchases enable row level security;
alter table public.expenses enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.owner_transactions enable row level security;
alter table public.stock_verifications enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.ai_insights enable row level security;
alter table public.ai_messages enable row level security;
alter table public.racik_accounts enable row level security;
alter table public.racik_workspaces enable row level security;

revoke all privileges on table
  public.businesses, public.business_members, public.ingredients, public.menus,
  public.recipes, public.ingredient_price_history, public.menu_price_history,
  public.sales, public.sale_items, public.stock_movements, public.purchases,
  public.expenses, public.recurring_expenses, public.owner_transactions,
  public.stock_verifications, public.journal_entries, public.journal_lines,
  public.ai_insights, public.ai_messages, public.racik_accounts, public.racik_workspaces,
  public.racik_recipe_documents, public.racik_workspace_metadata, public.racik_workspace_rows
from public, anon, authenticated;
grant all privileges on table
  public.businesses, public.business_members, public.ingredients, public.menus,
  public.recipes, public.ingredient_price_history, public.menu_price_history,
  public.sales, public.sale_items, public.stock_movements, public.purchases,
  public.expenses, public.recurring_expenses, public.owner_transactions,
  public.stock_verifications, public.journal_entries, public.journal_lines,
  public.ai_insights, public.ai_messages, public.racik_accounts, public.racik_workspaces,
  public.racik_recipe_documents, public.racik_workspace_metadata, public.racik_workspace_rows
to service_role;
revoke all privileges on table public.menu_hpp, public.daily_sales from public, anon, authenticated;
grant select on public.menu_hpp, public.daily_sales to service_role;

create or replace function public.racik_workspace_has_active_data(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    exists (select 1 from racik_workspace_metadata where business_id = p_business_id)
    or exists (select 1 from businesses where id = p_business_id and coalesce(racik_metadata, '{}'::jsonb) <> '{}'::jsonb)
    or exists (select 1 from racik_recipe_documents where business_id = p_business_id)
    or exists (select 1 from racik_workspace_rows where business_id = p_business_id)
    or exists (select 1 from menus where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from ingredients where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from sales where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from purchases where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from expenses where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from recurring_expenses where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from owner_transactions where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from stock_movements where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from stock_verifications where business_id = p_business_id and racik_app_id is not null)
    or exists (select 1 from journal_entries where business_id = p_business_id and racik_app_id is not null);
$$;

revoke all on function public.racik_workspace_has_active_data(uuid) from public, anon, authenticated;
grant execute on function public.racik_workspace_has_active_data(uuid) to service_role;

create or replace function public.racik_stable_uuid(
  p_workspace_key text,
  p_entity_type text,
  p_app_id text
)
returns uuid
language sql
immutable
strict
as $$
  select (
    substr(md5(lower(trim(p_workspace_key)) || ':' || p_entity_type || ':' || p_app_id), 1, 8) || '-' ||
    substr(md5(lower(trim(p_workspace_key)) || ':' || p_entity_type || ':' || p_app_id), 9, 4) || '-' ||
    substr(md5(lower(trim(p_workspace_key)) || ':' || p_entity_type || ':' || p_app_id), 13, 4) || '-' ||
    substr(md5(lower(trim(p_workspace_key)) || ':' || p_entity_type || ':' || p_app_id), 17, 4) || '-' ||
    substr(md5(lower(trim(p_workspace_key)) || ':' || p_entity_type || ':' || p_app_id), 21, 12)
  )::uuid;
$$;

revoke all on function public.racik_stable_uuid(text, text, text) from public, anon, authenticated;
grant execute on function public.racik_stable_uuid(text, text, text) to service_role;

grant usage on schema public to service_role;
grant select, insert, update, delete on public.businesses to service_role;

create or replace function public.racik_materialize_workspace(
  p_workspace_key text,
  p_snapshot jsonb,
  p_updated_by text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := lower(trim(p_workspace_key));
  v_business uuid;
  v_metadata jsonb;
  v_row jsonb;
  v_item jsonb;
  v_recipe record;
  v_line jsonb;
  v_menu_id uuid;
  v_sale_id uuid;
  v_journal_id uuid;
  v_n integer;
  v_source text;
  v_status text;
  v_payment text;
  v_channel text;
begin
  if v_key = '' or p_snapshot is null or jsonb_typeof(p_snapshot) is distinct from 'object' then
    raise exception 'Invalid workspace data' using errcode = '22023';
  end if;
  v_metadata := coalesce(
    p_snapshot - array['menus','ingredients','recipes','sales','purchases','expenses','recurringExpenses','ownerTransactions','movements','journals','verifications','modifierGroups','customAccounts','storeSessions','activityLog'],
    '{}'::jsonb
  );

  v_business := public.racik_stable_uuid(v_key, 'business', v_key);
  insert into businesses (
    id, owner_id, workspace_key, name, category, city, scale, employees,
    open_hours, sales_model, target_margin, waste_pct, racik_metadata
  ) values (
    v_business, null, v_key,
    coalesce(p_snapshot #>> '{settings,name}', 'Usaha Saya'),
    coalesce(p_snapshot #>> '{settings,category}', 'Usaha makanan'),
    p_snapshot #>> '{settings,city}',
    p_snapshot #>> '{settings,scale}',
    coalesce(nullif(p_snapshot #>> '{settings,employees}', '')::smallint, 0),
    concat_ws('-', p_snapshot #>> '{settings,openHours}', p_snapshot #>> '{settings,closeHours}'),
    p_snapshot #>> '{settings,salesModel}',
    coalesce(nullif(p_snapshot #>> '{settings,targetMargin}', '')::numeric, 60),
    coalesce(nullif(p_snapshot #>> '{settings,wastePct}', '')::numeric, 0),
    v_metadata
  )
  on conflict (workspace_key) where workspace_key is not null do update set
    name = excluded.name,
    category = excluded.category,
    city = excluded.city,
    scale = excluded.scale,
    employees = excluded.employees,
    open_hours = excluded.open_hours,
    sales_model = excluded.sales_model,
    target_margin = excluded.target_margin,
    waste_pct = excluded.waste_pct,
    racik_metadata = excluded.racik_metadata,
    updated_at = now()
  returning id into v_business;

  insert into racik_workspace_metadata (business_id, payload, updated_at, updated_by)
  values (v_business, v_metadata, clock_timestamp(), coalesce(p_updated_by,''))
  on conflict (business_id) do update set
    payload = excluded.payload,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;

  delete from racik_workspace_rows where business_id = v_business;
  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'modifierGroups','[]'::jsonb)) loop
    insert into racik_workspace_rows values (v_business, 'modifier_group', v_row->>'id', v_row);
  end loop;
  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'customAccounts','[]'::jsonb)) loop
    insert into racik_workspace_rows values (v_business, 'custom_account', v_row->>'id', v_row);
  end loop;
  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'storeSessions','[]'::jsonb)) loop
    insert into racik_workspace_rows values (v_business, 'store_session', v_row->>'id', v_row);
  end loop;
  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'activityLog','[]'::jsonb)) loop
    insert into racik_workspace_rows values (v_business, 'activity', v_row->>'id', v_row);
  end loop;

  delete from journal_lines where journal_entry_id in (select id from journal_entries where business_id = v_business and racik_app_id is not null);
  delete from journal_entries where business_id = v_business and racik_app_id is not null;
  delete from stock_verifications where business_id = v_business and racik_app_id is not null;
  delete from stock_movements where business_id = v_business and racik_app_id is not null;
  delete from purchases where business_id = v_business and racik_app_id is not null;
  delete from expenses where business_id = v_business and racik_app_id is not null;
  delete from recurring_expenses where business_id = v_business and racik_app_id is not null;
  delete from owner_transactions where business_id = v_business and racik_app_id is not null;
  delete from sales where business_id = v_business and racik_app_id is not null;
  delete from recipes where racik_app_id is not null and menu_id in (select id from menus where business_id = v_business and racik_app_id is not null);
  delete from menus where business_id = v_business and racik_app_id is not null;
  delete from ingredients where business_id = v_business and racik_app_id is not null;
  delete from racik_recipe_documents where business_id = v_business;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'ingredients','[]'::jsonb)) loop
    insert into ingredients (id,business_id,name,purchase_unit,usage_unit,conversion_factor,purchase_price,current_stock,min_stock,daily_usage,lead_time_days,safety_stock,avg_unit_cost,last_valid_avg_cost,inventory_value,needs_verification,racik_app_id,racik_payload)
    values (public.racik_stable_uuid(v_key,'ingredient',v_row->>'id'),v_business,coalesce(v_row->>'name','Bahan'),coalesce(v_row->>'purchaseUnit','pcs'),coalesce(v_row->>'usageUnit','pcs'),coalesce(nullif(v_row->>'conversionFactor','')::numeric,1),coalesce(nullif(v_row->>'purchasePrice','')::numeric,0),coalesce(nullif(v_row->>'currentStock','')::numeric,0),coalesce(nullif(v_row->>'minStock','')::numeric,0),coalesce(nullif(v_row->>'dailyUsage','')::numeric,0),coalesce(nullif(v_row->>'leadTimeDays','')::smallint,0),coalesce(nullif(v_row->>'safetyStock','')::numeric,0),coalesce(nullif(v_row->>'avgUnitCost','')::numeric,0),coalesce(nullif(v_row->>'lastValidAvgCost','')::numeric,0),coalesce(nullif(v_row->>'inventoryValue','')::numeric,0),coalesce((v_row->>'needsVerification')::boolean,false),v_row->>'id',v_row)
    on conflict (id) do update set
      business_id=excluded.business_id,name=excluded.name,purchase_unit=excluded.purchase_unit,
      usage_unit=excluded.usage_unit,conversion_factor=excluded.conversion_factor,
      purchase_price=excluded.purchase_price,current_stock=excluded.current_stock,
      min_stock=excluded.min_stock,daily_usage=excluded.daily_usage,
      lead_time_days=excluded.lead_time_days,safety_stock=excluded.safety_stock,
      avg_unit_cost=excluded.avg_unit_cost,last_valid_avg_cost=excluded.last_valid_avg_cost,
      inventory_value=excluded.inventory_value,needs_verification=excluded.needs_verification,
      racik_app_id=excluded.racik_app_id,racik_payload=excluded.racik_payload;
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'menus','[]'::jsonb)) loop
    v_status := case v_row->>'status' when 'Nonaktif' then 'arsip' when 'draf' then 'draf' else 'aktif' end;
    insert into menus (id,business_id,name,category,selling_price,hpp_cached,hpp_calculated_at,status,channels,target_margin,racik_app_id,racik_payload)
    values (public.racik_stable_uuid(v_key,'menu',v_row->>'id'),v_business,coalesce(v_row->>'name','Menu'),coalesce(v_row->>'category','Lainnya'),coalesce(nullif(v_row->>'price','')::numeric,0),coalesce(nullif(v_row->>'hpp','')::numeric,0),nullif(v_row->>'hppCalculatedAt','')::timestamptz,v_status::menu_status,coalesce(array(select jsonb_array_elements_text(v_row->'channels')),array['dine-in','takeaway']),nullif(v_row->>'targetMargin','')::numeric,v_row->>'id',v_row)
    on conflict (id) do update set
      business_id=excluded.business_id,name=excluded.name,category=excluded.category,
      selling_price=excluded.selling_price,hpp_cached=excluded.hpp_cached,
      hpp_calculated_at=excluded.hpp_calculated_at,status=excluded.status,
      channels=excluded.channels,target_margin=excluded.target_margin,
      racik_app_id=excluded.racik_app_id,racik_payload=excluded.racik_payload;
  end loop;

  -- Keep foreign keys for historical records whose menu or ingredient was
  -- removed from the current workspace. Tombstones have no Racik app ID, so
  -- they stay out of the reconstructed app snapshot.
  for v_recipe in
    select distinct refs.app_id
    from (
      select key as app_id from jsonb_each(coalesce(p_snapshot->'recipes','{}'::jsonb))
      union all
      select item->>'menuId' as app_id
      from jsonb_array_elements(coalesce(p_snapshot->'sales','[]'::jsonb)) sale
      cross join lateral jsonb_array_elements(coalesce(sale->'items','[]'::jsonb)) item
    ) refs
    where refs.app_id is not null
      and not exists (
        select 1 from menus m
        where m.business_id = v_business
          and m.id = public.racik_stable_uuid(v_key,'menu',refs.app_id)
      )
  loop
    insert into menus (id,business_id,name,category,selling_price,hpp_cached,status,racik_payload)
    values (
      public.racik_stable_uuid(v_key,'menu',v_recipe.app_id),v_business,
      'Riwayat menu [' || left(v_recipe.app_id,80) || ']','Arsip',0,0,'arsip'::public.menu_status,null
    ) on conflict (id) do nothing;
  end loop;

  for v_recipe in
    select distinct refs.app_id
    from (
      select line->>'ingredientId' as app_id
      from jsonb_each(coalesce(p_snapshot->'recipes','{}'::jsonb)) recipe
      cross join lateral jsonb_array_elements(coalesce(recipe.value->'lines','[]'::jsonb)) line
      union all
      select purchase->>'ingredientId' as app_id
      from jsonb_array_elements(coalesce(p_snapshot->'purchases','[]'::jsonb)) purchase
      union all
      select movement->>'ingredientId' as app_id
      from jsonb_array_elements(coalesce(p_snapshot->'movements','[]'::jsonb)) movement
      union all
      select verification->>'ingredientId' as app_id
      from jsonb_array_elements(coalesce(p_snapshot->'verifications','[]'::jsonb)) verification
    ) refs
    where refs.app_id is not null
      and not exists (
        select 1 from ingredients i
        where i.business_id = v_business
          and i.id = public.racik_stable_uuid(v_key,'ingredient',refs.app_id)
      )
  loop
    insert into ingredients (
      id,business_id,name,purchase_unit,usage_unit,conversion_factor,purchase_price,
      current_stock,min_stock,daily_usage,lead_time_days,safety_stock,avg_unit_cost,
      last_valid_avg_cost,inventory_value,needs_verification
    ) values (
      public.racik_stable_uuid(v_key,'ingredient',v_recipe.app_id),v_business,
      'Riwayat bahan [' || left(v_recipe.app_id,80) || ']','unit','unit',1,0,
      0,0,0,0,0,0,0,0,false
    ) on conflict (id) do nothing;
  end loop;

  for v_recipe in select key, value from jsonb_each(coalesce(p_snapshot->'recipes','{}'::jsonb)) loop
    insert into racik_recipe_documents (business_id,menu_app_id,payload)
    values (v_business,v_recipe.key,v_recipe.value);
    for v_line in select value from jsonb_array_elements(coalesce(v_recipe.value->'lines','[]'::jsonb)) loop
      insert into recipes (menu_id,ingredient_id,qty_usage,yield_pct,waste_pct,racik_app_id,racik_payload)
      values (public.racik_stable_uuid(v_key,'menu',v_recipe.key),public.racik_stable_uuid(v_key,'ingredient',v_line->>'ingredientId'),greatest(0.001,coalesce(nullif(v_line->>'qty','')::numeric,0.001)),coalesce(nullif(v_recipe.value->>'yieldPct','')::numeric,100),coalesce(nullif(v_recipe.value->>'wastePct','')::numeric,0),v_recipe.key||':'||(v_line->>'ingredientId'),v_line);
    end loop;
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'sales','[]'::jsonb)) loop
    v_sale_id := public.racik_stable_uuid(v_key,'sale',v_row->>'id');
    v_payment := case v_row->>'paymentMethod' when 'Tunai' then 'tunai' when 'Kartu' then 'kartu' when 'Transfer' then 'transfer' when 'QRIS' then 'qris' else 'tunai' end;
    v_channel := case v_row->>'channel' when 'Dine in' then 'dine-in' when 'Take away' then 'takeaway' when 'Ojol' then 'delivery' else 'online' end;
    insert into sales (id,business_id,occurred_at,channel,payment_method,discount,mdr_pct,mdr_amount,total,status,negative_stock_triggered,note,idempotency_key,voided_at,racik_app_id,racik_payload)
    values (v_sale_id,v_business,coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_channel::sales_channel,v_payment::payment_method,coalesce(nullif(v_row->>'discount','')::numeric,0),coalesce(nullif(v_row->>'mdrPct','')::numeric,0),coalesce(nullif(v_row->>'mdrAmount','')::numeric,0),coalesce(nullif(v_row->>'total','')::numeric,0),case when v_row->>'status'='voided' then 'voided' else 'completed' end,coalesce((v_row->>'negativeStockTriggered')::boolean,false),v_row->>'note',v_row->>'idempotencyKey',nullif(v_row->>'voidedAt','')::timestamptz,v_row->>'id',v_row)
    on conflict (id) do update set
      business_id=excluded.business_id,occurred_at=excluded.occurred_at,
      channel=excluded.channel,payment_method=excluded.payment_method,
      discount=excluded.discount,mdr_pct=excluded.mdr_pct,mdr_amount=excluded.mdr_amount,
      total=excluded.total,status=excluded.status,
      negative_stock_triggered=excluded.negative_stock_triggered,note=excluded.note,
      idempotency_key=excluded.idempotency_key,voided_at=excluded.voided_at,
      racik_app_id=excluded.racik_app_id,racik_payload=excluded.racik_payload;
    for v_item in select value from jsonb_array_elements(coalesce(v_row->'items','[]'::jsonb)) loop
      insert into sale_items (id,sale_id,menu_id,qty,unit_price,unit_hpp,cogs_total,note,racik_app_id,racik_payload)
      values (public.racik_stable_uuid(v_key,'sale_item',v_item->>'id'),v_sale_id,public.racik_stable_uuid(v_key,'menu',v_item->>'menuId'),greatest(1,coalesce(nullif(v_item->>'qty','')::integer,1)),coalesce(nullif(v_item->>'unitPrice','')::numeric,0),coalesce(nullif(v_item->>'unitHpp','')::numeric,0),coalesce(nullif(v_item->>'cogsTotal','')::numeric,0),v_item->>'note',v_item->>'id',v_item);
    end loop;
  end loop;

  for v_recipe in
    select distinct verification->>'saleId' as app_id
    from jsonb_array_elements(coalesce(p_snapshot->'verifications','[]'::jsonb)) verification
    where verification->>'saleId' is not null
      and not exists (
        select 1 from sales s
        where s.business_id = v_business
          and s.id = public.racik_stable_uuid(v_key,'sale',verification->>'saleId')
      )
  loop
    insert into sales (id,business_id,channel,payment_method,total,status,racik_payload)
    values (
      public.racik_stable_uuid(v_key,'sale',v_recipe.app_id),v_business,
      'online'::public.sales_channel,'tunai'::public.payment_method,0,'voided',null
    ) on conflict (id) do nothing;
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'purchases','[]'::jsonb)) loop
    insert into purchases (id,business_id,ingredient_id,qty_purchase,qty_usage_added,total_cost,unit_cost_usage,payment_type,supplier_name,due_date,paid_amount,status,reconciled_negative_qty,price_variance,occurred_at,note,racik_app_id,racik_payload)
    values (public.racik_stable_uuid(v_key,'purchase',v_row->>'id'),v_business,public.racik_stable_uuid(v_key,'ingredient',v_row->>'ingredientId'),greatest(0.001,coalesce(nullif(v_row->>'qtyPurchase','')::numeric,0.001)),greatest(0.001,coalesce(nullif(v_row->>'qtyUsageAdded','')::numeric,0.001)),coalesce(nullif(v_row->>'totalCost','')::numeric,0),coalesce(nullif(v_row->>'unitCostUsage','')::numeric,0),case when v_row->>'paymentType'='tempo' then 'tempo' when v_row->>'paymentType'='bank' then 'bank' else 'tunai' end,coalesce(v_row->>'supplierName','Supplier'),nullif(v_row->>'dueDate','')::date,coalesce(nullif(v_row->>'paidAmount','')::numeric,0),case when v_row->>'status'='belum_lunas' then 'belum_lunas' else 'lunas' end,coalesce(nullif(v_row->>'reconciledNegativeQty','')::numeric,0),coalesce(nullif(v_row->>'priceVariance','')::numeric,0),coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_row->>'note',v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'expenses','[]'::jsonb)) loop
    insert into expenses (business_id,category,amount,payment_type,supplier_name,due_date,paid_amount,status,occurred_at,note,racik_app_id,racik_payload)
    values (v_business,coalesce(v_row->>'category','Lainnya'),coalesce(nullif(v_row->>'amount','')::numeric,0),case when v_row->>'paymentType'='tempo' then 'tempo' when v_row->>'paymentType'='bank' then 'bank' else 'tunai' end,v_row->>'supplierName',nullif(v_row->>'dueDate','')::date,coalesce(nullif(v_row->>'paidAmount','')::numeric,0),case when v_row->>'status'='belum_lunas' then 'belum_lunas' else 'lunas' end,coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_row->>'note',v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'recurringExpenses','[]'::jsonb)) loop
    insert into recurring_expenses (business_id,name,category,amount,frequency,day_of_month,day_of_week,active,racik_app_id,racik_payload)
    values (v_business,coalesce(v_row->>'name','Biaya rutin'),coalesce(v_row->>'category','Lainnya'),coalesce(nullif(v_row->>'amount','')::numeric,0),case when v_row->>'frequency'='mingguan' then 'mingguan' else 'bulanan' end,nullif(v_row->>'dayOfMonth','')::smallint,nullif(v_row->>'dayOfWeek','')::smallint,coalesce((v_row->>'active')::boolean,true),v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'ownerTransactions','[]'::jsonb)) loop
    insert into owner_transactions (business_id,type,amount,occurred_at,note,racik_app_id,racik_payload)
    values (v_business,case when v_row->>'type' in ('setor_modal','prive','beli_aset') then v_row->>'type' else 'prive' end, greatest(0.01,coalesce(nullif(v_row->>'amount','')::numeric,0.01)),coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_row->>'note',v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'movements','[]'::jsonb)) loop
    insert into stock_movements (business_id,ingredient_id,type,qty,unit_cost,total_value,balance_after,avg_cost_after,price_variance,reference_type,reference_id,occurred_at,note,racik_app_id,racik_payload)
    values (v_business,public.racik_stable_uuid(v_key,'ingredient',v_row->>'ingredientId'),(v_row->>'type')::public.stock_movement_type,coalesce(nullif(v_row->>'qty','')::numeric,0),coalesce(nullif(v_row->>'unitCost','')::numeric,0),coalesce(nullif(v_row->>'totalValue','')::numeric,0),coalesce(nullif(v_row->>'balanceAfter','')::numeric,0),coalesce(nullif(v_row->>'avgCostAfter','')::numeric,0),coalesce(nullif(v_row->>'priceVariance','')::numeric,0),v_row->>'referenceType',case when (v_row->>'referenceId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (v_row->>'referenceId')::uuid else null end,coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_row->>'note',v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'verifications','[]'::jsonb)) loop
    insert into stock_verifications (business_id,ingredient_id,sale_id,shortage_qty,estimated_unit_cost,occurred_at,resolved_at,resolved_by,resolution_note,racik_app_id,racik_payload)
    values (v_business,public.racik_stable_uuid(v_key,'ingredient',v_row->>'ingredientId'),public.racik_stable_uuid(v_key,'sale',v_row->>'saleId'),greatest(0.001,coalesce(nullif(v_row->>'shortageQty','')::numeric,0.001)),coalesce(nullif(v_row->>'estimatedUnitCost','')::numeric,0),coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),nullif(v_row->>'resolvedAt','')::timestamptz,case when v_row->>'resolvedBy' in ('purchase','opname','void') then v_row->>'resolvedBy' else null end,v_row->>'resolutionNote',v_row->>'id',v_row);
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_snapshot->'journals','[]'::jsonb)) loop
    v_journal_id := public.racik_stable_uuid(v_key,'journal',v_row->>'id');
    v_source := case when v_row->>'sourceType' in ('opening','sale','void','purchase','payable_settlement','expense','owner_tx','waste','opname') then v_row->>'sourceType' else 'opening' end;
    insert into journal_entries (id,business_id,occurred_at,source_type,source_id,summary,racik_app_id,racik_payload)
    values (v_journal_id,v_business,coalesce(nullif(v_row->>'occurredAt','')::timestamptz,now()),v_source,v_row->>'sourceId',coalesce(v_row->>'summary','Jurnal'),v_row->>'id',v_row);
    v_n := 0;
    for v_line in select value from jsonb_array_elements(coalesce(v_row->'lines','[]'::jsonb)) loop
      v_n := v_n + 1;
      insert into journal_lines (journal_entry_id,account_code,account_name,debit,credit,racik_app_id,racik_payload)
      values (v_journal_id,v_line->>'accountCode',coalesce(v_line->>'accountName','Akun'),coalesce(nullif(v_line->>'debit','')::numeric,0),coalesce(nullif(v_line->>'credit','')::numeric,0),v_n::text,v_line);
    end loop;
  end loop;

  return v_business;
end;
$$;

revoke all on function public.racik_materialize_workspace(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.racik_materialize_workspace(text, jsonb, text) to service_role;

grant select, insert, update, delete on
  public.ingredients, public.menus, public.recipes, public.sales, public.sale_items,
  public.purchases, public.expenses, public.recurring_expenses, public.owner_transactions,
  public.stock_movements, public.stock_verifications, public.journal_entries, public.journal_lines,
  public.racik_workspaces
to service_role;

drop trigger if exists racik_workspace_materialize on public.racik_workspaces;
drop function if exists public.racik_materialize_workspace_trigger();

create or replace function public.racik_backfill_workspace_rows()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select legacy.workspace_key, legacy.snapshot, legacy.updated_by
    from racik_workspaces as legacy
    where not exists (
      select 1 from businesses as current_business
      where current_business.workspace_key = lower(trim(legacy.workspace_key))
        and public.racik_workspace_has_active_data(current_business.id)
    )
    order by legacy.workspace_key
  loop
    perform public.racik_materialize_workspace(v_row.workspace_key, v_row.snapshot, v_row.updated_by);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.racik_backfill_workspace_rows() from public, anon, authenticated;
grant execute on function public.racik_backfill_workspace_rows() to service_role;

create or replace function public.racik_read_workspace(p_workspace_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_business_id uuid;
  v_metadata jsonb;
  v_snapshot jsonb;
  v_updated_at timestamptz;
  v_updated_by text;
  v_has_data boolean;
begin
  select id, racik_metadata into v_business_id, v_metadata
  from businesses
  where workspace_key = lower(trim(p_workspace_key));
  if v_business_id is null then return null; end if;

  select updated_at, updated_by into v_updated_at, v_updated_by
  from racik_workspace_metadata where business_id = v_business_id;
  v_has_data := public.racik_workspace_has_active_data(v_business_id);

  v_snapshot := coalesce(v_metadata, '{}'::jsonb) || jsonb_build_object(
    'menus', coalesce((select jsonb_agg(racik_payload) from menus where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'ingredients', coalesce((select jsonb_agg(racik_payload) from ingredients where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'recipes', coalesce((select jsonb_object_agg(menu_app_id,payload) from racik_recipe_documents where business_id=v_business_id), '{}'::jsonb),
    'sales', coalesce((select jsonb_agg(racik_payload) from sales where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'purchases', coalesce((select jsonb_agg(racik_payload) from purchases where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(racik_payload) from expenses where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'recurringExpenses', coalesce((select jsonb_agg(racik_payload) from recurring_expenses where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'ownerTransactions', coalesce((select jsonb_agg(racik_payload) from owner_transactions where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'movements', coalesce((select jsonb_agg(racik_payload) from stock_movements where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'verifications', coalesce((select jsonb_agg(racik_payload) from stock_verifications where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'journals', coalesce((select jsonb_agg(racik_payload) from journal_entries where business_id=v_business_id and racik_app_id is not null), '[]'::jsonb),
    'modifierGroups', coalesce((select jsonb_agg(payload) from racik_workspace_rows where business_id=v_business_id and entity_type='modifier_group'), '[]'::jsonb),
    'customAccounts', coalesce((select jsonb_agg(payload) from racik_workspace_rows where business_id=v_business_id and entity_type='custom_account'), '[]'::jsonb),
    'storeSessions', coalesce((select jsonb_agg(payload) from racik_workspace_rows where business_id=v_business_id and entity_type='store_session'), '[]'::jsonb),
    'activityLog', coalesce((select jsonb_agg(payload) from racik_workspace_rows where business_id=v_business_id and entity_type='activity'), '[]'::jsonb)
  );
  return jsonb_build_object('workspace',v_snapshot,'updatedAt',v_updated_at,'updatedBy',v_updated_by,'hasData',v_has_data);
end;
$$;

revoke all on function public.racik_read_workspace(text) from public, anon, authenticated;
grant execute on function public.racik_read_workspace(text) to service_role;

create or replace function public.racik_merge_workspace_delta(
  p_workspace jsonb,
  p_delta jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_workspace jsonb := p_workspace;
  v_collection record;
  v_change jsonb;
  v_current jsonb;
  v_merged jsonb;
  v_recipes jsonb;
  v_recipe_id text;
  v_allowed text[] := array[
    'menus','ingredients','sales','purchases','expenses','recurringExpenses',
    'ownerTransactions','movements','journals','verifications','modifierGroups',
    'customAccounts','storeSessions','activityLog'
  ];
begin
  if p_workspace is null or jsonb_typeof(p_workspace) is distinct from 'object'
    or p_delta is null or jsonb_typeof(p_delta) is distinct from 'object' then
    raise exception 'Invalid workspace delta' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_delta) as k(key)
    where key not in ('collections','recipes','settings','businessContext')
  ) then
    raise exception 'Unknown workspace delta field' using errcode = '22023';
  end if;

  if p_delta ? 'collections' then
    if jsonb_typeof(p_delta->'collections') <> 'object' then
      raise exception 'Invalid collection changes' using errcode = '22023';
    end if;
    for v_collection in select key, value from jsonb_each(p_delta->'collections') loop
      if not (v_collection.key = any(v_allowed)) or jsonb_typeof(v_collection.value) <> 'object' then
        raise exception 'Unknown collection change' using errcode = '22023';
      end if;
      if exists (
        select 1 from jsonb_object_keys(v_collection.value) as k(key)
        where key not in ('upsert','deleteIds')
      ) or not (v_collection.value ? 'upsert')
        or not (v_collection.value ? 'deleteIds')
        or jsonb_typeof(v_collection.value->'upsert') <> 'array'
        or jsonb_typeof(v_collection.value->'deleteIds') <> 'array' then
        raise exception 'Invalid collection patch' using errcode = '22023';
      end if;
      if exists (
        select 1 from jsonb_array_elements(v_collection.value->'upsert') as u(value)
        where jsonb_typeof(value) <> 'object' or value->>'id' is null
      ) then
        raise exception 'Every changed record needs an ID' using errcode = '22023';
      end if;
      if exists (
        select 1 from jsonb_array_elements(v_collection.value->'deleteIds') as d(value)
        where jsonb_typeof(value) <> 'string' or length(value #>> '{}') > 160
      ) then
        raise exception 'Invalid deleted record ID' using errcode = '22023';
      end if;
      v_current := coalesce(v_workspace->v_collection.key, '[]'::jsonb);
      select coalesce(jsonb_agg(old_row.value), '[]'::jsonb) into v_merged
      from jsonb_array_elements(v_current) as old_row(value)
      where not exists (
        select 1 from jsonb_array_elements_text(v_collection.value->'deleteIds') as deleted(id)
        where deleted.id = old_row.value->>'id'
      )
      and not exists (
        select 1 from jsonb_array_elements(v_collection.value->'upsert') as changed(value)
        where changed.value->>'id' = old_row.value->>'id'
      );
      -- Parentheses are required: PostgreSQL treats `||` and `->` at the
      -- same precedence and evaluates them left-to-right.
      v_merged := v_merged || (v_collection.value->'upsert');
      v_workspace := jsonb_set(v_workspace, array[v_collection.key], v_merged, true);
    end loop;
  end if;

  if p_delta ? 'recipes' then
    if jsonb_typeof(p_delta->'recipes') <> 'object'
      or exists (
        select 1 from jsonb_object_keys(p_delta->'recipes') as k(key)
        where key not in ('upsert','deleteIds')
      )
      or not (p_delta->'recipes' ? 'upsert')
      or not (p_delta->'recipes' ? 'deleteIds')
      or jsonb_typeof(p_delta->'recipes'->'upsert') <> 'object'
      or jsonb_typeof(p_delta->'recipes'->'deleteIds') <> 'array' then
      raise exception 'Invalid recipe changes' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_delta->'recipes'->'deleteIds') as d(value)
      where jsonb_typeof(value) <> 'string' or length(value #>> '{}') > 160
    ) then
      raise exception 'Invalid deleted recipe ID' using errcode = '22023';
    end if;
    v_recipes := coalesce(v_workspace->'recipes', '{}'::jsonb);
    for v_recipe_id in select jsonb_array_elements_text(p_delta->'recipes'->'deleteIds') loop
      v_recipes := v_recipes - v_recipe_id;
    end loop;
    v_recipes := v_recipes || (p_delta->'recipes'->'upsert');
    v_workspace := jsonb_set(v_workspace, '{recipes}', v_recipes, true);
  end if;

  if p_delta ? 'settings' then
    if jsonb_typeof(p_delta->'settings') <> 'object' then
      raise exception 'Invalid workspace settings' using errcode = '22023';
    end if;
    v_workspace := jsonb_set(v_workspace, '{settings}', p_delta->'settings', true);
  end if;
  if p_delta ? 'businessContext' then
    v_workspace := jsonb_set(v_workspace, '{businessContext}', p_delta->'businessContext', true);
  end if;
  return v_workspace;
end;
$$;

revoke all on function public.racik_merge_workspace_delta(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.racik_merge_workspace_delta(jsonb, jsonb) to service_role;

create or replace function public.racik_apply_workspace_delta(
  p_workspace_key text,
  p_delta jsonb,
  p_expected_updated_at timestamptz,
  p_updated_by text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := lower(trim(p_workspace_key));
  v_business uuid;
  v_current_updated_at timestamptz;
  v_read jsonb;
  v_workspace jsonb;
  v_updated_at timestamptz;
  v_updated_by text;
begin
  if v_key = '' or p_delta is null or jsonb_typeof(p_delta) is distinct from 'object' then
    raise exception 'Invalid workspace delta' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key, 0));

  select id into v_business
  from businesses
  where workspace_key = v_key
  for update;

  if v_business is null then
    if p_expected_updated_at is not null then
      raise exception 'Workspace version conflict' using errcode = '40001';
    end if;
    if not (p_delta ? 'settings') then
      raise exception 'Initial workspace changes must include settings' using errcode = '22023';
    end if;
    v_workspace := jsonb_build_object(
      'settings', p_delta->'settings', 'businessContext', null,
      'menus', '[]'::jsonb, 'ingredients', '[]'::jsonb, 'recipes', '{}'::jsonb,
      'sales', '[]'::jsonb, 'purchases', '[]'::jsonb, 'expenses', '[]'::jsonb,
      'recurringExpenses', '[]'::jsonb, 'ownerTransactions', '[]'::jsonb,
      'movements', '[]'::jsonb, 'journals', '[]'::jsonb, 'verifications', '[]'::jsonb,
      'modifierGroups', '[]'::jsonb, 'customAccounts', '[]'::jsonb,
      'storeSessions', '[]'::jsonb, 'activityLog', '[]'::jsonb,
      'offlineQueue', '[]'::jsonb, 'lastSyncedAt', null, 'demo', false
    );
  else
    select updated_at into v_current_updated_at
    from racik_workspace_metadata
    where business_id = v_business
    for update;
    if v_current_updated_at is null then
      if p_expected_updated_at is not null then
        raise exception 'Workspace version conflict' using errcode = '40001';
      end if;
    elsif p_expected_updated_at is null
      or v_current_updated_at is distinct from p_expected_updated_at then
      raise exception 'Workspace version conflict' using errcode = '40001';
    end if;
    v_read := public.racik_read_workspace(v_key);
    v_workspace := v_read->'workspace';
  end if;

  v_workspace := public.racik_merge_workspace_delta(v_workspace, p_delta);
  perform public.racik_materialize_workspace(v_key, v_workspace, p_updated_by);

  select updated_at, updated_by into v_updated_at, v_updated_by
  from racik_workspace_metadata
  where business_id = public.racik_stable_uuid(v_key, 'business', v_key);
  return jsonb_build_object('updatedAt', v_updated_at, 'updatedBy', v_updated_by);
end;
$$;

revoke all on function public.racik_apply_workspace_delta(text, jsonb, timestamptz, text) from public, anon, authenticated;
grant execute on function public.racik_apply_workspace_delta(text, jsonb, timestamptz, text) to service_role;

commit;

notify pgrst, 'reload schema';

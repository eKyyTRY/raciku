-- ============================================================
-- Racik · RLS policies
-- Aturan: setiap baris hanya terlihat oleh anggota business_id-nya.
-- Owner: akses penuh. Staff: baca menu/stok + tulis transaksi.
-- Append-only: stock_movements, journal_entries, journal_lines hanya SELECT + INSERT.
-- ============================================================

alter table businesses               enable row level security;
alter table business_members         enable row level security;
alter table ingredients              enable row level security;
alter table menus                    enable row level security;
alter table recipes                  enable row level security;
alter table ingredient_price_history enable row level security;
alter table menu_price_history       enable row level security;
alter table sales                    enable row level security;
alter table sale_items               enable row level security;
alter table stock_movements          enable row level security;
alter table purchases                enable row level security;
alter table expenses                 enable row level security;
alter table recurring_expenses       enable row level security;
alter table owner_transactions       enable row level security;
alter table stock_verifications      enable row level security;
alter table journal_entries          enable row level security;
alter table journal_lines            enable row level security;
alter table ai_insights              enable row level security;
alter table ai_messages              enable row level security;

-- ------------------------------------------------------------
-- Helper (security definer agar tidak rekursi saat membaca members)
-- ------------------------------------------------------------
create or replace function is_member(b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from business_members
    where business_id = b and user_id = (select auth.uid())
  );
$$;

create or replace function is_owner(b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from business_members
    where business_id = b and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

-- dipakai saat bootstrap: owner_id sudah tercatat sebelum membership dibuat
create or replace function owns_business(b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from businesses
    where id = b and owner_id = (select auth.uid())
  );
$$;

-- business_id untuk tabel anak
create or replace function menu_business(m uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select business_id from menus where id = m;
$$;

create or replace function sale_business(s uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select business_id from sales where id = s;
$$;

create or replace function journal_business(j uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select business_id from journal_entries where id = j;
$$;

-- ------------------------------------------------------------
-- businesses
-- ------------------------------------------------------------
drop policy if exists businesses_select on businesses;
create policy businesses_select on businesses
  for select using (owner_id = (select auth.uid()) or is_member(id));

drop policy if exists businesses_insert on businesses;
create policy businesses_insert on businesses
  for insert with check (owner_id = (select auth.uid()));

drop policy if exists businesses_update on businesses;
create policy businesses_update on businesses
  for update using (is_owner(id)) with check (is_owner(id));

drop policy if exists businesses_delete on businesses;
create policy businesses_delete on businesses
  for delete using (is_owner(id));

-- ------------------------------------------------------------
-- business_members
-- ------------------------------------------------------------
drop policy if exists members_select on business_members;
create policy members_select on business_members
  for select using (user_id = (select auth.uid()) or is_owner(business_id));

drop policy if exists members_insert on business_members;
create policy members_insert on business_members
  for insert with check (
    is_owner(business_id)
    or (user_id = (select auth.uid()) and role = 'owner' and owns_business(business_id))
  );

drop policy if exists members_update on business_members;
create policy members_update on business_members
  for update using (is_owner(business_id)) with check (is_owner(business_id));

drop policy if exists members_delete on business_members;
create policy members_delete on business_members
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- ingredients
-- ------------------------------------------------------------
drop policy if exists ingredients_select on ingredients;
create policy ingredients_select on ingredients
  for select using (is_member(business_id));

drop policy if exists ingredients_write on ingredients;
create policy ingredients_write on ingredients
  for insert with check (is_member(business_id));

drop policy if exists ingredients_update on ingredients;
create policy ingredients_update on ingredients
  for update using (is_member(business_id)) with check (is_member(business_id));

drop policy if exists ingredients_delete on ingredients;
create policy ingredients_delete on ingredients
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- menus
-- ------------------------------------------------------------
drop policy if exists menus_select on menus;
create policy menus_select on menus
  for select using (is_member(business_id));

drop policy if exists menus_insert on menus;
create policy menus_insert on menus
  for insert with check (is_owner(business_id));

drop policy if exists menus_update on menus;
create policy menus_update on menus
  for update using (is_owner(business_id)) with check (is_owner(business_id));

drop policy if exists menus_delete on menus;
create policy menus_delete on menus
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- recipes (business diturunkan dari menu)
-- ------------------------------------------------------------
drop policy if exists recipes_select on recipes;
create policy recipes_select on recipes
  for select using (is_member(menu_business(menu_id)));

drop policy if exists recipes_insert on recipes;
create policy recipes_insert on recipes
  for insert with check (is_owner(menu_business(menu_id)));

drop policy if exists recipes_update on recipes;
create policy recipes_update on recipes
  for update using (is_owner(menu_business(menu_id)))
  with check (is_owner(menu_business(menu_id)));

drop policy if exists recipes_delete on recipes;
create policy recipes_delete on recipes
  for delete using (is_owner(menu_business(menu_id)));

-- ------------------------------------------------------------
-- riwayat harga (append-only)
-- ------------------------------------------------------------
drop policy if exists ingredient_price_select on ingredient_price_history;
create policy ingredient_price_select on ingredient_price_history
  for select using (is_member(business_id));

drop policy if exists ingredient_price_insert on ingredient_price_history;
create policy ingredient_price_insert on ingredient_price_history
  for insert with check (is_member(business_id));

drop policy if exists menu_price_select on menu_price_history;
create policy menu_price_select on menu_price_history
  for select using (is_member(business_id));

drop policy if exists menu_price_insert on menu_price_history;
create policy menu_price_insert on menu_price_history
  for insert with check (is_member(business_id));

-- ------------------------------------------------------------
-- sales / sale_items
-- ------------------------------------------------------------
drop policy if exists sales_select on sales;
create policy sales_select on sales
  for select using (is_member(business_id));

drop policy if exists sales_insert on sales;
create policy sales_insert on sales
  for insert with check (is_member(business_id));

drop policy if exists sales_update on sales;
create policy sales_update on sales
  for update using (is_member(business_id)) with check (is_member(business_id));

drop policy if exists sales_delete on sales;
create policy sales_delete on sales
  for delete using (is_owner(business_id));

drop policy if exists sale_items_select on sale_items;
create policy sale_items_select on sale_items
  for select using (is_member(sale_business(sale_id)));

drop policy if exists sale_items_insert on sale_items;
create policy sale_items_insert on sale_items
  for insert with check (is_member(sale_business(sale_id)));

drop policy if exists sale_items_delete on sale_items;
create policy sale_items_delete on sale_items
  for delete using (is_owner(sale_business(sale_id)));

-- ------------------------------------------------------------
-- stock_movements (append-only: tanpa policy update/delete)
-- ------------------------------------------------------------
drop policy if exists stock_movements_select on stock_movements;
create policy stock_movements_select on stock_movements
  for select using (is_member(business_id));

drop policy if exists stock_movements_insert on stock_movements;
create policy stock_movements_insert on stock_movements
  for insert with check (is_member(business_id));

-- ------------------------------------------------------------
-- purchases
-- ------------------------------------------------------------
drop policy if exists purchases_select on purchases;
create policy purchases_select on purchases
  for select using (is_member(business_id));

drop policy if exists purchases_insert on purchases;
create policy purchases_insert on purchases
  for insert with check (is_member(business_id));

drop policy if exists purchases_update on purchases;
create policy purchases_update on purchases
  for update using (is_member(business_id)) with check (is_member(business_id));

drop policy if exists purchases_delete on purchases;
create policy purchases_delete on purchases
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- expenses (owner only: data biaya operasional sensitif)
-- ------------------------------------------------------------
drop policy if exists expenses_select on expenses;
create policy expenses_select on expenses
  for select using (is_owner(business_id));

drop policy if exists expenses_insert on expenses;
create policy expenses_insert on expenses
  for insert with check (is_owner(business_id));

drop policy if exists expenses_update on expenses;
create policy expenses_update on expenses
  for update using (is_owner(business_id)) with check (is_owner(business_id));

drop policy if exists expenses_delete on expenses;
create policy expenses_delete on expenses
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- recurring_expenses (owner only: gaji/sewa/biaya rutin)
-- ------------------------------------------------------------
drop policy if exists recurring_expenses_select on recurring_expenses;
create policy recurring_expenses_select on recurring_expenses
  for select using (is_owner(business_id));

drop policy if exists recurring_expenses_insert on recurring_expenses;
create policy recurring_expenses_insert on recurring_expenses
  for insert with check (is_owner(business_id));

drop policy if exists recurring_expenses_update on recurring_expenses;
create policy recurring_expenses_update on recurring_expenses
  for update using (is_owner(business_id)) with check (is_owner(business_id));

drop policy if exists recurring_expenses_delete on recurring_expenses;
create policy recurring_expenses_delete on recurring_expenses
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- owner_transactions (owner only: modal & prive)
-- ------------------------------------------------------------
drop policy if exists owner_transactions_select on owner_transactions;
create policy owner_transactions_select on owner_transactions
  for select using (is_owner(business_id));

drop policy if exists owner_transactions_insert on owner_transactions;
create policy owner_transactions_insert on owner_transactions
  for insert with check (is_owner(business_id));

drop policy if exists owner_transactions_update on owner_transactions;
create policy owner_transactions_update on owner_transactions
  for update using (is_owner(business_id)) with check (is_owner(business_id));

drop policy if exists owner_transactions_delete on owner_transactions;
create policy owner_transactions_delete on owner_transactions
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- stock_verifications
-- ------------------------------------------------------------
drop policy if exists stock_verifications_select on stock_verifications;
create policy stock_verifications_select on stock_verifications
  for select using (is_member(business_id));

drop policy if exists stock_verifications_insert on stock_verifications;
create policy stock_verifications_insert on stock_verifications
  for insert with check (is_member(business_id));

drop policy if exists stock_verifications_update on stock_verifications;
create policy stock_verifications_update on stock_verifications
  for update using (is_member(business_id)) with check (is_member(business_id));

drop policy if exists stock_verifications_delete on stock_verifications;
create policy stock_verifications_delete on stock_verifications
  for delete using (is_owner(business_id));

-- ------------------------------------------------------------
-- journal_entries / journal_lines (append-only: baca khusus owner, insert oleh anggota saat POS/stok)
-- ------------------------------------------------------------
drop policy if exists journal_entries_select on journal_entries;
create policy journal_entries_select on journal_entries
  for select using (is_owner(business_id));

drop policy if exists journal_entries_insert on journal_entries;
create policy journal_entries_insert on journal_entries
  for insert with check (is_member(business_id));

drop policy if exists journal_lines_select on journal_lines;
create policy journal_lines_select on journal_lines
  for select using (is_owner(journal_business(journal_entry_id)));

drop policy if exists journal_lines_insert on journal_lines;
create policy journal_lines_insert on journal_lines
  for insert with check (is_member(journal_business(journal_entry_id)));

-- ------------------------------------------------------------
-- ai_insights / ai_messages (dibuat server, dibaca anggota)
-- ------------------------------------------------------------
drop policy if exists ai_insights_select on ai_insights;
create policy ai_insights_select on ai_insights
  for select using (is_member(business_id));

drop policy if exists ai_insights_insert on ai_insights;
create policy ai_insights_insert on ai_insights
  for insert with check (is_member(business_id));

drop policy if exists ai_messages_select on ai_messages;
create policy ai_messages_select on ai_messages
  for select using (is_member(business_id));

drop policy if exists ai_messages_insert on ai_messages;
create policy ai_messages_insert on ai_messages
  for insert with check (is_member(business_id));

drop policy if exists ai_messages_delete on ai_messages;
create policy ai_messages_delete on ai_messages
  for delete using (is_member(business_id));

-- ------------------------------------------------------------
-- grants untuk view
-- ------------------------------------------------------------
grant select on menu_hpp to authenticated;
grant select on daily_sales to authenticated;

-- ------------------------------------------------------------
-- Server-only tables: RLS enabled with zero anon/authenticated policies (default deny; service_role only)
-- ------------------------------------------------------------
alter table racik_accounts   enable row level security;
alter table racik_workspaces enable row level security;
revoke all privileges on table public.racik_accounts, public.racik_workspaces
  from anon, authenticated;
grant all privileges on table public.racik_accounts, public.racik_workspaces
  to service_role;

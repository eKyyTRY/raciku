-- ============================================================
-- Racik · seed data (idempotent)
-- Jalankan setelah schema.sql + policies.sql, dan setelah ada 1 user
-- di auth.users (daftar lewat Supabase Auth / halaman onboarding).
-- ============================================================

do $$
declare
  v_owner       uuid;
  v_biz         uuid;
  v_sale        uuid;
  v_menu        uuid;
  v_ing         uuid;
  v_journal     uuid;
  v_inv_total   numeric(14,2) := 0;
  v_day         int;
  v_tx          int;
  v_names       text[]    := array['Susu UHT','Gula aren cair','Kopi blend','Cup 22 oz','Es batu','Air filter','Matcha powder','Cokelat bubuk','Teh celup','Lemon','Kemasan makanan','Bahan utama'];
  v_pu          text[]    := array['liter','liter','kg','pcs','kg','liter','kg','kg','box','kg','pcs','kg'];
  v_uu          text[]    := array['ml','ml','g','pcs','g','ml','g','g','pcs','g','pcs','g'];
  v_conv        numeric[] := array[1000,1000,1000,1,1000,1000,1000,1000,25,1000,1,1000];
  v_price       numeric[] := array[18000,25000,200000,1600,2000,1000,350000,120000,25000,30000,1200,80000];
  v_stock       numeric[] := array[4000,3400,1200,240,8000,50000,300,500,80,2000,180,5000];
  v_min         numeric[] := array[8000,5000,1000,100,5000,10000,200,300,40,1000,80,2000];
  v_daily       numeric[] := array[2000,700,400,40,1500,5000,60,50,10,300,30,800];
  v_lead        int[]     := array[1,2,3,2,1,0,4,3,3,2,2,2];
  v_safety      numeric[] := array[2000,1400,1200,80,2000,0,120,150,20,600,60,1600];
  v_unit_cost   numeric(14,4);
  v_inv_val     numeric(14,2);
  v_recipe_spec jsonb := '[
    {"menu":"Es Kopi Susu Gula Aren","waste":5,"lines":[["Kopi blend",18],["Susu UHT",120],["Gula aren cair",40],["Es batu",150],["Cup 22 oz",1]]},
    {"menu":"Americano","waste":5,"lines":[["Kopi blend",18],["Air filter",180],["Cup 22 oz",1]]},
    {"menu":"Matcha Latte","waste":5,"lines":[["Matcha powder",10],["Susu UHT",150],["Gula aren cair",25],["Es batu",120],["Cup 22 oz",1]]},
    {"menu":"Croissant Cokelat","waste":5,"lines":[["Bahan utama",110],["Cokelat bubuk",20],["Kemasan makanan",1]]},
    {"menu":"Manual Brew","waste":5,"lines":[["Kopi blend",20],["Air filter",220],["Cup 22 oz",1]]},
    {"menu":"Cokelat Panas","waste":5,"lines":[["Cokelat bubuk",28],["Susu UHT",160],["Gula aren cair",20],["Cup 22 oz",1]]},
    {"menu":"Banana Cake","waste":5,"lines":[["Bahan utama",75],["Kemasan makanan",1]]},
    {"menu":"Air Mineral","waste":0,"lines":[["Air filter",200],["Cup 22 oz",1]]},
    {"menu":"Roti Bakar","waste":5,"lines":[["Bahan utama",50],["Kemasan makanan",1]]},
    {"menu":"Kopi Tubruk","waste":5,"lines":[["Kopi blend",10],["Gula aren cair",15],["Air filter",150],["Cup 22 oz",1]]},
    {"menu":"Lemon Tea","waste":5,"lines":[["Teh celup",1],["Lemon",40],["Gula aren cair",25],["Es batu",120],["Cup 22 oz",1]]},
    {"menu":"Brownies","waste":5,"lines":[["Bahan utama",60],["Cokelat bubuk",20],["Kemasan makanan",1]]},
    {"menu":"Es Kopi Susu Pandan","waste":5,"lines":[["Kopi blend",18],["Susu UHT",130],["Gula aren cair",45],["Es batu",150],["Cup 22 oz",1]]},
    {"menu":"Americano Dingin","waste":5,"lines":[["Kopi blend",18],["Air filter",150],["Es batu",150],["Cup 22 oz",1]]},
    {"menu":"Croissant Butter","waste":5,"lines":[["Bahan utama",105],["Kemasan makanan",1]]},
    {"menu":"Matcha Strawberry","waste":5,"lines":[["Matcha powder",12],["Susu UHT",150],["Gula aren cair",35],["Es batu",120],["Cup 22 oz",1]]},
    {"menu":"Teh Tarik","waste":5,"lines":[["Teh celup",2],["Susu UHT",100],["Gula aren cair",20],["Cup 22 oz",1]]},
    {"menu":"Donat Gula","waste":5,"lines":[["Bahan utama",55],["Kemasan makanan",1]]}
  ]'::jsonb;
  v_rec         jsonb;
  v_line        jsonb;
begin
  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then
    raise notice 'Seed dilewati: belum ada user di auth.users. Daftar dulu, lalu jalankan ulang.';
    return;
  end if;

  select id into v_biz from businesses where owner_id = v_owner order by created_at limit 1;

  if v_biz is null then
    insert into businesses (owner_id, name, category, city, scale, employees, open_hours, sales_model, target_margin, waste_pct)
    values (v_owner, 'Kedai Kopi Senja', 'Coffee shop', 'Bandung', '60 cup/hari', 3, '08:00-22:00', 'dine-in + takeaway + ojol', 60, 5)
    returning id into v_biz;
  end if;

  insert into business_members (business_id, user_id, role)
  values (v_biz, v_owner, 'owner')
  on conflict (business_id, user_id) do nothing;

  -- ----------------------------------------------------------
  -- Bahan dengan Moving Weighted Average & inventory_value
  -- ----------------------------------------------------------
  for i in 1..array_length(v_names, 1) loop
    v_unit_cost := round(v_price[i] / v_conv[i], 4);
    v_inv_val   := round(v_stock[i] * v_unit_cost, 0);
    insert into ingredients (
      business_id, name, purchase_unit, usage_unit, conversion_factor,
      purchase_price, current_stock, min_stock, daily_usage, lead_time_days,
      safety_stock, avg_unit_cost, last_valid_avg_cost, inventory_value, needs_verification
    ) values (
      v_biz, v_names[i], v_pu[i], v_uu[i], v_conv[i],
      v_price[i], v_stock[i], v_min[i], v_daily[i], v_lead[i],
      v_safety[i], v_unit_cost, v_unit_cost, v_inv_val, false
    )
    on conflict (business_id, name) do update
    set
      daily_usage = excluded.daily_usage,
      avg_unit_cost = case when ingredients.avg_unit_cost = 0 and ingredients.current_stock > 0 then excluded.avg_unit_cost else ingredients.avg_unit_cost end,
      last_valid_avg_cost = case when ingredients.last_valid_avg_cost = 0 then excluded.last_valid_avg_cost else ingredients.last_valid_avg_cost end,
      inventory_value = case when ingredients.inventory_value = 0 and ingredients.current_stock <> 0 then round(ingredients.current_stock * excluded.avg_unit_cost, 0) else ingredients.inventory_value end;
  end loop;

  -- ----------------------------------------------------------
  -- Menu (18 menu)
  -- ----------------------------------------------------------
  insert into menus (business_id, name, category, selling_price, hpp_cached, hpp_calculated_at, status, target_margin)
  values
    (v_biz, 'Es Kopi Susu Gula Aren', 'Kopi',     22000,  9093, now(), 'aktif', 60),
    (v_biz, 'Americano',             'Kopi',     18000,  5649, now(), 'aktif', 65),
    (v_biz, 'Matcha Latte',          'Non-Kopi', 25000,  9098, now(), 'aktif', 60),
    (v_biz, 'Croissant Cokelat',     'Makanan',  20000, 13020, now(), 'aktif', 45),
    (v_biz, 'Manual Brew',           'Kopi',     28000,  6111, now(), 'aktif', 70),
    (v_biz, 'Cokelat Panas',         'Non-Kopi', 21000,  8757, now(), 'aktif', 60),
    (v_biz, 'Banana Cake',           'Snack',    17000,  7560, now(), 'aktif', 55),
    (v_biz, 'Air Mineral',           'Non-Kopi',  6000,  2100, now(), 'aktif', 65),
    (v_biz, 'Roti Bakar',            'Makanan',  15000,  5460, now(), 'aktif', 60),
    (v_biz, 'Kopi Tubruk',           'Kopi',     12000,  4331, now(), 'aktif', 70),
    (v_biz, 'Lemon Tea',             'Non-Kopi', 15000,  4898, now(), 'aktif', 65),
    (v_biz, 'Brownies',              'Snack',    18000,  8820, now(), 'arsip', 50),
    (v_biz, 'Es Kopi Susu Pandan',   'Kopi',     24000,  9413, now(), 'aktif', 60),
    (v_biz, 'Americano Dingin',      'Kopi',     19000,  5933, now(), 'aktif', 65),
    (v_biz, 'Croissant Butter',      'Makanan',  19000, 10080, now(), 'aktif', 45),
    (v_biz, 'Matcha Strawberry',     'Non-Kopi', 27000, 10096, now(), 'aktif', 58),
    (v_biz, 'Teh Tarik',             'Non-Kopi', 16000,  6195, now(), 'aktif', 65),
    (v_biz, 'Donat Gula',            'Snack',    13000,  5880, now(), 'aktif', 50)
  on conflict (business_id, name) do nothing;

  -- ----------------------------------------------------------
  -- Resep lengkap untuk seluruh 18 menu
  -- ----------------------------------------------------------
  for v_rec in select * from jsonb_array_elements(v_recipe_spec) loop
    select id into v_menu from menus where business_id = v_biz and name = v_rec->>'menu';
    if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
      for v_line in select * from jsonb_array_elements(v_rec->'lines') loop
        select id into v_ing from ingredients where business_id = v_biz and name = v_line->>0;
        if v_ing is not null then
          insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
          values (v_menu, v_ing, (v_line->>1)::numeric, 100, (v_rec->>'waste')::numeric)
          on conflict (menu_id, ingredient_id) do nothing;
        end if;
      end loop;
    end if;
  end loop;

  update menus m
  set hpp_cached = v.hpp, hpp_calculated_at = now()
  from menu_hpp v
  where v.menu_id = m.id and v.hpp > 0 and m.business_id = v_biz;

  -- ----------------------------------------------------------
  -- Modal awal & transaksi pemilik
  -- ----------------------------------------------------------
  if not exists (select 1 from owner_transactions where business_id = v_biz) then
    insert into owner_transactions (business_id, type, amount, occurred_at, note)
    values
      (v_biz, 'setor_modal', 25000000, date_trunc('month', now()) + interval '7 hours', 'Modal awal usaha Kedai Kopi Senja'),
      (v_biz, 'beli_aset',    5500000, date_trunc('month', now()) + interval '7 hours 30 minutes', 'Mesin espresso & grinder kasir');
  end if;

  -- ----------------------------------------------------------
  -- Contoh belanja stok (termasuk belanja tempo)
  -- ----------------------------------------------------------
  if not exists (select 1 from purchases where business_id = v_biz) then
    select id into v_ing from ingredients where business_id = v_biz and name = 'Kopi blend';
    if v_ing is not null then
      insert into purchases (
        business_id, ingredient_id, qty_purchase, qty_usage_added, total_cost, unit_cost_usage,
        payment_type, supplier_name, due_date, paid_amount, status, reconciled_negative_qty, price_variance, occurred_at, note
      ) values (
        v_biz, v_ing, 8, 8000, 1600000, 200,
        'tempo', 'Roastery Nusantara', (now() + interval '4 days')::date, 0, 'belum_lunas', 0, 0,
        now() - interval '6 days', 'Restock kopi blend 8 kg (tempo)'
      );
    end if;
  end if;

  -- ----------------------------------------------------------
  -- Riwayat stok 14 hari (append-only)
  -- ----------------------------------------------------------
  if not exists (select 1 from stock_movements where business_id = v_biz) then
    insert into stock_movements (
      business_id, ingredient_id, type, qty, unit_cost, total_value, balance_after, avg_cost_after, reference_type, occurred_at, note
    )
    select
      v_biz,
      ing.id,
      'pakai',
      -round(ing.current_stock / 30, 3),
      ing.avg_unit_cost,
      -round((ing.current_stock / 30) * ing.avg_unit_cost, 0),
      ing.current_stock,
      ing.avg_unit_cost,
      'seed',
      now() - (d || ' days')::interval,
      'Pemakaian harian (seed)'
    from ingredients ing
    cross join generate_series(1, 14) as d
    where ing.business_id = v_biz;
  end if;

  -- ----------------------------------------------------------
  -- Transaksi 30 hari terakhir
  -- ----------------------------------------------------------
  if not exists (select 1 from sales where business_id = v_biz) then
    for v_day in 0..29 loop
      for v_tx in 1..3 loop
        insert into sales (business_id, occurred_at, channel, payment_method, discount, mdr_pct, mdr_amount, total, status)
        values (
          v_biz,
          now() - (v_day || ' days')::interval + ((7 + v_tx * 4) || ' hours')::interval,
          (array['dine-in','takeaway','delivery','online'])[1 + floor(random() * 4)::int]::sales_channel,
          (array['qris','tunai','kartu'])[1 + floor(random() * 3)::int]::payment_method,
          0, 0, 0, 0, 'completed'
        )
        returning id into v_sale;

        insert into sale_items (sale_id, menu_id, qty, unit_price, unit_hpp, cogs_total)
        select
          v_sale,
          m.id,
          q.qty,
          m.selling_price,
          m.hpp_cached,
          round(q.qty * m.hpp_cached, 0)
        from menus m
        cross join lateral (select (1 + floor(random() * 3)::int) as qty) q
        where m.business_id = v_biz and m.status = 'aktif'
        order by random()
        limit 2;

        update sales s
        set total = coalesce((
          select sum(si.qty * si.unit_price) from sale_items si where si.sale_id = v_sale
        ), 0)
        where s.id = v_sale;
      end loop;
    end loop;
  end if;

  -- ----------------------------------------------------------
  -- Biaya operasional & biaya rutin
  -- ----------------------------------------------------------
  if not exists (select 1 from expenses where business_id = v_biz) then
    insert into expenses (business_id, category, amount, payment_type, supplier_name, due_date, paid_amount, status, occurred_at, note)
    values
      (v_biz, 'Sewa',        4500000, 'tunai', null, null, 4500000, 'lunas', date_trunc('month', now()) + interval '1 day',  'Sewa tempat bulanan'),
      (v_biz, 'Gaji',        6500000, 'tunai', null, null, 6500000, 'lunas', date_trunc('month', now()) + interval '24 days', '2 barista + 1 kasir'),
      (v_biz, 'Listrik',     1500000, 'tunai', null, null, 1500000, 'lunas', date_trunc('month', now()) + interval '5 days', 'Token listrik + air'),
      (v_biz, 'Operasional', 1000000, 'tunai', null, null, 1000000, 'lunas', date_trunc('month', now()) + interval '10 days','Internet & kebersihan'),
      (v_biz, 'Marketing',    450000, 'tempo', 'Percetakan Senja', (now() + interval '5 days')::date, 0, 'belum_lunas', now() - interval '3 days', 'Cetak menu meja & promo (tempo)');
  end if;

  if not exists (select 1 from recurring_expenses where business_id = v_biz) then
    insert into recurring_expenses (business_id, name, category, amount, frequency, day_of_month, active)
    values
      (v_biz, 'Sewa tempat kedai',     'Sewa',        4500000, 'bulanan',  1, true),
      (v_biz, 'Gaji 2 barista + 1 kasir', 'Gaji',     6500000, 'bulanan', 25, true),
      (v_biz, 'Listrik & air',         'Listrik',     1500000, 'bulanan',  5, true),
      (v_biz, 'Internet & kebersihan', 'Operasional', 1000000, 'bulanan', 10, true);
  end if;

  -- ----------------------------------------------------------
  -- Jurnal pembuka SAK EMKM (seimbang)
  -- ----------------------------------------------------------
  if not exists (select 1 from journal_entries where business_id = v_biz) then
    select coalesce(sum(inventory_value), 0) into v_inv_total from ingredients where business_id = v_biz;

    insert into journal_entries (business_id, occurred_at, source_type, source_id, summary)
    values (v_biz, date_trunc('month', now()) + interval '7 hours', 'opening', 'opening-seed', 'Setoran modal awal & persediaan awal')
    returning id into v_journal;

    insert into journal_lines (journal_entry_id, account_code, account_name, debit, credit)
    values
      (v_journal, '1100', 'Kas & Bank', greatest(0, 25000000 - v_inv_total), 0),
      (v_journal, '1300', 'Persediaan Bahan Baku', v_inv_total, 0),
      (v_journal, '3100', 'Modal Pemilik', 0, 25000000);
  end if;

  -- ----------------------------------------------------------
  -- Satu insight AI contoh
  -- ----------------------------------------------------------
  if not exists (select 1 from ai_insights where business_id = v_biz) then
    insert into ai_insights (business_id, type, payload, period_start, period_end)
    values (
      v_biz,
      'margin_alert',
      jsonb_build_object(
        'menu', 'Croissant Cokelat',
        'food_cost_pct', 65.1,
        'saran_harga', 24000,
        'alasan', 'Food cost di atas 55% dan margin di bawah batas minimum.'
      ),
      date_trunc('month', now())::date,
      (date_trunc('month', now()) + interval '1 month - 1 day')::date
    );
  end if;

  raise notice 'Seed selesai untuk business %', v_biz;
end $$;

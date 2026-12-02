-- ============================================================
-- Racik · seed data (idempotent)
-- Jalankan setelah schema.sql + policies.sql, dan setelah ada 1 user
-- di auth.users (daftar lewat Supabase Auth / halaman onboarding).
-- ============================================================

do $$
declare
  v_owner  uuid;
  v_biz    uuid;
  v_sale   uuid;
  v_menu   uuid;
  v_day    int;
  v_tx     int;
  v_names  text[]    := array['Susu UHT','Gula aren cair','Kopi blend','Cup 22 oz','Es batu','Air filter','Matcha powder','Cokelat bubuk','Teh celup','Lemon','Kemasan makanan','Bahan utama'];
  v_pu     text[]    := array['liter','liter','kg','pcs','kg','liter','kg','kg','box','kg','pcs','kg'];
  v_uu     text[]    := array['ml','ml','g','pcs','g','ml','g','g','pcs','g','pcs','g'];
  v_conv   numeric[] := array[1000,1000,1000,1,1000,1000,1000,1000,25,1000,1,1000];
  v_price  numeric[] := array[18000,25000,200000,1600,2000,1000,350000,120000,25000,30000,1200,80000];
  v_stock  numeric[] := array[4000,3400,1200,240,8000,50000,300,500,80,2000,180,5000];
  v_min    numeric[] := array[8000,5000,1000,100,5000,10000,200,300,40,1000,80,2000];
  v_lead   int[]     := array[1,2,3,2,1,0,4,3,3,2,2,2];
  v_safety numeric[] := array[2000,1400,1200,80,2000,0,120,150,20,600,60,1600];
begin
  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then
    raise notice 'Seed dilewati: belum ada user di auth.users. Daftar dulu, lalu jalankan ulang.';
    return;
  end if;

  select id into v_biz from businesses where owner_id = v_owner order by created_at limit 1;

  if v_biz is null then
    insert into businesses (owner_id, name, category, city, scale, employees, open_hours, sales_model, target_margin, waste_pct)
    values (v_owner, 'Kedai Kopi Senja', 'Coffee shop', 'Bandung', 'kecil', 3, '08:00-22:00', 'dine-in + takeaway', 60, 5)
    returning id into v_biz;
  end if;

  insert into business_members (business_id, user_id, role)
  values (v_biz, v_owner, 'owner')
  on conflict (business_id, user_id) do nothing;

  -- ----------------------------------------------------------
  -- Bahan
  -- ----------------------------------------------------------
  for i in 1..array_length(v_names, 1) loop
    insert into ingredients (
      business_id, name, purchase_unit, usage_unit, conversion_factor,
      purchase_price, current_stock, min_stock, lead_time_days, safety_stock
    ) values (
      v_biz, v_names[i], v_pu[i], v_uu[i], v_conv[i],
      v_price[i], v_stock[i], v_min[i], v_lead[i], v_safety[i]
    )
    on conflict (business_id, name) do nothing;
  end loop;

  -- ----------------------------------------------------------
  -- Menu
  -- ----------------------------------------------------------
  insert into menus (business_id, name, category, selling_price, hpp_cached, hpp_calculated_at, status, target_margin)
  values
    (v_biz, 'Es Kopi Susu Gula Aren', 'Kopi',     22000,  9093, now(), 'aktif', 60),
    (v_biz, 'Americano',             'Kopi',     18000,  5200, now(), 'aktif', 65),
    (v_biz, 'Matcha Latte',          'Non-Kopi', 25000,  9800, now(), 'aktif', 60),
    (v_biz, 'Croissant Cokelat',     'Makanan',  20000, 13000, now(), 'aktif', 45),
    (v_biz, 'Manual Brew',           'Kopi',     28000,  6400, now(), 'aktif', 70),
    (v_biz, 'Cokelat Panas',         'Non-Kopi', 21000,  8200, now(), 'aktif', 60),
    (v_biz, 'Banana Cake',           'Snack',    17000,  7600, now(), 'aktif', 55),
    (v_biz, 'Air Mineral',           'Non-Kopi',  6000,  1800, now(), 'aktif', 65),
    (v_biz, 'Roti Bakar',            'Makanan',  15000,  5400, now(), 'aktif', 60),
    (v_biz, 'Kopi Tubruk',           'Kopi',     12000,  3100, now(), 'aktif', 70),
    (v_biz, 'Lemon Tea',             'Non-Kopi', 15000,  4200, now(), 'aktif', 65),
    (v_biz, 'Brownies',              'Snack',    18000,  8900, now(), 'arsip', 50),
    (v_biz, 'Es Kopi Susu Pandan',   'Kopi',     24000,  9400, now(), 'aktif', 60),
    (v_biz, 'Americano Dingin',      'Kopi',     19000,  5600, now(), 'aktif', 65),
    (v_biz, 'Croissant Butter',      'Makanan',  19000, 10200, now(), 'aktif', 45),
    (v_biz, 'Matcha Strawberry',     'Non-Kopi', 27000, 11200, now(), 'aktif', 58),
    (v_biz, 'Teh Tarik',             'Non-Kopi', 16000,  4800, now(), 'aktif', 65),
    (v_biz, 'Donat Gula',            'Snack',    13000,  6200, now(), 'aktif', 50)
  on conflict (business_id, name) do nothing;

  -- ----------------------------------------------------------
  -- Resep (contoh lengkap untuk 6 menu)
  -- HPP hasil view menu_hpp harus mendekati hpp_cached di atas.
  -- ----------------------------------------------------------
  select id into v_menu from menus where business_id = v_biz and name = 'Es Kopi Susu Gula Aren';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Kopi blend',       18::numeric),
      ('Susu UHT',        120::numeric),
      ('Gula aren cair',   40::numeric),
      ('Es batu',         150::numeric),
      ('Cup 22 oz',         1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  select id into v_menu from menus where business_id = v_biz and name = 'Americano';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Kopi blend', 20::numeric),
      ('Air filter', 180::numeric),
      ('Cup 22 oz',   1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  select id into v_menu from menus where business_id = v_biz and name = 'Matcha Latte';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Matcha powder', 8::numeric),
      ('Susu UHT',    150::numeric),
      ('Es batu',     100::numeric),
      ('Cup 22 oz',     1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  select id into v_menu from menus where business_id = v_biz and name = 'Lemon Tea';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Teh celup',  1::numeric),
      ('Lemon',     40::numeric),
      ('Gula aren cair', 20::numeric),
      ('Cup 22 oz',  1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  select id into v_menu from menus where business_id = v_biz and name = 'Teh Tarik';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Teh celup', 2::numeric),
      ('Susu UHT', 120::numeric),
      ('Cup 22 oz',  1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  select id into v_menu from menus where business_id = v_biz and name = 'Roti Bakar';
  if v_menu is not null and not exists (select 1 from recipes where menu_id = v_menu) then
    insert into recipes (menu_id, ingredient_id, qty_usage, yield_pct, waste_pct)
    select v_menu, i.id, x.qty, 100, 0
    from (values
      ('Bahan utama',       80::numeric),
      ('Kemasan makanan',    1::numeric)
    ) as x(ing, qty)
    join ingredients i on i.business_id = v_biz and i.name = x.ing;
  end if;

  -- sinkronkan hpp_cached dengan resep
  update menus m
  set hpp_cached = v.hpp, hpp_calculated_at = now()
  from menu_hpp v
  where v.menu_id = m.id and v.hpp > 0 and m.business_id = v_biz;

  -- ----------------------------------------------------------
  -- Riwayat stok 14 hari (append-only)
  -- ----------------------------------------------------------
  if not exists (select 1 from stock_movements where business_id = v_biz) then
    insert into stock_movements (business_id, ingredient_id, type, qty, unit_cost, occurred_at, note)
    select
      v_biz,
      ing.id,
      'pakai',
      -round(ing.current_stock / 30, 3),
      ing.purchase_price / ing.conversion_factor,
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
        insert into sales (business_id, occurred_at, channel, payment_method, discount, total)
        values (
          v_biz,
          now() - (v_day || ' days')::interval + ((7 + v_tx * 4) || ' hours')::interval,
          (array['dine-in','takeaway','delivery','online'])[1 + floor(random() * 4)::int]::sales_channel,
          (array['qris','tunai','kartu'])[1 + floor(random() * 3)::int]::payment_method,
          0,
          0
        )
        returning id into v_sale;

        insert into sale_items (sale_id, menu_id, qty, unit_price, unit_hpp)
        select
          v_sale, m.id, 1 + floor(random() * 3)::int, m.selling_price, m.hpp_cached
        from menus m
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
  -- Biaya operasional bulan berjalan
  -- ----------------------------------------------------------
  if not exists (select 1 from expenses where business_id = v_biz) then
    insert into expenses (business_id, category, amount, occurred_at, note)
    values
      (v_biz, 'Sewa',        4500000, date_trunc('month', now()) + interval '1 day',  'Sewa tempat bulanan'),
      (v_biz, 'Gaji',        6000000, date_trunc('month', now()) + interval '5 days', '2 barista + 1 kasir'),
      (v_biz, 'Listrik',      900000, date_trunc('month', now()) + interval '10 days','Token listrik + air'),
      (v_biz, 'Marketing',    600000, date_trunc('month', now()) + interval '12 days','Iklan lokal + promo'),
      (v_biz, 'Lain-lain',    450000, date_trunc('month', now()) + interval '15 days','Perawatan mesin');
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
        'food_cost_pct', 65,
        'saran_harga', 24000,
        'alasan', 'Food cost di atas 55% dan kontribusi omzet rendah.'
      ),
      date_trunc('month', now())::date,
      (date_trunc('month', now()) + interval '1 month - 1 day')::date
    );
  end if;

  raise notice 'Seed selesai untuk business %', v_biz;
end $$;

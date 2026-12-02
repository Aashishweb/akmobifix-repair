-- 2 Dec 2026, from Ron:
--   1. Pickup and drop is free for now, as an offer (the ₹99 fee shows crossed out).
--   2. Estimated prices depend on the phone: costly phones cost more to repair.
--      Every model gets a price level (1 budget .. 5 flagship) and each level has
--      its own prices. A price set for one model still wins over its level.
--   3. The rider can change the price at the door after checking the phone. The
--      customer sees the new price in the app and gives the pickup code only if
--      they agree.
--   4. Every delivered repair gets a numbered GST invoice (AKR/26-27/0001).
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Free pickup offer and the address printed on the bill
-- ---------------------------------------------------------------------------
alter table repair_settings add column if not exists free_pickup boolean not null default false;
alter table repair_settings add column if not exists address text;
update repair_settings
   set free_pickup = true,
       address = coalesce(nullif(trim(address), ''),
                          'Deepak Vihar, Khora Road, Khora Colony, Sector 62A, Noida, Uttar Pradesh 201020')
 where id = 1;
-- Bookings not picked up yet get the offer too.
do $$
declare r record;
begin
  for r in select id from repair_bookings where status in ('booked', 'quoted', 'confirmed') and visit_fee > 0 loop
    update repair_bookings set visit_fee = 0 where id = r.id;
    perform repair_recalc(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Price levels
-- ---------------------------------------------------------------------------
alter table models add column if not exists price_level smallint check (price_level between 1 and 5);
alter table repair_rates add column if not exists level smallint check (level between 1 and 5);
drop index if exists repair_rates_uniq;
create unique index repair_rates_uniq on repair_rates
  (issue_id, coalesce(grade, ''), coalesce(brand_id, 0), coalesce(model_id, 0), coalesce(level, 0));
grant select (level) on repair_rates to anon, authenticated;

-- First guess of a model's level from its name (about what the phone costs new):
-- 1 budget (up to ~₹12k), 2 mid-range (~₹12-25k), 3 upper mid (~₹25-45k),
-- 4 premium (~₹45-80k), 5 flagship (₹80k+). Admin can change any model.
create or replace function repair_guess_level(p_brand text, p_model text) returns smallint
language plpgsql immutable set search_path = public as $$
declare
  b text := lower(coalesce(p_brand, ''));
  m text := lower(trim(coalesce(p_model, '')));
begin
  case b
    when 'apple' then
      if m ~ '16e' then return 4; end if;
      if m ~ 'iphone (1[5-9]|air)' or m ~ 'iphone 14 pro' then return 5; end if;
      if m ~ 'iphone 1[234]' or m ~ '^iphone (x|xs|xs max|11 pro|11 pro max)$' then return 4; end if;
      if m ~ '^iphone (xr|11)$' or m ~ ' se ' then return 3; end if;
      return 2;
    when 'samsung' then
      if m ~ 'ultra' or m ~ 's25 edge' then return 5; end if;
      if m ~ 'galaxy s\d+ fe' or m ~ 's10e' or m ~ 'note 10 lite' then return 3; end if;
      if m ~ 'galaxy s(9|1\d|2\d)' or m ~ 'galaxy note' then return 4; end if;
      if m ~ 'galaxy [amf][5-8]\d' or m ~ 'galaxy [mf]6\d' then return 3; end if;
      if m ~ 'galaxy [amf][01]\d' or m ~ 'galaxy j' then return 1; end if;
      return 2;
    when 'redmi' then
      if m ~ '^k20' or m ~ '^note 1[1-4].* pro' then return 3; end if;
      if m ~ '^note' then return 2; end if;
      return 1;
    when 'vivo' then
      if m ~ '^x\d' then return 4; end if;
      if m ~ '^v' or m ~ '^t\d.*(ultra|pro)' then return 3; end if;
      if m ~ '^t' or m ~ '^y([3-7]\d|\d{3})' then return 2; end if;
      if m ~ '^y' then return 1; end if;
      return 2;
    when 'oppo' then
      if m ~ '^reno.*pro' then return 4; end if;
      if m ~ '^reno' or m ~ '^f.*pro' then return 3; end if;
      if m ~ '^(f|k)' or m ~ '^a(7\d|.*pro)' then return 2; end if;
      if m ~ '^a' then return 1; end if;
      return 2;
    when 'realme' then
      if m ~ 'pro plus' or m ~ '^gt' or m ~ '^p\d pro' then return 3; end if;
      if m ~ '^c\d' or m ~ '^narzo n' or m ~ '^narzo \d+[ai]$' or m ~ '^[2-9](i|s)?( 5g)?$' then return 1; end if;
      return 2;
    when 'oneplus' then
      if m ~ '^nord ce' then return 2; end if;
      if m ~ '^nord' or m ~ '^[3-7]t?$' then return 3; end if;
      return 4;
    when 'poco' then
      if m ~ '^c' then return 1; end if;
      if m ~ '^m' then return 2; end if;
      return 3;
    when 'motorola' then
      if m ~ '^moto e' or m ~ '^moto g[0-3]\d' then return 1; end if;
      if m ~ '^moto edge' then return 3; end if;
      return 2;
    when 'infinix' then
      if m ~ '^(smart|hot)' then return 1; end if;
      return 2;
    when 'tecno' then
      if m ~ '^(spark|pop|pova neo)' then return 1; end if;
      return 2;
    when 'xiaomi' then
      if m ~ '^mi a' then return 2; end if;
      if m ~ '(11t pro|12 pro|13 pro|^14)' then return 4; end if;
      return 3;
    when 'iqoo' then
      if m ~ '^z' then return 2; end if;
      if m ~ '^neo' then return 3; end if;
      return 4;
    when 'nothing' then
      if m ~ 'cmf' then return 2; end if;
      if m ~ '^phone (2|3)$' then return 4; end if;
      return 3;
    when 'google' then
      if m ~ 'pro' then return 5; end if;
      if m ~ '\da$' then return 3; end if;
      return 4;
    when 'lava' then
      if m ~ '^agni' then return 2; end if;
      return 1;
    when 'nokia', 'itel' then
      return 1;
    else
      return 2;
  end case;
end $$;

update models m
   set price_level = repair_guess_level(b.name, m.name)
  from brands b
 where b.id = m.brand_id and m.price_level is null;

-- New models get a guessed level too.
create or replace function models_guess_level() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.price_level is null then
    new.price_level := repair_guess_level((select name from brands where id = new.brand_id), new.name);
  end if;
  return new;
end $$;
drop trigger if exists models_level on models;
create trigger models_level before insert on models for each row execute function models_guess_level();

-- Starting prices for each level (₹, GST included): {budget, mid, upper mid, premium, flagship}.
-- Edit them in Admin > Prices.
insert into repair_rates (issue_id, grade, level, price)
select i.id, g.grade, l.level::smallint, l.price
  from (values
    ('screen',   'local',    '{1199,1699,2499,3999,5999}'::int[]),
    ('screen',   'oem',      '{1799,2699,3999,6499,9999}'),
    ('screen',   'original', '{2999,4499,7499,13999,24999}'),
    ('touch',    'local',    '{999,1499,2199,3499,5499}'),
    ('touch',    'oem',      '{1499,2299,3499,5999,8999}'),
    ('touch',    'original', '{2499,3999,6499,12499,22999}'),
    ('battery',  'local',    '{799,899,1199,1799,2499}'),
    ('battery',  'oem',      '{999,1199,1599,2499,3499}'),
    ('battery',  'original', '{1499,1999,2799,4499,6999}'),
    ('charging', 'local',    '{399,499,699,999,1499}'),
    ('charging', 'oem',      '{549,699,999,1499,2199}'),
    ('charging', 'original', '{799,999,1499,2499,3999}'),
    ('speaker',  'local',    '{349,399,549,799,1199}'),
    ('speaker',  'oem',      '{499,599,799,1199,1799}'),
    ('speaker',  'original', '{699,899,1199,1999,2999}'),
    ('mic',      'local',    '{349,399,549,799,1199}'),
    ('mic',      'oem',      '{499,599,799,1199,1799}'),
    ('mic',      'original', '{699,899,1199,1999,2999}'),
    ('camera',   'local',    '{599,799,1199,1999,2999}'),
    ('camera',   'oem',      '{999,1299,1999,3499,5499}'),
    ('camera',   'original', '{1699,2299,3499,6499,9999}'),
    ('back',     'local',    '{399,499,799,1199,1999}'),
    ('back',     'oem',      '{599,799,1199,1999,2999}'),
    ('back',     'original', '{999,1499,1999,3499,5999}'),
    ('buttons',  null,       '{299,399,599,899,1299}'),
    ('water',    null,       '{399,499,799,1199,1999}'),
    ('software', null,       '{249,299,399,499,699}')
  ) as g (code, grade, prices)
  join repair_issues i on i.code = g.code
  cross join lateral unnest(g.prices) with ordinality as l (price, level)
on conflict (issue_id, coalesce(grade, ''), coalesce(brand_id, 0), coalesce(model_id, 0), coalesce(level, 0)) do nothing;

-- The most specific price wins: this model, then its level, then the brand,
-- then the default for all phones.
create or replace function repair_price(p_model_id bigint, p_issue_id bigint, p_grade text) returns numeric
language sql stable security definer set search_path = public as $$
  select r.price
    from repair_rates r
    left join models m on m.id = p_model_id
   where r.issue_id = p_issue_id
     and r.grade is not distinct from p_grade
     and (r.model_id = p_model_id
          or (r.model_id is null and r.level is null and (r.brand_id = m.brand_id or r.brand_id is null))
          or (r.model_id is null and r.brand_id is null and r.level = m.price_level))
   order by (r.model_id is not null) desc, (r.level is not null) desc, (r.brand_id is not null) desc
   limit 1;
$$;

-- Estimate for the customer before booking. p_items = [{issue_id, grade}].
-- visit_fee is what they pay (0 during the free pickup offer); visit_fee_regular
-- is the normal fee, shown crossed out.
create or replace function repair_estimate(p_model_id bigint, p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_lines   jsonb := '[]';
  v_item    jsonb;
  v_issue   repair_issues%rowtype;
  v_grade   text;
  v_price   numeric;
  v_sum     numeric := 0;
  v_fee     numeric;
  v_regular numeric;
  v_free    boolean;
begin
  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    select * into v_issue from repair_issues where id = (v_item ->> 'issue_id')::bigint and active;
    if not found then raise exception 'Unknown problem in the list'; end if;
    v_grade := case when v_issue.has_grades then coalesce(v_item ->> 'grade', 'local') else null end;
    if v_grade is not null and not exists (select 1 from repair_grades where code = v_grade) then
      raise exception 'Unknown part quality %', v_grade;
    end if;
    v_price := repair_price(p_model_id, v_issue.id, v_grade);
    v_lines := v_lines || jsonb_build_object('issue_id', v_issue.id, 'name', v_issue.name, 'grade', v_grade,
                                             'price', v_price);
    v_sum := v_sum + coalesce(v_price, 0);
  end loop;
  select visit_fee, free_pickup into v_regular, v_free from repair_settings where id = 1;
  v_fee := case when v_free then 0 else v_regular end;
  return jsonb_build_object('items', v_lines, 'visit_fee', v_fee, 'visit_fee_regular', v_regular,
                            'free_pickup', v_free, 'total', v_sum + v_fee,
                            'needs_check', exists (select 1 from jsonb_array_elements(v_lines) l
                                                    where (l ->> 'price') is null or (l ->> 'price')::numeric = 0));
end $$;

-- ---------------------------------------------------------------------------
-- 3. Rider changes the price at the door, before pickup
-- ---------------------------------------------------------------------------
alter table repair_bookings add column if not exists price_changed_from numeric(10, 2);
alter table repair_bookings add column if not exists price_changed_at timestamptz;
alter table repair_bookings add column if not exists price_change_note text;

-- p_items = [{issue_id, grade, price, note}] replaces the list. p_note is the
-- reason, which the customer sees.
create or replace function repair_doorstep_price(p_booking bigint, p_items jsonb, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  b     repair_bookings%rowtype;
  v     jsonb;
  v_new numeric;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found or not (is_admin() or (b.rider_id = auth.uid() and repair_crew_role() = 'rider')) then
    raise exception 'Booking not found';
  end if;
  if b.status <> 'confirmed' then
    raise exception 'The price can be changed only at the door, before the phone is picked up';
  end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Write why the price is changing. The customer sees this.'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then raise exception 'Add at least one item'; end if;
  delete from repair_items where booking_id = b.id;
  for v in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from repair_issues where id = (v ->> 'issue_id')::bigint) then
      raise exception 'Unknown problem in the list';
    end if;
    if (v ->> 'price')::numeric is null or (v ->> 'price')::numeric <= 0 then raise exception 'Enter a price for every item'; end if;
    insert into repair_items (booking_id, issue_id, grade, price, approved, note)
    values (b.id, (v ->> 'issue_id')::bigint, nullif(v ->> 'grade', ''), (v ->> 'price')::numeric, true,
            nullif(trim(v ->> 'note'), ''));
  end loop;
  perform repair_recalc(b.id);
  select total into v_new from repair_bookings where id = b.id;
  update repair_bookings
     set price_changed_from = b.total, price_changed_at = now(), price_change_note = left(trim(p_note), 300)
   where id = b.id;
  insert into repair_events (booking_id, status, note)
  values (b.id, 'price_changed',
          'Price changed at your door from ₹' || round(b.total) || ' to ₹' || round(v_new) || '. ' || left(trim(p_note), 300));
end $$;
revoke execute on function repair_doorstep_price(bigint, jsonb, text) from public, anon;
grant execute on function repair_doorstep_price(bigint, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. GST invoice number, given when the phone is delivered.
--    AKR/<financial year>/<serial>, e.g. AKR/26-27/0001. Serials restart each April.
-- ---------------------------------------------------------------------------
alter table repair_bookings add column if not exists invoice_no text unique;
alter table repair_bookings add column if not exists invoice_at timestamptz;

create table if not exists repair_invoice_seq (
  fy   text primary key,
  last int not null default 0
);
alter table repair_invoice_seq enable row level security;  -- no policies: only the trigger writes it

create or replace function repair_assign_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_at timestamptz;
  v_d  date;
  v_y  int;
  v_fy text;
  v_n  int;
begin
  if new.status = 'delivered' and new.invoice_no is null then
    v_at := coalesce(new.delivered_at, now());
    v_d  := (v_at at time zone 'Asia/Kolkata')::date;
    v_y  := extract(year from v_d)::int - case when extract(month from v_d) < 4 then 1 else 0 end;
    v_fy := lpad((v_y % 100)::text, 2, '0') || '-' || lpad(((v_y + 1) % 100)::text, 2, '0');
    insert into repair_invoice_seq (fy, last) values (v_fy, 1)
    on conflict (fy) do update set last = repair_invoice_seq.last + 1
    returning last into v_n;
    new.invoice_no := 'AKR/' || v_fy || '/' || lpad(v_n::text, 4, '0');
    new.invoice_at := v_at;
  end if;
  return new;
end $$;
revoke execute on function repair_assign_invoice() from public, anon, authenticated;
drop trigger if exists repair_bookings_invoice on repair_bookings;
create trigger repair_bookings_invoice before update of status on repair_bookings
  for each row execute function repair_assign_invoice();

-- Repairs delivered before today get their numbers in delivery order.
do $$
declare r record;
begin
  for r in select id from repair_bookings where status = 'delivered' and invoice_no is null
            order by delivered_at nulls last, id loop
    update repair_bookings set status = status where id = r.id;
  end loop;
end $$;

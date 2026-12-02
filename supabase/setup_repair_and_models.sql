-- Doorstep repair: customers book a repair, a rider picks the phone up, a
-- technician repairs it in front of a live bench camera, and the rider brings
-- it back the same day. Used by the three repair apps (apps/customer, apps/staff, apps/admin).
-- Brands and models come from 20261202000000_base.sql.
--
-- Who is who:
--   admin      = anyone on the admins list (owner or manager), i.e. is_admin()
--   crew       = people on repair_crew: technician, rider or camera (bench phone)
--   customer   = anyone else who is logged in; sees only their own bookings

-- ---------------------------------------------------------------------------
-- Crew
-- ---------------------------------------------------------------------------
create table repair_crew (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  phone      text,
  role       text not null check (role in ('technician', 'rider', 'camera')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create function repair_crew_role() returns text
language sql stable security definer set search_path = public as $$
  select role from repair_crew where user_id = auth.uid() and active;
$$;

-- ---------------------------------------------------------------------------
-- Settings, areas, issues, grades and prices
-- ---------------------------------------------------------------------------
create table repair_settings (
  id          int primary key default 1 check (id = 1),
  visit_fee   numeric(10, 2) not null default 99 check (visit_fee >= 0),
  whatsapp    text,
  phone       text,
  gstin       text,
  udyam_no    text,
  certificate_paths text[] not null default '{}',
  updated_at  timestamptz not null default now()
);
insert into repair_settings (id) values (1);

create table repair_areas (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  pincodes   text[] not null default '{}',
  active     boolean not null default true,
  sort_order int not null default 0
);
insert into repair_areas (name, pincodes, sort_order) values
  ('Indirapuram', '{201014}', 1),
  ('Vaishali', '{201010,201012}', 2),
  ('Raj Nagar Extension', '{}', 3);

-- Part quality the customer can pick. Warranty is for touch and function, not
-- physical damage.
create table repair_grades (
  code          text primary key,
  name          text not null,
  blurb         text not null,
  warranty_days int not null check (warranty_days >= 0),
  sort_order    int not null default 0
);
insert into repair_grades (code, name, blurb, warranty_days, sort_order) values
  ('local',    'Local / Compatible', 'Lowest price. Good quality copy part that works like the original.', 90, 1),
  ('oem',      'OEM / High copy',    'Better colours and fit, close to the original.', 90, 2),
  ('original', 'Original',           'Company original part. Best finish and life.', 180, 3);

create table repair_issues (
  id         bigint generated always as identity primary key,
  code       text not null unique,
  name       text not null,
  icon       text not null default 'construct-outline',  -- Ionicons name
  has_grades boolean not null default true,  -- false = one price, no grade choice
  sort_order int not null default 0,
  active     boolean not null default true
);
insert into repair_issues (code, name, icon, has_grades, sort_order) values
  ('screen',   'Screen broken / display', 'phone-portrait-outline', true, 1),
  ('touch',    'Touch not working',       'hand-left-outline',      true, 2),
  ('battery',  'Battery draining fast',   'battery-half-outline',   true, 3),
  ('charging', 'Not charging',            'flash-outline',          true, 4),
  ('speaker',  'Speaker / sound',         'volume-high-outline',    true, 5),
  ('mic',      'Mic not working',         'mic-outline',            true, 6),
  ('camera',   'Camera problem',          'camera-outline',         true, 7),
  ('back',     'Back glass broken',       'albums-outline',         true, 8),
  ('buttons',  'Power / volume buttons',  'radio-button-on-outline', false, 9),
  ('water',    'Water damage',            'water-outline',          false, 10),
  ('software', 'Software / hang / reset', 'code-slash-outline',     false, 11),
  ('other',    'Something else',          'help-circle-outline',    false, 12);

-- Prices. The most specific row wins: model, then brand, then the default
-- (both null). grade is null for issues without grades.
create table repair_rates (
  id        bigint generated always as identity primary key,
  issue_id  bigint not null references repair_issues (id) on delete cascade,
  grade     text references repair_grades (code),
  brand_id  bigint references brands (id) on delete cascade,
  model_id  bigint references models (id) on delete cascade,
  price     numeric(10, 2) not null check (price >= 0),
  part_cost numeric(10, 2) check (part_cost >= 0)
);
create unique index repair_rates_uniq on repair_rates
  (issue_id, coalesce(grade, ''), coalesce(brand_id, 0), coalesce(model_id, 0));

-- Starting default prices (Rs, GST included). Edit them in the admin app.
insert into repair_rates (issue_id, grade, price)
select i.id, g.grade, g.price
  from repair_issues i
  join (values
    ('screen', 'local', 1499), ('screen', 'oem', 2499), ('screen', 'original', 4499),
    ('touch', 'local', 1299), ('touch', 'oem', 2199), ('touch', 'original', 3999),
    ('battery', 'local', 899), ('battery', 'oem', 1199), ('battery', 'original', 1999),
    ('charging', 'local', 499), ('charging', 'oem', 699), ('charging', 'original', 999),
    ('speaker', 'local', 399), ('speaker', 'oem', 599), ('speaker', 'original', 899),
    ('mic', 'local', 399), ('mic', 'oem', 599), ('mic', 'original', 899),
    ('camera', 'local', 799), ('camera', 'oem', 1299), ('camera', 'original', 2299),
    ('back', 'local', 499), ('back', 'oem', 799), ('back', 'original', 1499),
    ('buttons', null, 399), ('water', null, 499), ('software', null, 299), ('other', null, 0)
  ) as g (code, grade, price) on g.code = i.code;

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create table repair_bookings (
  id               bigint generated always as identity primary key,
  booking_no       text generated always as ('AKR-' || lpad(id::text, 6, '0')) stored unique,
  customer_id      uuid references auth.users (id) on delete set null,
  customer_name    text not null,
  customer_phone   text not null,
  model_id         bigint references models (id) on delete set null,
  model_text       text not null,                 -- what the customer saw / typed
  description      text,
  condition        jsonb not null default '{}',   -- {dents, chrome_scratch, back_cracked, display_lines, repaired_before}
  diagnosis        jsonb not null default '{}',   -- answers from the guided check
  photo_paths      text[] not null default '{}',  -- customer photos of the damage
  area_id          bigint not null references repair_areas (id),
  address          jsonb not null,                -- {line, landmark, pin}
  lat              double precision,
  lng              double precision,
  pickup_at        timestamptz,                   -- null = as soon as possible
  status           text not null default 'booked' check (status in (
                     'booked', 'quoted', 'confirmed', 'picked_up', 'on_bench', 'awaiting_approval',
                     'ready', 'out_for_delivery', 'delivered', 'cancelled')),
  visit_fee        numeric(10, 2) not null default 0,
  total            numeric(10, 2) not null default 0,   -- approved items + visit fee
  technician_id    uuid references auth.users (id) on delete set null,
  rider_id         uuid references auth.users (id) on delete set null,
  payment_method   text check (payment_method in ('upi', 'cash', 'card', 'online')),
  payment_status   text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'refunded')),
  terms_accepted_at timestamptz not null,
  live_at          timestamptz,                   -- last frame from the bench camera
  delivered_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index repair_bookings_customer_idx on repair_bookings (customer_id, created_at desc);
create index repair_bookings_status_idx on repair_bookings (status, created_at desc);
create index repair_bookings_tech_idx on repair_bookings (technician_id) where technician_id is not null;
create index repair_bookings_rider_idx on repair_bookings (rider_id) where rider_id is not null;
create trigger repair_bookings_touch before update on repair_bookings
  for each row execute function touch_updated_at();

create table repair_items (
  id            bigint generated always as identity primary key,
  booking_id    bigint not null references repair_bookings (id) on delete cascade,
  issue_id      bigint not null references repair_issues (id),
  grade         text references repair_grades (code),
  price         numeric(10, 2) not null check (price >= 0),
  approved      boolean,            -- null = waiting for the customer
  added_by_tech boolean not null default false,
  note          text,
  created_at    timestamptz not null default now()
);
create index repair_items_booking_idx on repair_items (booking_id);

-- Pickup and delivery codes. Only the customer (and admin) can read them; the
-- rider asks the customer for the code and the database checks it.
create table repair_codes (
  booking_id    bigint primary key references repair_bookings (id) on delete cascade,
  pickup_code   text not null,
  delivery_code text not null
);

create table repair_events (
  id          bigint generated always as identity primary key,
  booking_id  bigint not null references repair_bookings (id) on delete cascade,
  status      text not null,
  note        text,
  photo_paths text[] not null default '{}',
  by_user     uuid default auth.uid(),
  at          timestamptz not null default now()
);
create index repair_events_booking_idx on repair_events (booking_id, at);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table repair_crew     enable row level security;
alter table repair_settings enable row level security;
alter table repair_areas    enable row level security;
alter table repair_grades   enable row level security;
alter table repair_issues   enable row level security;
alter table repair_rates    enable row level security;
alter table repair_bookings enable row level security;
alter table repair_items    enable row level security;
alter table repair_codes    enable row level security;
alter table repair_events   enable row level security;

create function can_see_repair(p_booking bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from repair_bookings b
     where b.id = p_booking
       and (b.customer_id = auth.uid()
            or b.technician_id = auth.uid()
            or b.rider_id = auth.uid()
            or (repair_crew_role() in ('technician', 'camera') and b.status in ('picked_up', 'on_bench', 'awaiting_approval', 'ready'))));
$$;

create policy crew_read  on repair_crew for select using (user_id = auth.uid() or is_admin());
create policy crew_admin on repair_crew for all using (is_admin()) with check (is_admin());

create policy rsettings_read  on repair_settings for select using (true);
create policy rsettings_admin on repair_settings for update using (is_admin()) with check (is_admin());
create policy rareas_read     on repair_areas  for select using (true);
create policy rareas_admin    on repair_areas  for all using (is_admin()) with check (is_admin());
create policy rgrades_read    on repair_grades for select using (true);
create policy rgrades_admin   on repair_grades for all using (is_admin()) with check (is_admin());
create policy rissues_read    on repair_issues for select using (true);
create policy rissues_admin   on repair_issues for all using (is_admin()) with check (is_admin());
create policy rrates_read     on repair_rates  for select using (true);
create policy rrates_admin    on repair_rates  for all using (is_admin()) with check (is_admin());

create policy rbookings_read  on repair_bookings for select using (can_see_repair(id));
create policy ritems_read     on repair_items    for select using (can_see_repair(booking_id));
create policy revents_read    on repair_events   for select using (can_see_repair(booking_id));
create policy rcodes_read     on repair_codes    for select using (
  is_admin() or exists (select 1 from repair_bookings b where b.id = booking_id and b.customer_id = auth.uid()));
-- Bookings, items, codes and events are written only through the functions below.

-- Part cost is the owner's business. Customers and crew read rates without it.
revoke select on repair_rates from anon, authenticated;
grant select (id, issue_id, grade, brand_id, model_id, price) on repair_rates to anon, authenticated;
grant select on repair_settings, repair_areas, repair_grades, repair_issues to anon;
grant select, insert, update, delete on repair_crew, repair_settings, repair_areas, repair_grades,
  repair_issues, repair_bookings, repair_items, repair_codes, repair_events to authenticated;
grant insert, update, delete on repair_rates to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Admin reads part cost through this.
create function repair_rates_admin() returns setof repair_rates
language sql stable security definer set search_path = public as $$
  select * from repair_rates where is_admin();
$$;

-- ---------------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------------
create function repair_price(p_model_id bigint, p_issue_id bigint, p_grade text) returns numeric
language sql stable security definer set search_path = public as $$
  select r.price
    from repair_rates r
    left join models m on m.id = p_model_id
   where r.issue_id = p_issue_id
     and r.grade is not distinct from p_grade
     and (r.model_id = p_model_id or (r.model_id is null and (r.brand_id = m.brand_id or r.brand_id is null)))
   order by (r.model_id is not null) desc, (r.brand_id is not null) desc
   limit 1;
$$;

-- Estimate for the customer before booking. p_items = [{issue_id, grade}].
create function repair_estimate(p_model_id bigint, p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_lines jsonb := '[]';
  v_item  jsonb;
  v_issue repair_issues%rowtype;
  v_grade text;
  v_price numeric;
  v_sum   numeric := 0;
  v_fee   numeric;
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
  select visit_fee into v_fee from repair_settings where id = 1;
  return jsonb_build_object('items', v_lines, 'visit_fee', v_fee, 'total', v_sum + v_fee,
                            'needs_check', exists (select 1 from jsonb_array_elements(v_lines) l
                                                    where (l ->> 'price') is null or (l ->> 'price')::numeric = 0));
end $$;

create function repair_recalc(p_booking bigint) returns void
language sql security definer set search_path = public as $$
  update repair_bookings b
     set total = b.visit_fee + coalesce((select sum(price) from repair_items
                                          where booking_id = b.id and approved is not false), 0)
   where b.id = p_booking;
$$;

-- ---------------------------------------------------------------------------
-- Customer actions
-- ---------------------------------------------------------------------------
-- p = {model_id, model_text, items:[{issue_id, grade}], description, condition, diagnosis,
--      photo_paths, area_id, address:{line, landmark, pin}, lat, lng, pickup_at,
--      name, phone, terms_accepted}
create function book_repair(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_id    bigint;
  v_est   jsonb;
  v_line  jsonb;
  v_model bigint := nullif(p ->> 'model_id', '')::bigint;
  v_text  text := nullif(trim(p ->> 'model_text'), '');
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
begin
  if v_uid is null then raise exception 'Please log in to book'; end if;
  if coalesce((p ->> 'terms_accepted')::boolean, false) is not true then
    raise exception 'Please accept the repair terms';
  end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]')) = 0 then raise exception 'Choose at least one problem'; end if;
  if not exists (select 1 from repair_areas where id = (p ->> 'area_id')::bigint and active) then
    raise exception 'Sorry, we do not serve this area yet';
  end if;
  if coalesce(trim(p -> 'address' ->> 'line'), '') = '' then raise exception 'Enter your address'; end if;
  v_phone := right(v_phone, 10);
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Enter your name'; end if;
  if v_model is not null then
    select b.name || ' ' || m.name into v_text from models m join brands b on b.id = m.brand_id where m.id = v_model;
    if v_text is null then raise exception 'Unknown phone model'; end if;
  end if;
  if v_text is null then raise exception 'Choose or type your phone model'; end if;

  v_est := repair_estimate(v_model, p -> 'items');

  insert into repair_bookings (customer_id, customer_name, customer_phone, model_id, model_text, description,
                               condition, diagnosis, photo_paths, area_id, address, lat, lng, pickup_at,
                               visit_fee, terms_accepted_at)
  values (v_uid, left(trim(p ->> 'name'), 80), v_phone, v_model, left(v_text, 120), left(p ->> 'description', 2000),
          coalesce(p -> 'condition', '{}'), coalesce(p -> 'diagnosis', '{}'),
          coalesce(array(select jsonb_array_elements_text(p -> 'photo_paths')), '{}'),
          (p ->> 'area_id')::bigint, p -> 'address',
          nullif(p ->> 'lat', '')::double precision, nullif(p ->> 'lng', '')::double precision,
          nullif(p ->> 'pickup_at', '')::timestamptz, (v_est ->> 'visit_fee')::numeric, now())
  returning id into v_id;

  -- Estimated lines are already accepted by the customer; a zero or missing
  -- price means "technician will check", which admin fills in with a quote.
  for v_line in select * from jsonb_array_elements(v_est -> 'items') loop
    insert into repair_items (booking_id, issue_id, grade, price, approved)
    values (v_id, (v_line ->> 'issue_id')::bigint, v_line ->> 'grade', coalesce((v_line ->> 'price')::numeric, 0), true);
  end loop;

  insert into repair_codes (booking_id, pickup_code, delivery_code)
  values (v_id, lpad((floor(random() * 10000))::int::text, 4, '0'), lpad((floor(random() * 10000))::int::text, 4, '0'));
  perform repair_recalc(v_id);
  insert into repair_events (booking_id, status, note) values (v_id, 'booked', 'Booking received');
  return v_id;
end $$;

-- Customer answers a quote (admin's price, or extra work found on the bench).
create function repair_respond(p_booking bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  b repair_bookings%rowtype;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found or (b.customer_id is distinct from auth.uid() and not is_admin()) then
    raise exception 'Booking not found';
  end if;
  if b.status = 'quoted' then
    if p_approve then
      update repair_items set approved = true where booking_id = b.id and approved is null;
      update repair_bookings set status = 'confirmed' where id = b.id;
      insert into repair_events (booking_id, status, note) values (b.id, 'confirmed', 'Customer accepted the price');
    else
      update repair_bookings set status = 'cancelled' where id = b.id;
      insert into repair_events (booking_id, status, note) values (b.id, 'cancelled', 'Customer declined the price');
    end if;
  elsif b.status = 'awaiting_approval' then
    update repair_items set approved = p_approve where booking_id = b.id and approved is null;
    update repair_bookings set status = 'on_bench' where id = b.id;
    insert into repair_events (booking_id, status, note)
    values (b.id, 'on_bench', case when p_approve then 'Customer approved the extra work'
                                   else 'Customer said no to the extra work' end);
  else
    raise exception 'Nothing to approve right now';
  end if;
  perform repair_recalc(b.id);
end $$;

create function repair_cancel(p_booking bigint, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  b repair_bookings%rowtype;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found or (b.customer_id is distinct from auth.uid() and not is_admin()) then
    raise exception 'Booking not found';
  end if;
  if b.status not in ('booked', 'quoted', 'confirmed') and not is_admin() then
    raise exception 'The phone is already picked up. Please call us to cancel.';
  end if;
  if b.status in ('delivered', 'cancelled') then raise exception 'This booking is already closed'; end if;
  update repair_bookings set status = 'cancelled' where id = b.id;
  insert into repair_events (booking_id, status, note) values (b.id, 'cancelled', coalesce(nullif(trim(p_reason), ''), 'Cancelled'));
end $$;

-- ---------------------------------------------------------------------------
-- Admin actions
-- ---------------------------------------------------------------------------
-- Send a price to the customer. p_items = [{issue_id, grade, price, note}] replaces
-- the list. With p_confirm the price is final and the booking is confirmed.
create function repair_set_quote(p_booking bigint, p_items jsonb, p_visit_fee numeric, p_confirm boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare
  b repair_bookings%rowtype;
  v jsonb;
begin
  if not is_admin() then raise exception 'Only admin can set prices'; end if;
  select * into b from repair_bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('booked', 'quoted', 'confirmed') then
    raise exception 'The phone is already with us. Ask the technician to add extra work instead.';
  end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then raise exception 'Add at least one item'; end if;
  delete from repair_items where booking_id = b.id;
  for v in select * from jsonb_array_elements(p_items) loop
    if (v ->> 'price')::numeric is null or (v ->> 'price')::numeric < 0 then raise exception 'Enter a price for every item'; end if;
    insert into repair_items (booking_id, issue_id, grade, price, approved, note)
    values (b.id, (v ->> 'issue_id')::bigint, nullif(v ->> 'grade', ''), (v ->> 'price')::numeric,
            case when p_confirm then true else null end, nullif(trim(v ->> 'note'), ''));
  end loop;
  update repair_bookings set visit_fee = greatest(coalesce(p_visit_fee, 0), 0),
                             status = case when p_confirm then 'confirmed' else 'quoted' end
   where id = b.id;
  perform repair_recalc(b.id);
  insert into repair_events (booking_id, status, note)
  values (b.id, case when p_confirm then 'confirmed' else 'quoted' end,
          case when p_confirm then 'Price confirmed' else 'Price sent for your approval' end);
end $$;

create function repair_assign(p_booking bigint, p_technician uuid, p_rider uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only admin can assign'; end if;
  if p_technician is not null and not exists (select 1 from repair_crew where user_id = p_technician and role = 'technician' and active) then
    raise exception 'That person is not an active technician';
  end if;
  if p_rider is not null and not exists (select 1 from repair_crew where user_id = p_rider and role = 'rider' and active) then
    raise exception 'That person is not an active rider';
  end if;
  update repair_bookings set technician_id = p_technician, rider_id = p_rider where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
end $$;

-- Add a crew member by the mobile number they signed up with in the Staff app.
create function repair_add_crew(p_phone text, p_name text, p_role text) returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare
  v_digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_uid uuid;
begin
  if not is_admin() then raise exception 'Only admin can add crew'; end if;
  if p_role not in ('technician', 'rider', 'camera') then raise exception 'Unknown role'; end if;
  select id into v_uid from auth.users where email = '91' || v_digits || '@customers.akmobifix.in';
  if v_uid is null then
    raise exception 'No account for %. Ask them to open the Staff app and create an account first.', v_digits;
  end if;
  insert into repair_crew (user_id, name, phone, role) values (v_uid, coalesce(nullif(trim(p_name), ''), v_digits), v_digits, p_role)
  on conflict (user_id) do update set name = excluded.name, role = excluded.role, phone = excluded.phone, active = true;
  return v_uid;
end $$;

-- ---------------------------------------------------------------------------
-- Crew actions
-- ---------------------------------------------------------------------------
-- Rider at the door: the customer reads out the code from their app.
create function repair_handover(p_booking bigint, p_kind text, p_code text, p_photo_paths text[] default '{}',
                                p_payment_method text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  b repair_bookings%rowtype;
  c repair_codes%rowtype;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found or not (is_admin() or b.rider_id = auth.uid()) then raise exception 'Booking not found'; end if;
  select * into c from repair_codes where booking_id = b.id;
  if p_kind = 'pickup' then
    if b.status <> 'confirmed' then raise exception 'This booking is not ready for pickup'; end if;
    if p_code is distinct from c.pickup_code then raise exception 'Wrong code. Ask the customer for the pickup code in their app.'; end if;
    if coalesce(array_length(p_photo_paths, 1), 0) < 2 then raise exception 'Take at least 2 photos of the phone first'; end if;
    update repair_bookings set status = 'picked_up' where id = b.id;
    insert into repair_events (booking_id, status, note, photo_paths)
    values (b.id, 'picked_up', 'Phone picked up and sealed', p_photo_paths);
  elsif p_kind = 'delivery' then
    if b.status <> 'out_for_delivery' then raise exception 'This phone is not out for delivery'; end if;
    if p_code is distinct from c.delivery_code then raise exception 'Wrong code. Ask the customer for the delivery code in their app.'; end if;
    if coalesce(p_payment_method, '') not in ('upi', 'cash', 'card', 'online') then raise exception 'Choose how the customer paid'; end if;
    update repair_bookings set status = 'delivered', payment_method = p_payment_method, payment_status = 'paid',
                               delivered_at = now()
     where id = b.id;
    insert into repair_events (booking_id, status, note, photo_paths)
    values (b.id, 'delivered', 'Delivered and paid by ' || p_payment_method, coalesce(p_photo_paths, '{}'));
  else
    raise exception 'Unknown handover';
  end if;
end $$;

-- Move a job forward. Allowed steps depend on who is asking.
create function repair_advance(p_booking bigint, p_status text, p_note text default null, p_photo_paths text[] default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare
  b      repair_bookings%rowtype;
  v_role text := repair_crew_role();
  v_ok   boolean;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  v_ok := case
    when is_admin() then p_status in ('picked_up', 'on_bench', 'ready', 'out_for_delivery')
    when v_role = 'technician' then
      (b.status = 'picked_up' and p_status = 'on_bench')
      or (b.status = 'on_bench' and p_status = 'ready' and b.technician_id = auth.uid())
    when v_role = 'rider' then b.rider_id = auth.uid() and b.status = 'ready' and p_status = 'out_for_delivery'
    else false end;
  if not v_ok then raise exception 'You cannot move this job to % now', p_status; end if;
  if p_status = 'ready' and exists (select 1 from repair_items where booking_id = b.id and approved is null) then
    raise exception 'Wait for the customer to answer the extra work first';
  end if;
  update repair_bookings
     set status = p_status,
         technician_id = case when p_status = 'on_bench' and v_role = 'technician' then auth.uid() else technician_id end
   where id = b.id;
  insert into repair_events (booking_id, status, note, photo_paths)
  values (b.id, p_status, nullif(trim(p_note), ''), coalesce(p_photo_paths, '{}'));
end $$;

-- Technician found more to fix. p_items = [{issue_id, grade, price, note}].
create function repair_add_work(p_booking bigint, p_items jsonb, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  b repair_bookings%rowtype;
  v jsonb;
begin
  select * into b from repair_bookings where id = p_booking for update;
  if not found or not (is_admin() or (repair_crew_role() = 'technician' and b.technician_id = auth.uid())) then
    raise exception 'Booking not found';
  end if;
  if b.status <> 'on_bench' then raise exception 'Extra work can be added only while the phone is on the bench'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then raise exception 'Add at least one item'; end if;
  for v in select * from jsonb_array_elements(p_items) loop
    if (v ->> 'price')::numeric is null or (v ->> 'price')::numeric < 0 then raise exception 'Enter a price for every item'; end if;
    insert into repair_items (booking_id, issue_id, grade, price, approved, added_by_tech, note)
    values (b.id, (v ->> 'issue_id')::bigint, nullif(v ->> 'grade', ''), (v ->> 'price')::numeric, null, true,
            nullif(trim(v ->> 'note'), ''));
  end loop;
  update repair_bookings set status = 'awaiting_approval' where id = b.id;
  insert into repair_events (booking_id, status, note)
  values (b.id, 'awaiting_approval', coalesce(nullif(trim(p_note), ''), 'Technician found more to fix'));
end $$;

-- Bench camera: mark that a fresh frame was uploaded.
create function repair_live_ping(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_admin() or repair_crew_role() in ('camera', 'technician')) then raise exception 'Not allowed'; end if;
  update repair_bookings set live_at = now() where id = p_booking and status in ('on_bench', 'awaiting_approval');
end $$;

-- Functions are the only way to write; take them away from visitors.
revoke execute on function book_repair(jsonb) from public, anon;
revoke execute on function repair_respond(bigint, boolean) from public, anon;
revoke execute on function repair_cancel(bigint, text) from public, anon;
revoke execute on function repair_set_quote(bigint, jsonb, numeric, boolean) from public, anon;
revoke execute on function repair_assign(bigint, uuid, uuid) from public, anon;
revoke execute on function repair_add_crew(text, text, text) from public, anon;
revoke execute on function repair_handover(bigint, text, text, text[], text) from public, anon;
revoke execute on function repair_advance(bigint, text, text, text[]) from public, anon;
revoke execute on function repair_add_work(bigint, jsonb, text) from public, anon;
revoke execute on function repair_live_ping(bigint) from public, anon;
revoke execute on function repair_recalc(bigint) from public, anon, authenticated;
revoke execute on function repair_rates_admin() from public, anon;
grant execute on function book_repair(jsonb), repair_respond(bigint, boolean), repair_cancel(bigint, text),
  repair_set_quote(bigint, jsonb, numeric, boolean), repair_assign(bigint, uuid, uuid),
  repair_add_crew(text, text, text), repair_handover(bigint, text, text, text[], text),
  repair_advance(bigint, text, text, text[]), repair_add_work(bigint, jsonb, text),
  repair_live_ping(bigint), repair_rates_admin() to authenticated;
grant execute on function repair_estimate(bigint, jsonb), repair_price(bigint, bigint, text) to anon, authenticated;
grant execute on function can_see_repair(bigint), repair_crew_role() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photos and the live bench frames: private bucket, folder = booking id.
--   <booking id>/live.jpg        latest bench camera frame
--   <booking id>/<anything>.jpg  pickup / damage photos
-- Customer photos taken before booking go in new/<user id>/...
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('repair-media', 'repair-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function repair_media_ok(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_first text := split_part(p_name, '/', 1);
  v_id    bigint;
begin
  if v_first = 'new' then
    return split_part(p_name, '/', 2) = auth.uid()::text or is_admin();
  end if;
  if v_first !~ '^[0-9]+$' then return false; end if;
  v_id := v_first::bigint;
  if not p_write then return can_see_repair(v_id); end if;
  return is_admin() or exists (
    select 1 from repair_bookings b where b.id = v_id
       and (b.rider_id = auth.uid() or b.technician_id = auth.uid()
            or (repair_crew_role() in ('camera', 'technician') and b.status in ('on_bench', 'awaiting_approval'))));
end $$;
grant execute on function repair_media_ok(text, boolean) to authenticated;

create policy repair_media_read on storage.objects for select
  using (bucket_id = 'repair-media' and repair_media_ok(name, false));
create policy repair_media_insert on storage.objects for insert
  with check (bucket_id = 'repair-media' and repair_media_ok(name, true));
create policy repair_media_update on storage.objects for update
  using (bucket_id = 'repair-media' and repair_media_ok(name, true));
-- Phone brands and models. Made by scripts/build_models_sql.py from data/models.txt.
-- Safe to run again.
with src (brand, ord, models) as (values
  ('Samsung', 1, 'Galaxy A01|Galaxy A01 Core|Galaxy A02|Galaxy A02s|Galaxy A03|Galaxy A03 Core|Galaxy A03s|Galaxy A04|Galaxy A04e|Galaxy A04s|Galaxy A05|Galaxy A05s|Galaxy A06|Galaxy A06 5G|Galaxy A07|Galaxy A10|Galaxy A10s|Galaxy A11|Galaxy A12|Galaxy A13|Galaxy A13 5G|Galaxy A14|Galaxy A14 5G|Galaxy A15|Galaxy A15 5G|Galaxy A16|Galaxy A16 5G|Galaxy A17 5G|Galaxy A20|Galaxy A20s|Galaxy A21|Galaxy A21s|Galaxy A22|Galaxy A22 5G|Galaxy A23|Galaxy A23 5G|Galaxy A24|Galaxy A25 5G|Galaxy A26 5G|Galaxy A30|Galaxy A30s|Galaxy A31|Galaxy A32|Galaxy A33 5G|Galaxy A34 5G|Galaxy A35 5G|Galaxy A36 5G|Galaxy A50|Galaxy A50s|Galaxy A51|Galaxy A52|Galaxy A52s 5G|Galaxy A53 5G|Galaxy A54 5G|Galaxy A55 5G|Galaxy A56 5G|Galaxy A70|Galaxy A71|Galaxy A72|Galaxy A73 5G|Galaxy A80|Galaxy M01|Galaxy M02|Galaxy M02s|Galaxy M04|Galaxy M05|Galaxy M06 5G|Galaxy M10|Galaxy M11|Galaxy M12|Galaxy M13|Galaxy M14 5G|Galaxy M15 5G|Galaxy M16 5G|Galaxy M21|Galaxy M30|Galaxy M30s|Galaxy M31|Galaxy M31s|Galaxy M32|Galaxy M33 5G|Galaxy M34 5G|Galaxy M35 5G|Galaxy M36 5G|Galaxy M40|Galaxy M42 5G|Galaxy M51|Galaxy M52 5G|Galaxy M53 5G|Galaxy M55 5G|Galaxy M55s 5G|Galaxy M56 5G|Galaxy M62|Galaxy F05|Galaxy F06 5G|Galaxy F12|Galaxy F13|Galaxy F14 5G|Galaxy F15 5G|Galaxy F16 5G|Galaxy F22|Galaxy F23 5G|Galaxy F34 5G|Galaxy F36 5G|Galaxy F41|Galaxy F54 5G|Galaxy F55 5G|Galaxy F62|Galaxy S9|Galaxy S9 Plus|Galaxy S10|Galaxy S10 Plus|Galaxy S10e|Galaxy S20|Galaxy S20 FE|Galaxy S20 Plus|Galaxy S20 Ultra|Galaxy S21|Galaxy S21 FE|Galaxy S21 Plus|Galaxy S21 Ultra|Galaxy S22|Galaxy S22 Plus|Galaxy S22 Ultra|Galaxy S23|Galaxy S23 FE|Galaxy S23 Plus|Galaxy S23 Ultra|Galaxy S24|Galaxy S24 FE|Galaxy S24 Plus|Galaxy S24 Ultra|Galaxy S25|Galaxy S25 Edge|Galaxy S25 FE|Galaxy S25 Plus|Galaxy S25 Ultra|Galaxy J2 Core|Galaxy J4 Plus|Galaxy J6|Galaxy J6 Plus|Galaxy J7 Nxt|Galaxy J7 Prime|Galaxy J7 Pro|Galaxy J8|Galaxy Note 10|Galaxy Note 10 Lite|Galaxy Note 10 Plus|Galaxy Note 20|Galaxy Note 20 Ultra'),
  ('Redmi', 2, '4A|5|5A|6|6 Pro|6A|7|7A|8|8A|8A Dual|9|9 Power|9 Prime|9A|9C|9i|10|10 Power|10 Prime|10A|11 Prime|12|12 5G|12C|13 5G|13C|13C 5G|14C 5G|15 5G|A1|A2|A3|A4 5G|A5|Y1|Y2|Y3|Note 3|Note 4|Note 5|Note 5 Pro|Note 6 Pro|Note 7|Note 7 Pro|Note 7S|Note 8|Note 8 Pro|Note 9|Note 9 Pro|Note 9 Pro Max|Note 10|Note 10 Pro|Note 10 Pro Max|Note 10S|Note 10T 5G|Note 11|Note 11 Pro|Note 11 Pro Plus 5G|Note 11S|Note 11T 5G|Note 12|Note 12 5G|Note 12 Pro 5G|Note 12 Pro Plus 5G|Note 13 5G|Note 13 Pro 5G|Note 13 Pro Plus 5G|Note 14 5G|Note 14 Pro 5G|Note 14 Pro Plus 5G|K20|K20 Pro'),
  ('Vivo', 3, 'Y01|Y02|Y02s|Y03|Y11|Y12|Y12s|Y15|Y15c|Y15s|Y16|Y17|Y17s|Y18|Y18e|Y19|Y19s|Y20|Y20G|Y20i|Y21|Y21T|Y21s|Y22|Y27|Y28 5G|Y29 5G|Y30|Y31|Y33T|Y33s|Y35|Y36|Y39 5G|Y51|Y53|Y53s|Y55|Y56 5G|Y58 5G|Y66|Y71|Y72 5G|Y73|Y75 5G|Y81|Y83|Y90|Y91|Y91i|Y93|Y95|Y100|Y200 5G|Y300 5G|Y400 5G|T1 5G|T1 Pro 5G|T2 5G|T2x 5G|T3 5G|T3 Lite 5G|T3 Pro 5G|T3 Ultra|T3x 5G|T4 5G|T4 Lite 5G|T4 Ultra|T4x 5G|V9|V11 Pro|V15|V15 Pro|V17|V17 Pro|V19|V20|V21 5G|V23 5G|V25|V27|V27 Pro|V29|V29 Pro|V29e|V30|V30 Pro|V40|V40 Pro|V40e|V50|V50e|S1|S1 Pro|U10|U20|Z1 Pro|Z1x|X60|X70 Pro|X80|X90|X100|X200'),
  ('Oppo', 4, 'A1k|A3 5G|A3 Pro 5G|A3s|A3x 5G|A5|A5 2020|A5 Pro 5G|A5s|A7|A9|A9 2020|A11k|A12|A15|A15s|A16|A16k|A17|A17k|A18|A31|A33|A37|A38|A53|A53s 5G|A54|A55|A57|A58|A59 5G|A71|A74 5G|A76|A77|A77s|A78 5G|A79 5G|A83|F1s|F3|F5|F7|F9|F9 Pro|F11|F11 Pro|F15|F17|F17 Pro|F19|F19 Pro|F21 Pro|F23 5G|F25 Pro 5G|F27 5G|F27 Pro Plus|F29 5G|F29 Pro|K1|K10|K12x 5G|K13 5G|Reno 2F|Reno 3 Pro|Reno 5|Reno 5 Pro|Reno 6|Reno 6 Pro|Reno 7|Reno 7 Pro|Reno 8|Reno 8 Pro|Reno 8T|Reno 10 5G|Reno 10 Pro|Reno 11 5G|Reno 11 Pro|Reno 12 5G|Reno 12 Pro|Reno 13 5G|Reno 13 Pro|Reno 14 5G'),
  ('Realme', 5, '2|2 Pro|3|3 Pro|3i|5|5 Pro|5i|5s|6|6 Pro|6i|7|7 Pro|7i|8|8 5G|8 Pro|8i|9|9 5G|9 Pro 5G|9 Pro Plus|9i|10|10 Pro 5G|10 Pro Plus 5G|11 5G|11 Pro 5G|11 Pro Plus 5G|11x 5G|12 5G|12 Plus 5G|12 Pro 5G|12 Pro Plus 5G|12x 5G|13 5G|13 Plus 5G|13 Pro 5G|13 Pro Plus 5G|14 Pro 5G|14 Pro Plus 5G|14x 5G|15 5G|15 Pro 5G|C1|C2|C3|C11|C11 2021|C12|C15|C20|C21|C21Y|C25|C25Y|C30|C31|C33|C35|C51|C53|C55|C61|C63|C65 5G|C67 5G|Narzo 10|Narzo 10A|Narzo 20|Narzo 20 Pro|Narzo 20A|Narzo 30|Narzo 30A|Narzo 50|Narzo 50A|Narzo 50i|Narzo 60 5G|Narzo 70 5G|Narzo 70 Pro 5G|Narzo 70x 5G|Narzo N53|Narzo N55|Narzo N61|Narzo N63|Narzo N65 5G|X|X2|X7|XT|GT Master Edition|P1 5G|P1 Pro 5G|P2 Pro 5G|P3 5G|P3 Pro 5G|P3x 5G|GT 2|GT 6T|GT Neo 3'),
  ('Apple', 6, 'iPhone 5s|iPhone 6|iPhone 6 Plus|iPhone 6s|iPhone 6s Plus|iPhone 7|iPhone 7 Plus|iPhone 8|iPhone 8 Plus|iPhone SE 2020|iPhone SE 2022|iPhone X|iPhone XR|iPhone XS|iPhone XS Max|iPhone 11|iPhone 11 Pro|iPhone 11 Pro Max|iPhone 12|iPhone 12 Mini|iPhone 12 Pro|iPhone 12 Pro Max|iPhone 13|iPhone 13 Mini|iPhone 13 Pro|iPhone 13 Pro Max|iPhone 14|iPhone 14 Plus|iPhone 14 Pro|iPhone 14 Pro Max|iPhone 15|iPhone 15 Plus|iPhone 15 Pro|iPhone 15 Pro Max|iPhone 16|iPhone 16 Plus|iPhone 16 Pro|iPhone 16 Pro Max|iPhone 16e|iPhone 17|iPhone 17 Pro|iPhone 17 Pro Max|iPhone Air'),
  ('OnePlus', 7, '3|3T|5|5T|6|6T|7|7 Pro|7T|7T Pro|8|8 Pro|8T|9|9 Pro|9R|9RT|10 Pro|10R|10T|11|11R|12|12R|13|13R|Nord|Nord 2|Nord 2T|Nord 3|Nord 4|Nord 5|Nord CE|Nord CE 2|Nord CE 2 Lite 5G|Nord CE 3|Nord CE 3 Lite 5G|Nord CE 4|Nord CE 4 Lite 5G|Nord CE 5'),
  ('Poco', 8, 'C3|C31|C50|C51|C55|C61|C65|C71|C75 5G|M2|M2 Pro|M3|M3 Pro 5G|M4 5G|M4 Pro|M5|M6 5G|M6 Pro 5G|M7 5G|M7 Pro 5G|X2|X3|X3 Pro|X4 Pro 5G|X5 5G|X5 Pro 5G|X6 5G|X6 Pro 5G|X7 5G|X7 Pro 5G|F1|F4 5G|F5|F6|F7'),
  ('Motorola', 9, 'Moto G05|Moto G13|Moto G14|Moto G22|Moto G24|Moto G24 Power|Moto G30|Moto G31|Moto G32|Moto G34 5G|Moto G35 5G|Moto G40 Fusion|Moto G42|Moto G45 5G|Moto G51|Moto G52|Moto G54 5G|Moto G60|Moto G62|Moto G64 5G|Moto G71 5G|Moto G72|Moto G73 5G|Moto G84 5G|Moto G85 5G|Moto E7 Plus|Moto E13|Moto E32|Moto E40|Moto Edge 20|Moto Edge 30|Moto Edge 40|Moto Edge 40 Neo|Moto Edge 50|Moto Edge 50 Fusion|Moto Edge 50 Neo|Moto Edge 50 Pro|Moto Edge 60 Fusion|Moto Edge 60 Pro'),
  ('Infinix', 10, 'Hot 8|Hot 9|Hot 10|Hot 10 Play|Hot 11|Hot 11s|Hot 12|Hot 12 Play|Hot 20 5G|Hot 30|Hot 30i|Hot 40|Hot 40i|Hot 50 5G|Smart 4|Smart 5|Smart 6|Smart 7|Smart 8|Note 10|Note 12|Note 30 5G|Note 40 5G|Zero 5G|Zero 30 5G|GT 20 Pro'),
  ('Tecno', 11, 'Spark 7|Spark 8|Spark 8 Pro|Spark 9|Spark 10|Spark 10 Pro|Spark 20|Spark 20 Pro|Spark 20C|Spark Go 2022|Spark Go 2023|Spark Go 2024|Pop 5|Pop 7|Pop 8|Pop 9|Pova 2|Pova 3|Pova 4|Pova 5|Pova 5 Pro|Pova 6 Pro|Camon 16|Camon 18|Camon 19|Camon 20|Camon 30|Pova Neo'),
  ('Xiaomi', 12, 'Mi A1|Mi A2|Mi A3|Mi 10i|Mi 11X|Mi 11 Lite|11 Lite NE 5G|11i|11T Pro|12 Pro|13 Pro|14|14 Civi'),
  ('iQOO', 13, 'Z5|Z6|Z6 Lite 5G|Z6 Pro|Z7|Z7s|Z7 Pro|Z9|Z9x|Z9s|Z10|Z10x|Neo 6|Neo 7|Neo 7 Pro|Neo 9 Pro|Neo 10R|7|9|11|12|13'),
  ('Nothing', 14, 'Phone 1|Phone 2|Phone 2a|Phone 3a|Phone 3a Pro|Phone 3|CMF Phone 1'),
  ('Google', 15, 'Pixel 3a|Pixel 4a|Pixel 6|Pixel 6a|Pixel 6 Pro|Pixel 7|Pixel 7a|Pixel 7 Pro|Pixel 8|Pixel 8a|Pixel 8 Pro|Pixel 9|Pixel 9a|Pixel 9 Pro|Pixel 9 Pro XL'),
  ('Nokia', 16, 'C12|C32|G21|G42 5G|5.4|6.1 Plus|7.2'),
  ('Lava', 17, 'Agni 2|Agni 3|Blaze 5G|Storm 5G|Yuva 3|O2'),
  ('Itel', 18, 'A70|P55|S23')
), b as (
  insert into brands (name, sort_order) select brand, ord from src
  on conflict (name) do update set sort_order = excluded.sort_order
  returning id, name
)
insert into models (brand_id, name, sort_order)
select b.id, m.name, m.ord
  from src
  join b on b.name = src.brand
  cross join lateral unnest(string_to_array(src.models, '|')) with ordinality as m (name, ord)
on conflict (brand_id, name) do nothing;

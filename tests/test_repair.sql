-- End-to-end checks of the repair rules. Run with tests/run_tests.sh.
\set ON_ERROR_STOP on
set timezone = 'Asia/Kolkata';
\o /dev/null
grant usage on schema public, auth to authenticated, anon;
grant execute on all functions in schema auth to authenticated, anon;

-- a = owner (admin), c = customer, d = another customer,
-- t = technician, r = rider, k = bench camera phone
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ron@example.com'),
  ('00000000-0000-0000-0000-00000000000c', '919800000001@customers.akmobifix.in'),
  ('00000000-0000-0000-0000-00000000000d', '919800000002@customers.akmobifix.in'),
  ('00000000-0000-0000-0000-00000000000e', '919800000003@customers.akmobifix.in'),
  ('00000000-0000-0000-0000-00000000000f', '919800000004@customers.akmobifix.in'),
  ('00000000-0000-0000-0000-000000000010', '919800000005@customers.akmobifix.in');
insert into admins (user_id, name, role) values ('00000000-0000-0000-0000-00000000000a', 'Ron', 'owner');

create temp table t (name text, ok boolean);
grant all on t to authenticated, anon;
create function pg_temp.check(n text, ok boolean) returns void language sql as
  $$ insert into t values (n, coalesce(ok, false)) $$;
create function pg_temp.fails(n text, sql text, msg text default null) returns void language plpgsql as $$
begin
  execute sql;
  insert into t values (n, false);
exception when others then
  insert into t values (n, msg is null or sqlerrm ilike '%' || msg || '%');
end $$;
create function pg_temp.as_user(u text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', u, false) $$;

create temp table ids (k text primary key, v bigint);
grant all on ids to authenticated, anon;

select pg_temp.check('phone models loaded', (select count(*) from models) = 796 and (select count(*) from brands) = 18);
select pg_temp.check('three launch areas', (select count(*) from repair_areas where active) = 3);

-- ---------------------------------------------------------------------------
-- Visitor: can see prices and get an estimate, cannot book or see part cost.
-- ---------------------------------------------------------------------------
reset role;
update repair_rates set part_cost = 500 where grade = 'local' and model_id is null and brand_id is null
   and issue_id = (select id from repair_issues where code = 'screen');
insert into repair_rates (issue_id, grade, model_id, price)
select i.id, 'local', m.id, 1999 from repair_issues i, models m join brands b on b.id = m.brand_id
 where i.code = 'screen' and b.name = 'Samsung' and m.name = 'Galaxy A14';
insert into repair_rates (issue_id, grade, brand_id, price)
select i.id, 'local', b.id, 1799 from repair_issues i, brands b where i.code = 'screen' and b.name = 'Samsung';
insert into ids select 'a14', m.id from models m join brands b on b.id = m.brand_id where b.name = 'Samsung' and m.name = 'Galaxy A14';
insert into ids select 'a15', m.id from models m join brands b on b.id = m.brand_id where b.name = 'Samsung' and m.name = 'Galaxy A15';
insert into ids select 'redmi', m.id from models m join brands b on b.id = m.brand_id where b.name = 'Redmi' and m.name = '9A';
insert into ids select 'screen', id from repair_issues where code = 'screen';
insert into ids select 'battery', id from repair_issues where code = 'battery';
insert into ids select 'water', id from repair_issues where code = 'water';
insert into ids select 'other', id from repair_issues where code = 'other';
insert into ids select 'indirapuram', id from repair_areas where name = 'Indirapuram';

set role anon;
select pg_temp.as_user('');
select pg_temp.check('visitor sees issues and grades', (select count(*) from repair_issues) = 12 and (select count(*) from repair_grades) = 3);
select pg_temp.fails('visitor cannot read part cost', 'select part_cost from repair_rates');
select pg_temp.check('model price beats brand and default',
  (repair_estimate((select v from ids where k = 'a14'), jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'screen'), 'grade', 'local'))) -> 'items' -> 0 ->> 'price')::numeric = 1999);
select pg_temp.check('brand price beats default',
  (repair_estimate((select v from ids where k = 'a15'), jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'screen'), 'grade', 'local'))) -> 'items' -> 0 ->> 'price')::numeric = 1799);
select pg_temp.check('default price, visit fee in total',
  (select (e -> 'items' -> 0 ->> 'price')::numeric = 1499 and (e ->> 'total')::numeric = 1499 + 99
     from repair_estimate((select v from ids where k = 'redmi'), jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'screen'), 'grade', 'local'))) e));
select pg_temp.check('issue without grades ignores grade',
  (select e -> 'items' -> 0 ->> 'grade' is null and (e -> 'items' -> 0 ->> 'price')::numeric = 499
     from repair_estimate(null, jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'water'), 'grade', 'original'))) e));
select pg_temp.check('"something else" needs a check',
  (repair_estimate(null, jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'other')))) ->> 'needs_check')::boolean);
select pg_temp.fails('visitor cannot book', 'select book_repair(''{}''::jsonb)');
reset role;

-- ---------------------------------------------------------------------------
-- Customer books
-- ---------------------------------------------------------------------------
create temp table req as select jsonb_build_object(
  'model_id', (select v from ids where k = 'a14'),
  'items', jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'screen'), 'grade', 'local'),
                             jsonb_build_object('issue_id', (select v from ids where k = 'battery'), 'grade', 'oem')),
  'description', 'Dropped it, screen black',
  'condition', jsonb_build_object('dents', true, 'display_lines', false),
  'area_id', (select v from ids where k = 'indirapuram'),
  'address', jsonb_build_object('line', 'Flat 12, Shipra Suncity', 'landmark', 'Near park'),
  'name', 'Asha', 'phone', '+91 98000 00001', 'terms_accepted', true) as p;
grant select on req to authenticated;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.fails('terms must be accepted', 'select book_repair((select p from req) || ''{"terms_accepted": false}'')', 'terms');
select pg_temp.fails('area must be served', 'select book_repair((select p from req) || ''{"area_id": 999}'')', 'area');
select pg_temp.fails('needs a problem', 'select book_repair((select p from req) || ''{"items": []}'')', 'problem');
insert into ids select 'b1', book_repair((select p from req));
select pg_temp.check('booking total = items + visit fee', (select total from repair_bookings where id = (select v from ids where k = 'b1')) = 1999 + 1199 + 99);
select pg_temp.check('model name filled in by database', (select model_text from repair_bookings where id = (select v from ids where k = 'b1')) = 'Samsung Galaxy A14');
select pg_temp.check('phone cleaned to 10 digits', (select customer_phone from repair_bookings where id = (select v from ids where k = 'b1')) = '9800000001');
select pg_temp.check('customer sees own codes', (select count(*) from repair_codes) = 1);
select pg_temp.check('first event logged', (select count(*) from repair_events where booking_id = (select v from ids where k = 'b1')) = 1);
update repair_bookings set total = 1;
select pg_temp.check('customer cannot change bookings directly', (select total from repair_bookings where id = (select v from ids where k = 'b1')) = 3297);

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check('other customer sees nothing', (select count(*) from repair_bookings) = 0 and (select count(*) from repair_codes) = 0);
select pg_temp.fails('other customer cannot cancel', 'select repair_cancel((select v from ids where k = ''b1''))', 'not found');
select pg_temp.fails('customer cannot add crew', 'select repair_add_crew(''9800000003'', ''Tech'', ''technician'')', 'admin');
reset role;

-- ---------------------------------------------------------------------------
-- Admin adds crew, quotes and assigns
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select repair_add_crew('9800000003', 'Imran', 'technician');
select repair_add_crew('+91 98000 00004', 'Vikas', 'rider');
select repair_add_crew('9800000005', 'Bench phone', 'camera');
select pg_temp.fails('crew needs an account', 'select repair_add_crew(''9123456789'', ''X'', ''rider'')', 'No account');
select pg_temp.check('admin reads part cost', (select count(*) from repair_rates_admin() where part_cost = 500) = 1);
select repair_set_quote((select v from ids where k = 'b1'),
  jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'screen'), 'grade', 'local', 'price', 1899)), 0);
select pg_temp.check('quote waits for customer', (select status = 'quoted' and total = 1899 from repair_bookings where id = (select v from ids where k = 'b1')));
select pg_temp.fails('rider must be a rider', 'select repair_assign((select v from ids where k = ''b1''), null, ''00000000-0000-0000-0000-00000000000e'')', 'rider');
select repair_assign((select v from ids where k = 'b1'), '00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000f');
reset role;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select repair_respond((select v from ids where k = 'b1'), true);
select pg_temp.check('customer accepted the quote', (select status = 'confirmed' from repair_bookings where id = (select v from ids where k = 'b1')));
reset role;

-- ---------------------------------------------------------------------------
-- Rider picks up
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
select pg_temp.check('rider sees the job', (select count(*) from repair_bookings) = 1);
select pg_temp.check('rider cannot read the codes', (select count(*) from repair_codes) = 0);
select pg_temp.fails('wrong code refused', 'select repair_handover((select v from ids where k = ''b1''), ''pickup'', ''xxxx'', array[''1/a.jpg'', ''1/b.jpg''])', 'Wrong code');
reset role;
insert into ids select 'pickup_code', pickup_code::bigint from repair_codes where booking_id = (select v from ids where k = 'b1');
insert into ids select 'delivery_code', delivery_code::bigint from repair_codes where booking_id = (select v from ids where k = 'b1');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
select pg_temp.fails('photos needed at pickup',
  'select repair_handover((select v from ids where k = ''b1''), ''pickup'', (select lpad(v::text, 4, ''0'') from ids where k = ''pickup_code''), ''{}'')', 'photos');
select repair_handover((select v from ids where k = 'b1'), 'pickup', (select lpad(v::text, 4, '0') from ids where k = 'pickup_code'),
                       array['1/front.jpg', '1/back.jpg']);
select pg_temp.check('picked up', (select status = 'picked_up' from repair_bookings where id = (select v from ids where k = 'b1')));
select pg_temp.fails('rider cannot start the repair', 'select repair_advance((select v from ids where k = ''b1''), ''on_bench'')', 'cannot');
reset role;

-- ---------------------------------------------------------------------------
-- Technician repairs, finds more work, camera streams
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select repair_advance((select v from ids where k = 'b1'), 'on_bench', 'Started');
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
select pg_temp.check('bench camera sees the job on the bench', (select count(*) from repair_bookings) = 1);
select repair_live_ping((select v from ids where k = 'b1'));
select pg_temp.check('live frame time saved', (select live_at is not null from repair_bookings where id = (select v from ids where k = 'b1')));
select pg_temp.fails('camera cannot finish the job', 'select repair_advance((select v from ids where k = ''b1''), ''ready'')', 'cannot');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select repair_add_work((select v from ids where k = 'b1'),
  jsonb_build_array(jsonb_build_object('issue_id', (select v from ids where k = 'battery'), 'grade', 'oem', 'price', 1199, 'note', 'Battery swollen')));
select pg_temp.fails('cannot finish while customer decides', 'select repair_advance((select v from ids where k = ''b1''), ''ready'')', 'cannot');
reset role;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check('customer sees extra work', (select count(*) from repair_items where booking_id = (select v from ids where k = 'b1') and approved is null) = 1);
select repair_respond((select v from ids where k = 'b1'), true);
select pg_temp.check('extra work added to the bill', (select status = 'on_bench' and total = 1899 + 1199 from repair_bookings where id = (select v from ids where k = 'b1')));
select pg_temp.fails('customer cannot cancel once picked up', 'select repair_cancel((select v from ids where k = ''b1''))', 'picked up');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select repair_advance((select v from ids where k = 'b1'), 'ready', 'QC passed');
reset role;

-- ---------------------------------------------------------------------------
-- Rider delivers and collects payment
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
select repair_advance((select v from ids where k = 'b1'), 'out_for_delivery');
select pg_temp.fails('payment method needed',
  'select repair_handover((select v from ids where k = ''b1''), ''delivery'', (select lpad(v::text, 4, ''0'') from ids where k = ''delivery_code''))', 'paid');
select repair_handover((select v from ids where k = 'b1'), 'delivery', (select lpad(v::text, 4, '0') from ids where k = 'delivery_code'), '{}', 'upi');
reset role;
select pg_temp.check('delivered and paid', (select status = 'delivered' and payment_status = 'paid' and delivered_at is not null
                                              from repair_bookings where id = (select v from ids where k = 'b1')));
select pg_temp.check('full history kept', (select count(*) from repair_events where booking_id = (select v from ids where k = 'b1')) = 10);

-- ---------------------------------------------------------------------------
-- Customer cancels before pickup; photos are private
-- ---------------------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into ids select 'b2', book_repair((select p from req));
select repair_cancel((select v from ids where k = 'b2'), 'Changed my mind');
select pg_temp.check('cancelled before pickup', (select status = 'cancelled' from repair_bookings where id = (select v from ids where k = 'b2')));
select pg_temp.check('customer can read own photos', repair_media_ok((select v from ids where k = 'b1') || '/live.jpg', false));
select pg_temp.check('customer can upload damage photos before booking', repair_media_ok('new/00000000-0000-0000-0000-00000000000c/x.jpg', true));
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check('other customer cannot read them', not repair_media_ok((select v from ids where k = 'b1') || '/live.jpg', false));
select pg_temp.check('...or upload as someone else', not repair_media_ok('new/00000000-0000-0000-0000-00000000000c/x.jpg', true));
reset role;

\o
select name, case when ok then 'PASS' else 'FAIL' end as result from t;
do $$ begin
  if exists (select 1 from t where not ok) then raise exception 'Some checks failed'; end if;
end $$;

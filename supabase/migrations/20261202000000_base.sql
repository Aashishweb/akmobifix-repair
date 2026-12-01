-- AK Mobifix Repair: base tables. Separate project from the wholesale business.
-- Runs on Supabase (Postgres 15+). Uses auth.users / auth.uid() for logins.

create extension if not exists pgcrypto;

create function touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function touch_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admins: people who can open the Master Admin app.
-- owner = everything, incl. part costs and crew; manager = bookings and prices.
-- ---------------------------------------------------------------------------
create table admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null,
  role       text not null default 'owner' check (role in ('owner', 'manager')),
  created_at timestamptz not null default now()
);

create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid() and role = 'owner');
$$;

alter table admins enable row level security;
create policy admins_self  on admins for select using (user_id = auth.uid() or is_admin());
create policy admins_owner on admins for all using (is_owner()) with check (is_owner());

-- ---------------------------------------------------------------------------
-- Phones: Brand > Model
-- ---------------------------------------------------------------------------
create table brands (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  sort_order int not null default 0
);

create table models (
  id         bigint generated always as identity primary key,
  brand_id   bigint not null references brands (id) on delete cascade,
  name       text not null,
  sort_order int not null default 0,
  active     boolean not null default true,
  unique (brand_id, name)
);
create index models_brand_idx on models (brand_id, sort_order);

alter table brands enable row level security;
alter table models enable row level security;
create policy brands_read  on brands for select using (true);
create policy brands_admin on brands for all using (is_admin()) with check (is_admin());
create policy models_read  on models for select using (true);
create policy models_admin on models for all using (is_admin()) with check (is_admin());

grant select on brands, models to anon;
grant select, insert, update, delete on admins, brands, models to authenticated;
grant execute on function is_admin(), is_owner() to anon, authenticated;

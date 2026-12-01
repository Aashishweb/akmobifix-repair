-- Crew can sign in with Google: the owner adds them by the Gmail address they signed in with,
-- or (as before) by the mobile number they signed up with.
alter table repair_crew add column if not exists email text;

create or replace function repair_add_crew(p_phone text, p_name text, p_role text) returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare
  v_input text := trim(coalesce(p_phone, ''));
  v_email text;
  v_digits text;
  v_uid uuid;
begin
  if not is_admin() then raise exception 'Only admin can add crew'; end if;
  if p_role not in ('technician', 'rider', 'camera') then raise exception 'Unknown role'; end if;

  if position('@' in v_input) > 0 then
    v_email := lower(v_input);
    -- Only accounts whose email was confirmed by Google (or the mail provider) count.
    select id into v_uid from auth.users where lower(email) = v_email and email_confirmed_at is not null;
    if v_uid is null then
      raise exception 'No account for %. Ask them to open the Staff app and tap Continue with Google first.', v_email;
    end if;
  else
    v_digits := right(regexp_replace(v_input, '\D', '', 'g'), 10);
    select id into v_uid from auth.users where email = '91' || v_digits || '@customers.akmobifix.in';
    if v_uid is null then
      raise exception 'No account for %. Ask them to open the Staff app and create an account first.', v_digits;
    end if;
  end if;

  insert into repair_crew (user_id, name, phone, email, role)
  values (v_uid, coalesce(nullif(trim(p_name), ''), v_digits, v_email), v_digits, v_email, p_role)
  on conflict (user_id) do update
    set name = excluded.name, role = excluded.role, phone = excluded.phone, email = excluded.email, active = true;
  return v_uid;
end $$;

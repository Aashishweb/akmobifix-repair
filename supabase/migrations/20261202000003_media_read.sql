-- Let crew see the damage photos a customer added while booking. Those are stored
-- under new/<customer id>/..., which before this only the customer and admin could read.
create or replace function repair_media_ok(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_first text := split_part(p_name, '/', 1);
  v_id    bigint;
begin
  if v_first = 'new' then
    return split_part(p_name, '/', 2) = auth.uid()::text
        or is_admin()
        or (not p_write and exists (
              select 1 from repair_bookings b where p_name = any (b.photo_paths) and can_see_repair(b.id)));
  end if;
  if v_first !~ '^[0-9]+$' then return false; end if;
  v_id := v_first::bigint;
  if not p_write then return can_see_repair(v_id); end if;
  return is_admin() or exists (
    select 1 from repair_bookings b where b.id = v_id
       and (b.rider_id = auth.uid() or b.technician_id = auth.uid()
            or (repair_crew_role() in ('camera', 'technician') and b.status in ('on_bench', 'awaiting_approval'))));
end $$;

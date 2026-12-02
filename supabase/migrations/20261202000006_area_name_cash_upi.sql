-- 2 Dec 2026, from Ron:
--   * The area is Raj Nagar Extension (near Meerut Road), not "Ramnagar".
--   * AK Mobifix takes only UPI or cash, not cards.
-- Safe to run more than once.

update repair_areas set name = 'Raj Nagar Extension' where name = 'Ramnagar Extension';

create or replace function repair_handover(p_booking bigint, p_kind text, p_code text, p_photo_paths text[] default '{}',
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
    if coalesce(p_payment_method, '') not in ('upi', 'cash') then raise exception 'Choose how the customer paid: UPI or cash'; end if;
    update repair_bookings set status = 'delivered', payment_method = p_payment_method, payment_status = 'paid',
                               delivered_at = now()
     where id = b.id;
    insert into repair_events (booking_id, status, note, photo_paths)
    values (b.id, 'delivered', 'Delivered and paid by ' || p_payment_method, coalesce(p_photo_paths, '{}'));
  else
    raise exception 'Unknown handover';
  end if;
end $$;

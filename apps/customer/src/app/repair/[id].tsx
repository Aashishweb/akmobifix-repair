import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { Button, Card, colors, Loading, Muted, Pill, Screen, Title } from '../../components/ui';
import { rupees, shortDate } from '../../lib/format';
import {
  BUSINESS,
  loadCatalog,
  STATUS_LABEL,
  stepIndex,
  STEPS,
  type Booking,
  type BookingEvent,
  type BookingItem,
} from '../../lib/repair';
import { mediaUrl, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { alert } from '../../components/dialog';

/** Shows the newest bench camera frame, refreshing every 2 seconds while the repair is on. */
function LiveView({ bookingId, liveAt }: { bookingId: number; liveAt: string | null }) {
  const [uri, setUri] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const base = useRef<string | null>(null);

  useEffect(() => {
    let stop = false;
    async function tick() {
      // A signed link lasts 10 minutes; reuse it and bust the cache each frame.
      if (!base.current) base.current = await mediaUrl(`${bookingId}/live.jpg`, 600);
      if (stop) return;
      if (base.current) setUri(`${base.current}&t=${Date.now()}`);
      const { data } = await supabase.from('repair_bookings').select('live_at').eq('id', bookingId).single();
      const last = data?.live_at ? new Date(data.live_at).getTime() : 0;
      setFresh(Date.now() - last < 20_000);
    }
    tick();
    const t = setInterval(tick, 2000);
    const renew = setInterval(() => (base.current = null), 8 * 60_000);
    return () => {
      stop = true;
      clearInterval(t);
      clearInterval(renew);
    };
  }, [bookingId]);

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ backgroundColor: '#000', aspectRatio: 3 / 4 }}>
        {uri && (fresh || liveAt) ? (
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" transition={150} cachePolicy="none" />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Ionicons name="videocam-outline" size={40} color="#9CA3AF" />
            <Text style={{ color: '#D1D5DB', textAlign: 'center', marginTop: 8 }}>
              The bench camera starts when the technician begins. Keep this screen open.
            </Text>
          </View>
        )}
        <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: fresh ? '#DC2626' : '#374151', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>{fresh ? 'LIVE' : 'WAITING'}</Text>
        </View>
      </View>
      <View style={{ padding: 12 }}>
        <Text style={{ fontWeight: '800', color: colors.text }}>Watch your repair</Text>
        <Muted>You are seeing the technician's bench right now. The camera shows only hands and your phone.</Muted>
      </View>
    </Card>
  );
}

function CodeBox({ label, code, hint }: { label: string; code: string; hint: string }) {
  return (
    <Card style={{ backgroundColor: '#FFF7E6', borderColor: '#FCD9A0' }}>
      <Text style={{ fontWeight: '800', color: colors.text }}>{label}</Text>
      <Text style={{ fontSize: 40, fontWeight: '900', letterSpacing: 10, color: colors.primary, marginVertical: 6 }}>{code}</Text>
      <Muted>{hint}</Muted>
    </Card>
  );
}

export default function Tracker() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const [busy, setBusy] = useState(false);
  const { data, reload, refreshing, refresh } = useLoad(async () => {
    const [b, items, events, codes, cat] = await Promise.all([
      supabase.from('repair_bookings').select('*').eq('id', bookingId).single(),
      supabase.from('repair_items').select('*').eq('booking_id', bookingId).order('id'),
      supabase.from('repair_events').select('id, status, note, at').eq('booking_id', bookingId).order('at', { ascending: false }),
      supabase.from('repair_codes').select('pickup_code, delivery_code').eq('booking_id', bookingId).maybeSingle(),
      loadCatalog(),
    ]);
    return {
      b: must(b) as Booking,
      items: must(items) as BookingItem[],
      events: must(events) as BookingEvent[],
      codes: codes.data as { pickup_code: string; delivery_code: string } | null,
      cat,
    };
  }, [bookingId], 'repair');

  // Keep the tracker fresh while it is open.
  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  if (!data) return <Loading />;
  const { b, items, events, codes, cat } = data;
  const issueName = (iid: number) => cat.issues.find((i) => i.id === iid)?.name ?? 'Repair';
  const gradeOf = (g: string | null) => cat.grades.find((x) => x.code === g);
  const pending = items.filter((i) => i.approved === null);
  const current = stepIndex(b.status);
  const whatsapp = cat.settings.whatsapp || BUSINESS.whatsapp;
  const phone = cat.settings.phone || BUSINESS.phone;

  async function respond(approve: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc('repair_respond', { p_booking: bookingId, p_approve: approve });
    setBusy(false);
    if (error) alert('Could not save', error.message);
    reload();
  }

  function cancel() {
    alert('Cancel this repair?', 'You can book again any time.', [
      { text: 'Keep it' },
      {
        text: 'Cancel repair',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('repair_cancel', { p_booking: bookingId, p_reason: 'Cancelled by customer' });
          if (error) alert('Could not cancel', error.message);
          reload();
        },
      },
    ]);
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Stack.Screen
        options={{
          title: b.booking_no,
          // Opened from a link or after booking: give a way home.
          headerLeft: router.canGoBack()
            ? undefined
            : () => (
                <Pressable onPress={() => router.replace('/')} style={{ paddingHorizontal: 12 }} accessibilityLabel="Home">
                  <Ionicons name="home-outline" size={22} color="#fff" />
                </Pressable>
              ),
        }}
      />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Title>{b.model_text}</Title>
            <Muted>Booked {shortDate(b.created_at)}</Muted>
          </View>
          <Pill text={STATUS_LABEL[b.status]} tone={b.status === 'cancelled' ? 'red' : b.status === 'delivered' ? 'green' : b.status === 'quoted' || b.status === 'awaiting_approval' ? 'amber' : 'blue'} />
        </View>
        {b.status !== 'cancelled' ? (
          <View style={{ marginTop: 14 }}>
            {STEPS.map((s, i) => {
              const done = i < current || b.status === 'delivered';
              const now = i === current && b.status !== 'delivered';
              return (
                <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: done ? colors.good : now ? colors.accent : colors.border, alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
                  </View>
                  <Text style={{ color: done || now ? colors.text : colors.muted, fontWeight: now ? '900' : '600' }}>{s.label}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </Card>

      {b.invoice_no ? (
        <Card style={{ borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="receipt" size={22} color={colors.good} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>Your GST bill is ready</Text>
              <Muted>Invoice {b.invoice_no} · {rupees(b.total)}</Muted>
            </View>
          </View>
          <Button label="View GST bill" onPress={() => router.push(`/bill/${b.id}`)} />
        </Card>
      ) : null}

      {b.status === 'quoted' ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 2 }}>
          <Title>Your price is ready</Title>
          {items.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
              <Text style={{ flex: 1 }}>
                {issueName(i.issue_id)}
                {gradeOf(i.grade) ? ` · ${gradeOf(i.grade)?.name}` : ''}
              </Text>
              <Text style={{ fontWeight: '700' }}>{rupees(i.price)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
            <Text>Pickup and drop</Text>
            <Text style={{ fontWeight: '700', color: Number(b.visit_fee) ? colors.text : colors.good }}>{Number(b.visit_fee) ? rupees(b.visit_fee) : 'FREE'}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <Text style={{ fontWeight: '900', fontSize: 16 }}>Total</Text>
            <Text style={{ fontWeight: '900', fontSize: 16 }}>{rupees(b.total)}</Text>
          </View>
          <Button label="Accept and book pickup" onPress={() => respond(true)} busy={busy} />
          <Button label="No thanks" kind="secondary" onPress={() => respond(false)} disabled={busy} />
        </Card>
      ) : null}

      {b.status === 'awaiting_approval' && pending.length ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 2 }}>
          <Title>The technician found more to fix</Title>
          {pending.map((i) => (
            <View key={i.id} style={{ paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ flex: 1, fontWeight: '700' }}>{issueName(i.issue_id)}</Text>
                <Text style={{ fontWeight: '800' }}>{rupees(i.price)}</Text>
              </View>
              {i.note ? <Muted>{i.note}</Muted> : null}
            </View>
          ))}
          <Muted>Nothing extra is done without your OK.</Muted>
          <Button label="Yes, fix it" onPress={() => respond(true)} busy={busy} />
          <Button label="No, only the original repair" kind="secondary" onPress={() => respond(false)} disabled={busy} />
        </Card>
      ) : null}

      {b.status === 'confirmed' && b.price_changed_at && b.price_changed_from !== null ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="alert-circle" size={22} color="#B45309" />
            <Title>Price updated after checking your phone</Title>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginVertical: 6 }}>
            <Text style={{ fontSize: 16, color: colors.muted, textDecorationLine: 'line-through' }}>{rupees(b.price_changed_from)}</Text>
            <Text style={{ fontSize: 24, fontWeight: '900', color: colors.text }}>{rupees(b.total)}</Text>
          </View>
          {b.price_change_note ? <Text style={{ color: colors.text, marginBottom: 6 }}>Reason: {b.price_change_note}</Text> : null}
          <Muted>The new items and prices are in the bill below. Give the pickup code to the rider only if you agree. If you don't, you can cancel at no cost.</Muted>
        </Card>
      ) : null}

      {codes && b.status === 'confirmed' ? (
        <CodeBox label="Pickup code" code={codes.pickup_code} hint="Tell this code to our rider only when they collect your phone." />
      ) : null}
      {codes && (b.status === 'ready' || b.status === 'out_for_delivery') ? (
        <CodeBox label="Delivery code" code={codes.delivery_code} hint="Tell this code to our rider when you get your phone back and have checked it." />
      ) : null}

      {b.status === 'on_bench' || b.status === 'awaiting_approval' ? <LiveView bookingId={b.id} liveAt={b.live_at} /> : null}

      {b.status !== 'quoted' ? (
        <Card>
          <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, marginBottom: 6 }}>{b.status === 'delivered' ? 'Charges' : 'Price'}</Text>
          {items.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, opacity: i.approved === false ? 0.45 : 1 }}>
              <Text style={{ flex: 1, textDecorationLine: i.approved === false ? 'line-through' : 'none' }}>
                {issueName(i.issue_id)}
                {gradeOf(i.grade) ? ` · ${gradeOf(i.grade)?.name}` : ''}
              </Text>
              <Text style={{ fontWeight: '700' }}>{Number(i.price) ? rupees(i.price) : 'On check'}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
            <Text>Pickup and drop</Text>
            <Text style={{ fontWeight: '700', color: Number(b.visit_fee) ? colors.text : colors.good }}>{Number(b.visit_fee) ? rupees(b.visit_fee) : 'FREE'}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
            <Text style={{ fontWeight: '900', fontSize: 16 }}>Total (GST included)</Text>
            <Text style={{ fontWeight: '900', fontSize: 16 }}>{rupees(b.total)}</Text>
          </View>
          <Muted>
            {b.payment_status === 'paid'
              ? 'Paid. Thank you!'
              : b.status === 'booked' || b.status === 'confirmed'
                ? 'Estimated price. Our rider checks the phone at your door and confirms the final price before taking it. Pay after you get your phone back (UPI or cash).'
                : 'Pay after you get your phone back (UPI or cash).'}
          </Muted>
          {b.invoice_no ? <Button label="View GST bill" kind="secondary" onPress={() => router.push(`/bill/${b.id}`)} /> : null}
        </Card>
      ) : null}

      {b.status === 'delivered' ? (
        <Card style={{ backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }}>
          <Title>Warranty card</Title>
          {items
            .filter((i) => i.approved !== false && gradeOf(i.grade))
            .map((i) => {
              const days = gradeOf(i.grade)?.warranty_days ?? 0;
              const until = new Date(new Date(b.delivered_at ?? b.created_at).getTime() + days * 86400000);
              return (
                <Text key={i.id} style={{ paddingVertical: 2 }}>
                  {issueName(i.issue_id)}: valid till {until.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
              );
            })}
          <Muted>Covers touch and function. Not physical or water damage. Show booking {b.booking_no} to claim.</Muted>
        </Card>
      ) : null}

      <Card>
        <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, marginBottom: 6 }}>Updates</Text>
        {events.map((e) => (
          <View key={e.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ fontWeight: '700' }}>{e.note || STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] || e.status}</Text>
            <Muted>{shortDate(e.at)}</Muted>
          </View>
        ))}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {phone ? (
          <View style={{ flex: 1 }}>
            <Button label="Call us" kind="secondary" onPress={() => Linking.openURL(`tel:${phone}`)} />
          </View>
        ) : null}
        {whatsapp ? (
          <View style={{ flex: 1 }}>
            <Button label="WhatsApp" kind="secondary" onPress={() => Linking.openURL(`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hi, about my repair ${b.booking_no}`)}`)} />
          </View>
        ) : null}
      </View>
      {['booked', 'quoted', 'confirmed'].includes(b.status) ? <Button label="Cancel repair" kind="danger" onPress={cancel} /> : null}
    </Screen>
  );
}

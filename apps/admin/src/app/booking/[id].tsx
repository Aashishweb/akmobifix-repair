import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, colors, Field, Loading, Muted, Pill, Screen, styles, Title } from '../../components/ui';
import { rupees, shortDate } from '../../lib/format';
import { ask, say } from '../../lib/notify';
import { JOB_SELECT, loadCatalog, rpc, STATUS_LABEL, type BookingEvent, type BookingItem, type Job, type Status } from '../../lib/repair';
import { errorText, mediaUrl, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

interface Crew { user_id: string; name: string; role: 'technician' | 'rider' | 'camera'; active: boolean }
interface Line { issue_id: number; grade: string | null; price: string; note: string }

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    mediaUrl(path).then(setUri);
  }, [path]);
  return (
    <Pressable onPress={() => uri && Linking.openURL(uri)}>
      <Image source={uri ? { uri } : undefined} style={{ width: 110, height: 110, borderRadius: 10, backgroundColor: colors.border, marginRight: 8 }} />
    </Pressable>
  );
}

const NEXT: Partial<Record<Status, { to: Status; label: string }>> = {
  confirmed: { to: 'picked_up', label: 'Mark picked up (without rider app)' },
  picked_up: { to: 'on_bench', label: 'Mark on the bench' },
  on_bench: { to: 'ready', label: 'Mark repaired and ready' },
  ready: { to: 'out_for_delivery', label: 'Mark out for delivery' },
};

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [fee, setFee] = useState('');

  const { data, reload } = useLoad(async () => {
    const [j, items, events, codes, crew, cat] = await Promise.all([
      supabase.from('repair_bookings').select(JOB_SELECT).eq('id', bookingId).single(),
      supabase.from('repair_items').select('*').eq('booking_id', bookingId).order('id'),
      supabase.from('repair_events').select('*').eq('booking_id', bookingId).order('at'),
      supabase.from('repair_codes').select('*').eq('booking_id', bookingId).maybeSingle(),
      supabase.from('repair_crew').select('user_id, name, role, active').eq('active', true).order('name'),
      loadCatalog(),
    ]);
    return {
      j: must(j) as Job,
      items: must(items) as BookingItem[],
      events: must(events) as (BookingEvent & { photo_paths: string[] })[],
      codes: codes.data as { pickup_code: string; delivery_code: string } | null,
      crew: must(crew) as Crew[],
      cat,
    };
  }, [bookingId], 'booking');

  // Fill the price editor from the booking once it loads.
  useEffect(() => {
    if (data && lines === null) {
      setLines(data.items.filter((i) => i.approved !== false).map((i) => ({ issue_id: i.issue_id, grade: i.grade, price: String(Number(i.price)), note: i.note ?? '' })));
      setFee(String(Number(data.j.visit_fee)));
    }
  }, [data, lines]);

  if (!data || !lines) return <Loading />;
  const { j, items, events, codes, crew, cat } = data;
  const issue = (iid: number) => cat.issues.find((i) => i.id === iid);
  const gradeName = (g: string | null) => cat.grades.find((x) => x.code === g)?.name;
  const canQuote = ['booked', 'quoted', 'confirmed'].includes(j.status);
  const quoteTotal = lines.reduce((s, l) => s + (Number(l.price) || 0), 0) + (Number(fee) || 0);
  const allPhotos = [...j.photo_paths, ...events.flatMap((e) => e.photo_paths ?? [])];

  async function act(fn: () => Promise<void>, done?: string) {
    setBusy(true);
    try {
      await fn();
      if (done) say(done);
      setLines(null);
      await reload();
    } catch (e) {
      say('Could not save', errorText(e));
    }
    setBusy(false);
  }

  function sendQuote(confirm: boolean) {
    if (lines!.some((l) => !(Number(l.price) > 0))) return say('Enter a price for every item');
    act(
      () => rpc('repair_set_quote', {
        p_booking: bookingId,
        p_items: lines!.map((l) => ({ issue_id: l.issue_id, grade: issue(l.issue_id)?.has_grades ? l.grade ?? 'local' : null, price: Number(l.price), note: l.note })),
        p_visit_fee: Number(fee) || 0,
        p_confirm: confirm,
      }),
      confirm ? 'Price confirmed. Assign a rider next.' : 'Price sent to the customer for approval.',
    );
  }

  const assign = (tech: string | null, rider: string | null) =>
    act(() => rpc('repair_assign', { p_booking: bookingId, p_technician: tech, p_rider: rider }));

  const waText = encodeURIComponent(`Hello ${j.customer_name}, this is AK Mobifix about your repair ${j.booking_no} (${j.model_text}).`);

  return (
    <Screen>
      <Stack.Screen options={{ title: `${j.booking_no}` }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 300 }}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <Title>{j.model_text}</Title>
              <Pill text={STATUS_LABEL[j.status]} tone={j.status === 'cancelled' ? 'red' : j.status === 'delivered' ? 'green' : 'blue'} />
            </View>
            <Text style={{ fontWeight: '800', color: colors.text }}>{j.customer_name} · {j.customer_phone}</Text>
            <Muted>
              {j.address.line}
              {j.address.landmark ? `, ${j.address.landmark}` : ''}, {j.repair_areas?.name} {j.address.pin ?? ''}
            </Muted>
            <Muted>Booked {shortDate(j.created_at)} · {j.pickup_at ? `pickup ${shortDate(j.pickup_at)}` : 'pickup ASAP'}</Muted>
            {j.description ? <Text style={{ marginTop: 8 }}>“{j.description}”</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label="Call" kind="secondary" onPress={() => Linking.openURL(`tel:+91${j.customer_phone}`)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="WhatsApp" kind="secondary" onPress={() => Linking.openURL(`https://wa.me/91${j.customer_phone}?text=${waText}`)} />
              </View>
            </View>
            {codes ? <Muted>Codes (customer has them): pickup {codes.pickup_code}, delivery {codes.delivery_code}</Muted> : null}
          </Card>

          <Card>
            <Text style={{ fontWeight: '900', fontSize: 16 }}>Condition and checks</Text>
            {Object.entries(j.condition).filter(([, v]) => v).map(([k]) => <Text key={k}>• {k.replace(/_/g, ' ')}</Text>)}
            {Object.entries(j.diagnosis ?? {}).map(([k, v]) => <Muted key={k}>{k.replace(/_/g, ' ')}: {v}</Muted>)}
            {allPhotos.length ? (
              <ScrollView horizontal style={{ marginTop: 8 }}>
                {allPhotos.map((p) => <Photo key={p} path={p} />)}
              </ScrollView>
            ) : <Muted>No photos yet.</Muted>}
          </Card>

          <Card>
            <Text style={{ fontWeight: '900', fontSize: 16, marginBottom: 4 }}>History</Text>
            {events.map((e) => (
              <View key={e.id} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Text style={{ fontWeight: '700' }}>{e.note || STATUS_LABEL[e.status as Status] || e.status}</Text>
                <Muted>{shortDate(e.at)}</Muted>
              </View>
            ))}
          </Card>
        </View>

        <View style={{ flex: 1, minWidth: 300 }}>
          <Card style={canQuote ? { borderColor: colors.accent, borderWidth: 2 } : undefined}>
            <Text style={{ fontWeight: '900', fontSize: 16, marginBottom: 6 }}>{canQuote ? 'Price' : 'Bill'}</Text>
            {canQuote ? (
              <>
                {lines.map((l, idx) => {
                  const iss = issue(l.issue_id);
                  return (
                    <View key={idx} style={{ borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ flex: 1, fontWeight: '800' }}>{iss?.name}</Text>
                        <TextInput
                          value={l.price}
                          onChangeText={(price) => setLines(lines.map((x, i) => (i === idx ? { ...x, price } : x)))}
                          keyboardType="number-pad"
                          style={[styles.input, { width: 100, paddingVertical: 6 }]}
                        />
                        <Pressable onPress={() => setLines(lines.filter((_, i) => i !== idx))}>
                          <Text style={{ color: colors.bad, fontWeight: '800' }}>✕</Text>
                        </Pressable>
                      </View>
                      {iss?.has_grades ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
                          {cat.grades.map((g) => (
                            <Chip key={g.code} label={g.name} active={(l.grade ?? 'local') === g.code} onPress={() => setLines(lines.map((x, i) => (i === idx ? { ...x, grade: g.code } : x)))} />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                <Text style={[styles.label, { marginTop: 10 }]}>Add an item</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {cat.issues.map((i) => (
                    <Chip key={i.id} label={`+ ${i.name}`} onPress={() => setLines([...lines, { issue_id: i.id, grade: i.has_grades ? 'local' : null, price: '', note: '' }])} />
                  ))}
                </View>
                <Field label="Pickup and drop fee (₹)" value={fee} onChangeText={setFee} keyboardType="number-pad" />
                <Text style={{ fontWeight: '900', fontSize: 18, marginBottom: 6 }}>Total {rupees(quoteTotal)}</Text>
                <Button label="Send price to customer for OK" busy={busy} disabled={!lines.length} onPress={() => sendQuote(false)} />
                <Button label="Confirm price (customer already agreed)" kind="secondary" disabled={busy || !lines.length} onPress={() => sendQuote(true)} />
              </>
            ) : (
              <>
                {items.map((i) => (
                  <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, opacity: i.approved === false ? 0.45 : 1 }}>
                    <Text style={{ flex: 1 }}>
                      {issue(i.issue_id)?.name}
                      {gradeName(i.grade) ? ` · ${gradeName(i.grade)}` : ''}
                      {i.added_by_tech ? ' (found on bench)' : ''}
                      {i.approved === null ? ' (waiting OK)' : i.approved === false ? ' (declined)' : ''}
                    </Text>
                    <Text style={{ fontWeight: '700' }}>{rupees(i.price)}</Text>
                  </View>
                ))}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                  <Text>Pickup and drop</Text>
                  <Text style={{ fontWeight: '700' }}>{rupees(j.visit_fee)}</Text>
                </View>
                <Text style={{ fontWeight: '900', fontSize: 18, marginTop: 6 }}>Total {rupees(j.total)}</Text>
                <Muted>{j.payment_status === 'paid' ? `Paid by ${j.payment_method}` : 'Not paid yet'}</Muted>
              </>
            )}
          </Card>

          {!['delivered', 'cancelled'].includes(j.status) ? (
            <Card>
              <Text style={{ fontWeight: '900', fontSize: 16 }}>Rider</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
                {crew.filter((c) => c.role === 'rider').map((c) => (
                  <Chip key={c.user_id} label={c.name} active={j.rider_id === c.user_id} onPress={() => assign(j.technician_id, c.user_id)} />
                ))}
              </View>
              <Text style={{ fontWeight: '900', fontSize: 16, marginTop: 8 }}>Technician</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
                {crew.filter((c) => c.role === 'technician').map((c) => (
                  <Chip key={c.user_id} label={c.name} active={j.technician_id === c.user_id} onPress={() => assign(c.user_id, j.rider_id)} />
                ))}
              </View>
              {!crew.length ? <Muted>No crew yet. Add them in the Crew tab.</Muted> : null}
              {NEXT[j.status] ? (
                <Button label={NEXT[j.status]!.label} kind="secondary" disabled={busy} onPress={() => act(() => rpc('repair_advance', { p_booking: bookingId, p_status: NEXT[j.status]!.to, p_note: 'Updated by admin' }))} />
              ) : null}
              <Button
                label="Cancel booking"
                kind="danger"
                disabled={busy}
                onPress={async () => {
                  if (await ask('Cancel this booking?', 'The customer will see it as cancelled.', 'Cancel booking')) {
                    act(() => rpc('repair_cancel', { p_booking: bookingId, p_reason: 'Cancelled by AK Mobifix' }));
                  }
                }}
              />
            </Card>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

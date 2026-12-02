import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { homeBack, IconAction, INK, NextStep, Stepper, type IconName } from '../../components/kit';
import { FadeIn, PressScale } from '../../components/motion';
import { Button, Card, Chip, colors, Field, Loading, Muted, Pill, Screen, styles } from '../../components/ui';
import { rupees, shortDate } from '../../lib/format';
import { ask, say } from '../../lib/notify';
import { JOB_SELECT, loadCatalog, rpc, STATUS_LABEL, type BookingEvent, type BookingItem, type Job, type Status } from '../../lib/repair';
import { look, mapsUrl, whatsappUrl } from '../../lib/stage';
import { errorText, mediaUrl, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

interface Crew { user_id: string; name: string; role: 'technician' | 'rider' | 'camera'; active: boolean }
interface Line { issue_id: number; grade: string | null; price: string; note: string }

const CONDITION_LABEL: Record<string, string> = {
  dents: 'Dents on body',
  chrome_scratch: 'Chrome / frame scratches',
  back_cracked: 'Back cracked',
  display_lines: 'Display lines already',
  repaired_before: 'Repaired before',
  not_switching_on: 'Does not switch on',
};

/** The whole journey, as admin sees it. */
const FLOW: { label: string; icon: IconName; s: Status[] }[] = [
  { label: 'Booked', icon: 'receipt', s: ['booked', 'quoted'] },
  { label: 'Pickup', icon: 'bicycle', s: ['confirmed'] },
  { label: 'To bench', icon: 'cube', s: ['picked_up'] },
  { label: 'Repair', icon: 'construct', s: ['on_bench', 'awaiting_approval'] },
  { label: 'Tested', icon: 'shield-checkmark', s: ['ready'] },
  { label: 'Delivery', icon: 'home', s: ['out_for_delivery'] },
];

const NEXT: Partial<Record<Status, { to: Status; label: string }>> = {
  confirmed: { to: 'picked_up', label: 'Mark picked up (without rider app)' },
  picked_up: { to: 'on_bench', label: 'Mark on the bench' },
  on_bench: { to: 'ready', label: 'Mark repaired and ready' },
  ready: { to: 'out_for_delivery', label: 'Mark out for delivery' },
};

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    mediaUrl(path).then(setUri);
  }, [path]);
  return (
    <Pressable onPress={() => uri && Linking.openURL(uri)}>
      <Image source={uri ? { uri } : undefined} style={{ width: 120, height: 120, borderRadius: 14, backgroundColor: colors.border, marginRight: 8 }} />
    </Pressable>
  );
}

function CardTitle({ icon, children, right }: { icon: IconName; children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, flex: 1 }}>{children}</Text>
      {right}
    </View>
  );
}

function Info({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 6 }}>
      <Ionicons name={icon} size={16} color={colors.muted} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: colors.text, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

/** A crew member to tap; the chosen one is filled in. */
function Person({ name, active, onPress, disabled }: { name: string; active: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingLeft: 5,
        paddingRight: 13,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.primary : '#fff',
        marginRight: 8,
        marginBottom: 8,
      }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: active ? '#fff' : colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        {active ? <Ionicons name="checkmark" size={15} color={colors.primary} /> : <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 12 }}>{name.trim().charAt(0).toUpperCase()}</Text>}
      </View>
      <Text style={{ color: active ? '#fff' : colors.text, fontWeight: '800' }}>{name}</Text>
    </PressScale>
  );
}

function CodeChip({ label, code }: { label: string; code: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 14, padding: 10, alignItems: 'center' }}>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '900', letterSpacing: 4, marginTop: 2 }}>{code}</Text>
    </View>
  );
}

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = Number(id);
  const { width } = useWindowDimensions();
  const wide = width >= 900;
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

  // Keep the page fresh while the crew moves the job along.
  useEffect(() => {
    const t = setInterval(reload, 20_000);
    return () => clearInterval(t);
  }, [reload]);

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
  const damage = Object.entries(j.condition).filter(([, v]) => v);
  const nameOf = (uid: string | null) => crew.find((c) => c.user_id === uid)?.name;
  const rider = nameOf(j.rider_id);
  const tech = nameOf(j.technician_id);
  const closed = j.status === 'delivered' || j.status === 'cancelled';
  const flowAt = j.status === 'delivered' ? FLOW.length : FLOW.findIndex((f) => f.s.includes(j.status));
  const lk = look(j.status);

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

  const assign = (t: string | null, r: string | null) => act(() => rpc('repair_assign', { p_booking: bookingId, p_technician: t, p_rider: r }));

  /** One line on what has to happen next, and who is on it. */
  function next(): { title: string; text: string; tone: 'accent' | 'good' | 'calm' } {
    switch (j.status) {
      case 'booked':
        return { title: 'Check the price and confirm', text: 'Fix the price below, then send it to the customer or confirm it if they already agreed on the phone.', tone: 'accent' };
      case 'quoted':
        return { title: 'Waiting for the customer to OK the price', text: 'They see the price in their app. You can still change it below.', tone: 'calm' };
      case 'confirmed':
        return rider
          ? { title: `${rider} is picking it up`, text: j.pickup_at ? `Pickup at ${shortDate(j.pickup_at)}.` : 'Pickup as soon as possible.', tone: 'calm' }
          : { title: 'Assign a rider for pickup', text: 'Tap a rider below. It shows on their phone right away.', tone: 'accent' };
      case 'picked_up':
        return { title: 'On the way to the bench', text: tech ? `${tech} will start the repair.` : 'Any technician can start it from their app.', tone: 'calm' };
      case 'on_bench':
        return { title: `Being repaired${tech ? ` by ${tech}` : ''}`, text: 'The customer can watch it live in their app.', tone: 'calm' };
      case 'awaiting_approval':
        return { title: 'Waiting for the customer to approve extra work', text: 'The technician found more to fix. The customer decides in their app.', tone: 'calm' };
      case 'ready':
        return rider
          ? { title: `Waiting for ${rider} to collect it`, text: `Repaired and tested. The customer pays ${rupees(j.total)} at delivery.`, tone: 'calm' }
          : { title: 'Assign a rider for delivery', text: 'Repaired and tested. Tap a rider below.', tone: 'accent' };
      case 'out_for_delivery':
        return { title: `${rider ?? 'Rider'} is delivering`, text: `Collect ${rupees(j.total)} at the door.`, tone: 'calm' };
      case 'delivered':
        return { title: 'Delivered', text: j.payment_status === 'paid' ? `Paid ${rupees(j.total)} by ${String(j.payment_method).toUpperCase()}.` : 'Delivered.', tone: 'good' };
      default:
        return { title: 'Cancelled', text: 'This booking was cancelled.', tone: 'calm' };
    }
  }
  const n = next();

  const summary = (
    <FadeIn from={10}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 50, height: 50, borderRadius: 16, backgroundColor: lk.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={lk.icon} size={24} color={lk.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 21, fontWeight: '900', color: colors.text, letterSpacing: -0.3 }}>{j.model_text}</Text>
            <Muted>
              {j.booking_no} · booked {shortDate(j.created_at)}
            </Muted>
          </View>
          <Pill text={STATUS_LABEL[j.status]} tone={j.status === 'cancelled' ? 'red' : j.status === 'delivered' || j.status === 'ready' ? 'green' : j.status === 'booked' || j.status === 'awaiting_approval' ? 'amber' : 'blue'} />
        </View>
        {j.status !== 'cancelled' ? <Stepper steps={FLOW} current={flowAt} /> : null}
      </Card>
    </FadeIn>
  );

  const nextCard = (
    <NextStep title={n.title} tone={n.tone} label="NEXT STEP">
      <Muted>{n.text}</Muted>
    </NextStep>
  );

  const team = !closed ? (
    <Card>
      <CardTitle icon="people">Team on this job</CardTitle>
      <Text style={styles.label}>Rider (pickup and delivery)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
        {crew.filter((c) => c.role === 'rider').map((c) => (
          <Person key={c.user_id} name={c.name} active={j.rider_id === c.user_id} disabled={busy} onPress={() => assign(j.technician_id, c.user_id)} />
        ))}
      </View>
      <Text style={[styles.label, { marginTop: 6 }]}>Technician</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
        {crew.filter((c) => c.role === 'technician').map((c) => (
          <Person key={c.user_id} name={c.name} active={j.technician_id === c.user_id} disabled={busy} onPress={() => assign(c.user_id, j.rider_id)} />
        ))}
      </View>
      {!crew.length ? <Muted>No crew yet. Add them in the Crew tab.</Muted> : null}
    </Card>
  ) : null;

  const price = (
    <Card style={canQuote ? { borderColor: colors.accent, borderWidth: 2 } : undefined}>
      <CardTitle icon={canQuote ? 'pricetags' : 'receipt'}>{canQuote ? 'Price' : 'Bill'}</CardTitle>
      {canQuote ? (
        <>
          {lines.map((l, idx) => {
            const iss = issue(l.issue_id);
            return (
              <View key={idx} style={{ borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ flex: 1, fontWeight: '800', color: colors.text }}>{iss?.name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingLeft: 10, backgroundColor: '#fff' }}>
                    <Text style={{ color: colors.muted, fontWeight: '700' }}>₹</Text>
                    <TextInput
                      value={l.price}
                      onChangeText={(p) => setLines(lines.map((x, i) => (i === idx ? { ...x, price: p } : x)))}
                      keyboardType="number-pad"
                      style={{ width: 84, paddingVertical: 8, paddingHorizontal: 6, fontSize: 16, color: colors.text, fontWeight: '700' }}
                    />
                  </View>
                  <Pressable onPress={() => setLines(lines.filter((_, i) => i !== idx))} accessibilityLabel={`Remove ${iss?.name ?? 'item'}`} style={{ padding: 6 }}>
                    <Ionicons name="trash-outline" size={18} color={colors.bad} />
                  </Pressable>
                </View>
                {iss?.has_grades ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                    {cat.grades.map((g) => (
                      <Chip key={g.code} label={g.name} active={(l.grade ?? 'local') === g.code} onPress={() => setLines(lines.map((x, i) => (i === idx ? { ...x, grade: g.code } : x)))} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
          <Text style={[styles.label, { marginTop: 12 }]}>Add an item</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cat.issues.map((i) => (
              <Chip key={i.id} label={`+ ${i.name}`} onPress={() => setLines([...lines, { issue_id: i.id, grade: i.has_grades ? 'local' : null, price: '', note: '' }])} />
            ))}
          </View>
          <Field label="Pickup and drop fee (₹)" value={fee} onChangeText={setFee} keyboardType="number-pad" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginBottom: 8 }}>
            <Text style={{ fontWeight: '800', color: colors.text }}>Total</Text>
            <Text style={{ fontWeight: '900', fontSize: 22, color: colors.text }}>{rupees(quoteTotal)}</Text>
          </View>
          <Button label="Send price to customer for OK" busy={busy} disabled={!lines.length} onPress={() => sendQuote(false)} />
          <Button label="Confirm price (customer already agreed)" kind="secondary" disabled={busy || !lines.length} onPress={() => sendQuote(true)} />
        </>
      ) : (
        <>
          {items.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 10, opacity: i.approved === false ? 0.45 : 1 }}>
              <Text style={{ flex: 1, color: colors.text }}>
                {issue(i.issue_id)?.name}
                {gradeName(i.grade) ? ` · ${gradeName(i.grade)}` : ''}
                {i.added_by_tech ? ' (found on bench)' : ''}
                {i.approved === null ? ' (waiting OK)' : i.approved === false ? ' (declined)' : ''}
              </Text>
              <Text style={{ fontWeight: '700', color: colors.text }}>{rupees(i.price)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
            <Text style={{ color: colors.text }}>Pickup and drop</Text>
            <Text style={{ fontWeight: '700', color: Number(j.visit_fee) ? colors.text : colors.good }}>{Number(j.visit_fee) ? rupees(j.visit_fee) : 'Free'}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginTop: 6 }}>
            <View>
              <Text style={{ fontWeight: '800', color: colors.text }}>Total</Text>
              <Text style={{ color: j.payment_status === 'paid' ? colors.good : colors.muted, fontSize: 13, fontWeight: '700' }}>
                {j.payment_status === 'paid' ? `Paid by ${String(j.payment_method).toUpperCase()}` : 'Not paid yet'}
              </Text>
            </View>
            <Text style={{ fontWeight: '900', fontSize: 22, color: colors.text }}>{rupees(j.total)}</Text>
          </View>
          {j.invoice_no ? <Button label={`GST bill ${j.invoice_no}`} kind="secondary" onPress={() => router.push(`/bill/${j.id}`)} /> : null}
        </>
      )}
      {j.price_changed_at && j.price_changed_from !== null ? (
        <View style={{ backgroundColor: '#FEF3C7', borderRadius: 12, padding: 10, marginTop: 8 }}>
          <Text style={{ color: '#92400E', fontWeight: '800' }}>
            Rider changed the price at the door: {rupees(j.price_changed_from)} to {rupees(j.total)}
          </Text>
          {j.price_change_note ? <Text style={{ color: '#92400E', marginTop: 2 }}>{j.price_change_note}</Text> : null}
        </View>
      ) : null}
    </Card>
  );

  const manual = !closed ? (
    <Card>
      <CardTitle icon="options">Manual update</CardTitle>
      <Muted>Use these only when the crew could not use their app.</Muted>
      <View style={{ height: 8 }} />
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
  ) : null;

  const customer = (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 18 }}>{j.customer_name.trim().charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '900', color: colors.text, fontSize: 17 }}>{j.customer_name}</Text>
          <Muted>+91 {j.customer_phone}</Muted>
        </View>
      </View>
      <Info icon="location">
        {`${j.address.line}${j.address.landmark ? `, ${j.address.landmark}` : ''}, ${j.repair_areas?.name ?? ''}${j.address.pin ? ` ${j.address.pin}` : ''}`}
      </Info>
      <Info icon="time">{j.pickup_at ? `Pickup at ${shortDate(j.pickup_at)}` : 'Pickup as soon as possible'}</Info>
      {j.description ? (
        <View style={{ backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginTop: 10 }}>
          <Text style={{ color: colors.text, fontStyle: 'italic' }}>“{j.description}”</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 16 }}>
        <IconAction icon="call" label="Call" onPress={() => Linking.openURL(`tel:+91${j.customer_phone}`)} />
        <IconAction
          icon="logo-whatsapp"
          label="WhatsApp"
          tint="#15803D"
          bg="#DCFCE7"
          onPress={() => Linking.openURL(whatsappUrl(j.customer_phone, `Hello ${j.customer_name}, this is AK Mobifix about your repair ${j.booking_no} (${j.model_text}).`))}
        />
        <IconAction icon="navigate" label="Map" tint="#0891B2" bg="#CFFAFE" onPress={() => Linking.openURL(mapsUrl(j))} />
      </View>
      {codes ? (
        <>
          <Text style={[styles.label, { marginTop: 14 }]}>Handover codes (the customer has these)</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <CodeChip label="Pickup" code={codes.pickup_code} />
            <CodeChip label="Delivery" code={codes.delivery_code} />
          </View>
        </>
      ) : null}
    </Card>
  );

  const condition = (
    <Card>
      <CardTitle icon="eye">Condition and checks</CardTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {damage.length ? (
          damage.map(([k]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FEF2F2', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Ionicons name="alert-circle" size={13} color={colors.bad} />
              <Text style={{ color: colors.bad, fontWeight: '700', fontSize: 13 }}>{CONDITION_LABEL[k] ?? k.replace(/_/g, ' ')}</Text>
            </View>
          ))
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Ionicons name="checkmark-circle" size={13} color={colors.good} />
            <Text style={{ color: colors.good, fontWeight: '700', fontSize: 13 }}>Customer marked no damage</Text>
          </View>
        )}
      </View>
      {Object.entries(j.diagnosis ?? {}).map(([k, v]) => (
        <Muted key={k}>
          {k.replace(/_/g, ' ')}: {v}
        </Muted>
      ))}
      {allPhotos.length ? (
        <ScrollView horizontal style={{ marginTop: 12 }} showsHorizontalScrollIndicator={false}>
          {allPhotos.map((p) => (
            <Photo key={p} path={p} />
          ))}
        </ScrollView>
      ) : (
        <Text style={{ color: colors.muted, marginTop: 10 }}>No photos yet. The rider adds them at pickup.</Text>
      )}
    </Card>
  );

  const history = (
    <Card>
      <CardTitle icon="time">History</CardTitle>
      {events.map((e, i) => {
        const last = i === events.length - 1;
        return (
          <View key={e.id} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center', width: 14 }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: last ? colors.accent : colors.good, marginTop: 4 }} />
              {!last ? <View style={{ flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 14 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{e.note || STATUS_LABEL[e.status as Status] || e.status}</Text>
              <Muted>{shortDate(e.at)}</Muted>
            </View>
          </View>
        );
      })}
    </Card>
  );

  // Price first while it still needs settling; otherwise the team comes first.
  const priceFirst = j.status === 'booked' || j.status === 'quoted';
  const actions = (
    <>
      {nextCard}
      {priceFirst ? price : team}
      {priceFirst ? team : price}
      {manual}
    </>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: j.booking_no, headerLeft: homeBack() }} />
      {summary}
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.15 }}>
            {customer}
            {condition}
            {history}
          </View>
          <View style={{ flex: 1 }}>{actions}</View>
        </View>
      ) : (
        <>
          {actions}
          {customer}
          {condition}
          {history}
        </>
      )}
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Card, Check, Chip, colors, Field, Loading, Muted, Pill, Screen, styles, Title } from '../../components/ui';
import { useCrew } from '../../lib/crew';
import { rupees, shortDate } from '../../lib/format';
import { addPhoto } from '../../lib/photos';
import { JOB_SELECT, loadCatalog, rpc, STATUS_LABEL, type BookingEvent, type BookingItem, type Job } from '../../lib/repair';
import { errorText, mediaUrl, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';
import { alert } from '../../components/dialog';

const CONDITION_LABEL: Record<string, string> = {
  dents: 'Dents on body',
  chrome_scratch: 'Chrome / frame scratches',
  back_cracked: 'Back cracked',
  display_lines: 'Display lines already',
  repaired_before: 'Repaired before',
  not_switching_on: 'Does not switch on',
};

const QC = ['Touch everywhere', 'Display, no lines', 'Front and back camera', 'Speaker and earpiece', 'Mic (call test)', 'Charging', 'SIM and network', 'Fingerprint / Face unlock', 'Buttons'];

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    mediaUrl(path).then(setUri);
  }, [path]);
  return (
    <Pressable onPress={() => uri && Linking.openURL(uri)}>
      <Image source={uri ? { uri } : undefined} style={{ width: 90, height: 90, borderRadius: 10, backgroundColor: colors.border, marginRight: 8 }} />
    </Pressable>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, gap: 12 }}>
      <Text style={{ color: colors.muted }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '700', flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const jobId = Number(id);
  const { crew, session } = useCrew();
  const me = session?.user.id;
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pay, setPay] = useState<string | null>(null);
  const [qc, setQc] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState<{ issue: number | null; grade: string | null; price: string; note: string }>({ issue: null, grade: 'local', price: '', note: '' });
  const [showExtra, setShowExtra] = useState(false);

  const { data, reload } = useLoad(async () => {
    const [j, items, events, cat] = await Promise.all([
      supabase.from('repair_bookings').select(JOB_SELECT).eq('id', jobId).single(),
      supabase.from('repair_items').select('*').eq('booking_id', jobId).order('id'),
      supabase.from('repair_events').select('*').eq('booking_id', jobId).order('at'),
      loadCatalog(),
    ]);
    return {
      j: must(j) as Job,
      items: must(items) as BookingItem[],
      events: must(events) as (BookingEvent & { photo_paths: string[] })[],
      cat,
    };
  }, [jobId], 'job');

  useEffect(() => {
    const t = setInterval(reload, 15_000);
    return () => clearInterval(t);
  }, [reload]);

  if (!data) return <Loading />;
  const { j, items, events, cat } = data;
  const issueName = (iid: number) => cat.issues.find((i) => i.id === iid)?.name ?? 'Repair';
  const gradeName = (g: string | null) => cat.grades.find((x) => x.code === g)?.name;
  const allPhotos = [...j.photo_paths, ...events.flatMap((e) => e.photo_paths ?? [])];
  const isTech = crew?.role === 'technician';
  const isRider = crew?.role === 'rider';
  const mine = j.technician_id === me;

  async function act(fn: () => Promise<void>, after?: () => void) {
    setBusy(true);
    try {
      await fn();
      after?.();
      await reload();
    } catch (e) {
      alert('Could not save', errorText(e));
    }
    setBusy(false);
  }

  async function snap() {
    const p = await addPhoto(String(jobId), true, () => setBusy(true));
    setBusy(false);
    if (p) setPhotos((x) => [...x, p]);
  }

  const maps = j.lat && j.lng
    ? `https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${j.address.line} ${j.address.landmark ?? ''} ${j.repair_areas?.name ?? ''} Ghaziabad`)}`;
  const extraIssue = cat.issues.find((i) => i.id === extra.issue);

  return (
    <Screen>
      <Stack.Screen options={{ title: j.booking_no }} />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <Title>{j.model_text}</Title>
          <Pill text={STATUS_LABEL[j.status]} tone={j.status === 'awaiting_approval' ? 'amber' : 'blue'} />
        </View>
        {items.map((i) => (
          <Line
            key={i.id}
            label={`${issueName(i.issue_id)}${gradeName(i.grade) ? ` · ${gradeName(i.grade)}` : ''}${i.approved === null ? ' (waiting OK)' : i.approved === false ? ' (declined)' : ''}`}
            value={Number(i.price) ? rupees(i.price) : 'On check'}
          />
        ))}
        <Line label="Total to collect" value={rupees(j.total)} />
        {j.description ? <Text style={{ marginTop: 8, color: colors.text }}>“{j.description}”</Text> : null}
      </Card>

      <Card>
        <Text style={{ fontWeight: '900', color: colors.text, fontSize: 16 }}>{j.customer_name}</Text>
        <Muted>
          {j.address.line}
          {j.address.landmark ? `, ${j.address.landmark}` : ''}, {j.repair_areas?.name}
          {j.address.pin ? ` ${j.address.pin}` : ''}
        </Muted>
        <Muted>{j.pickup_at ? `Pickup at ${shortDate(j.pickup_at)}` : 'Pickup as soon as possible'}</Muted>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <View style={{ flex: 1 }}>
            <Button label="Call" kind="secondary" onPress={() => Linking.openURL(`tel:+91${j.customer_phone}`)} />
          </View>
          {isRider ? (
            <View style={{ flex: 1 }}>
              <Button label="Directions" kind="secondary" onPress={() => Linking.openURL(maps)} />
            </View>
          ) : null}
        </View>
      </Card>

      <Card>
        <Text style={{ fontWeight: '800', color: colors.text }}>Condition before repair</Text>
        {Object.entries(j.condition).filter(([, v]) => v).length ? (
          Object.entries(j.condition)
            .filter(([, v]) => v)
            .map(([k]) => <Text key={k}>• {CONDITION_LABEL[k] ?? k}</Text>)
        ) : (
          <Muted>Customer marked no damage.</Muted>
        )}
        {Object.keys(j.diagnosis ?? {}).length ? (
          <>
            <Text style={{ fontWeight: '800', color: colors.text, marginTop: 8 }}>Guided check answers</Text>
            {Object.entries(j.diagnosis).map(([k, v]) => (
              <Muted key={k}>
                {k.replace(/_/g, ' ')}: {v}
              </Muted>
            ))}
          </>
        ) : null}
        {allPhotos.length ? (
          <ScrollView horizontal style={{ marginTop: 10 }}>
            {allPhotos.map((p) => (
              <Photo key={p} path={p} />
            ))}
          </ScrollView>
        ) : null}
      </Card>

      {/* ---------------- Rider ---------------- */}
      {isRider && j.status === 'confirmed' ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 2 }}>
          <Title>Pick up the phone</Title>
          <Muted>1. Check the phone with the customer. 2. Take at least 2 photos (front with screen on, back, sides). 3. Seal it in a pouch with sticker {j.booking_no}. 4. Ask for the pickup code.</Muted>
          <ScrollView horizontal style={{ marginVertical: 10 }}>
            {photos.map((p) => (
              <Photo key={p} path={p} />
            ))}
            <Pressable onPress={snap} disabled={busy} style={{ width: 90, height: 90, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="camera" size={26} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Photo {photos.length + 1}</Text>
            </Pressable>
          </ScrollView>
          <Field label="Pickup code from customer" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={4} />
          <Button
            label="Picked up and sealed"
            busy={busy}
            disabled={photos.length < 2 || code.length !== 4}
            onPress={() => act(() => rpc('repair_handover', { p_booking: jobId, p_kind: 'pickup', p_code: code, p_photo_paths: photos }), () => { setCode(''); setPhotos([]); })}
          />
        </Card>
      ) : null}
      {isRider && j.status === 'picked_up' ? (
        <Card><Muted>Hand the sealed pouch to the technician at the bench. They start the repair from their app.</Muted></Card>
      ) : null}
      {isRider && j.status === 'ready' ? (
        <Button label="Collected from bench, start delivery" busy={busy} onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'out_for_delivery' }))} />
      ) : null}
      {isRider && j.status === 'out_for_delivery' ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 2 }}>
          <Title>Deliver and collect {rupees(j.total)}</Title>
          <Muted>Let the customer check the phone. Then ask for the delivery code and collect payment.</Muted>
          <Field label="Delivery code from customer" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={4} />
          <Text style={styles.label}>Paid by</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {[['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card']].map(([k, l]) => (
              <Chip key={k} label={l} active={pay === k} onPress={() => setPay(k)} />
            ))}
          </View>
          <Button
            label="Delivered and paid"
            busy={busy}
            disabled={code.length !== 4 || !pay}
            onPress={() => act(() => rpc('repair_handover', { p_booking: jobId, p_kind: 'delivery', p_code: code, p_photo_paths: [], p_payment_method: pay }), () => router.back())}
          />
        </Card>
      ) : null}

      {/* ---------------- Technician ---------------- */}
      {isTech && j.status === 'picked_up' ? (
        <Button label="Start repair (camera goes live)" busy={busy} onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'on_bench', p_note: 'Repair started' }))} />
      ) : null}
      {isTech && j.status === 'awaiting_approval' ? (
        <Card style={{ backgroundColor: '#FFF7E6', borderColor: '#FCD9A0' }}>
          <Text style={{ fontWeight: '800' }}>Waiting for the customer to approve the extra work.</Text>
          <Muted>Continue only the approved work. This refreshes by itself.</Muted>
        </Card>
      ) : null}
      {isTech && j.status === 'on_bench' && mine ? (
        <>
          <Card>
            <Pressable onPress={() => setShowExtra(!showExtra)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>Found more to fix?</Text>
              <Ionicons name={showExtra ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
            </Pressable>
            {showExtra ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                  {cat.issues.map((i) => (
                    <Chip key={i.id} label={i.name} active={extra.issue === i.id} onPress={() => setExtra({ ...extra, issue: i.id })} />
                  ))}
                </View>
                {extraIssue?.has_grades ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {cat.grades.map((g) => (
                      <Chip key={g.code} label={g.name} active={extra.grade === g.code} onPress={() => setExtra({ ...extra, grade: g.code })} />
                    ))}
                  </View>
                ) : null}
                <Field label="Price (₹, GST included)" value={extra.price} onChangeText={(price) => setExtra({ ...extra, price })} keyboardType="number-pad" />
                <Text style={styles.label}>Why? (customer sees this)</Text>
                <TextInput value={extra.note} onChangeText={(note) => setExtra({ ...extra, note })} placeholder="e.g. Battery is swollen" placeholderTextColor={colors.muted} style={[styles.input, { marginBottom: 8 }]} />
                <Button
                  label="Ask customer to approve"
                  busy={busy}
                  disabled={!extra.issue || !Number(extra.price)}
                  onPress={() =>
                    act(
                      () => rpc('repair_add_work', {
                        p_booking: jobId,
                        p_items: [{ issue_id: extra.issue, grade: extraIssue?.has_grades ? extra.grade : null, price: Number(extra.price), note: extra.note }],
                        p_note: extra.note || null,
                      }),
                      () => { setShowExtra(false); setExtra({ issue: null, grade: 'local', price: '', note: '' }); },
                    )
                  }
                />
              </>
            ) : null}
          </Card>
          <Card>
            <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>Quality check before ready</Text>
            {QC.map((q) => (
              <Check key={q} label={q} checked={!!qc[q]} onPress={() => setQc({ ...qc, [q]: !qc[q] })} />
            ))}
            <Button
              label="Repair done, ready for delivery"
              busy={busy}
              disabled={!QC.every((q) => qc[q])}
              onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'ready', p_note: 'Repaired and tested: ' + QC.join(', ') }))}
            />
            <Muted>Tick every check first. Skip what the phone does not have by ticking it too.</Muted>
          </Card>
        </>
      ) : null}
      {isTech && j.status === 'on_bench' && !mine ? <Muted>Another technician is working on this phone.</Muted> : null}

      <Card>
        <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, marginBottom: 4 }}>History</Text>
        {events.map((e) => (
          <View key={e.id} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ fontWeight: '700' }}>{e.note || STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] || e.status}</Text>
            <Muted>{shortDate(e.at)}</Muted>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

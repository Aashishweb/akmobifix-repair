import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { alert } from '../../components/dialog';
import { CodeInput, homeBack, HowTo, IconAction, INK, NextStep, Stepper, type IconName } from '../../components/kit';
import { FadeIn, PressScale } from '../../components/motion';
import { Button, Card, Check, Chip, colors, Field, Loading, Muted, Pill, Screen, styles } from '../../components/ui';
import { useCrew } from '../../lib/crew';
import { rupees, shortDate } from '../../lib/format';
import { addPhoto } from '../../lib/photos';
import { useSticky } from '../../lib/sticky';
import { estimate, JOB_SELECT, loadCatalog, rpc, STATUS_LABEL, type BookingEvent, type BookingItem, type Job } from '../../lib/repair';
import { look, mapsUrl, stageIndex, STAGES, whatsappUrl } from '../../lib/stage';
import { errorText, mediaUrl, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

const CONDITION_LABEL: Record<string, string> = {
  dents: 'Dents on body',
  chrome_scratch: 'Chrome / frame scratches',
  back_cracked: 'Back cracked',
  display_lines: 'Display lines already',
  repaired_before: 'Repaired before',
  not_switching_on: 'Does not switch on',
};

const QC = ['Touch everywhere', 'Display, no lines', 'Front and back camera', 'Speaker and earpiece', 'Mic (call test)', 'Charging', 'SIM and network', 'Fingerprint / Face unlock', 'Buttons'];

const PAY: { key: string; label: string; icon: IconName }[] = [
  { key: 'upi', label: 'UPI', icon: 'qr-code' },
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'card', label: 'Card', icon: 'card' },
];

const SIZE = 96;

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    mediaUrl(path).then(setUri);
  }, [path]);
  return (
    <Pressable onPress={() => uri && Linking.openURL(uri)}>
      <Image source={uri ? { uri } : undefined} style={{ width: SIZE, height: SIZE, borderRadius: 14, backgroundColor: colors.border, marginRight: 8 }} />
    </Pressable>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 12 }}>
      <Text style={{ color: strong ? colors.text : colors.muted, flex: 1, fontWeight: strong ? '800' : '400' }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: strong ? '900' : '700', fontSize: strong ? 18 : 14, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

function CardTitle({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>{children}</Text>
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

function Hint({ text }: { text: string }) {
  return <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 6 }}>{text}</Text>;
}

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const jobId = Number(id);
  const { crew, session } = useCrew();
  const me = session?.user.id;
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  // Ticks and photos already taken are remembered on this device, so a refresh or
  // switching tabs never makes the crew start the checklist again.
  const keep = me ? `akr-job-${me}-${jobId}` : null;
  const [photos, setPhotos] = useSticky<string[]>(keep && `${keep}-photos`, []);
  const [pay, setPay] = useState<string | null>(null);
  const [qc, setQc] = useSticky<Record<string, boolean>>(keep && `${keep}-qc`, {});
  const [extra, setExtra] = useState<{ issue: number | null; grade: string | null; price: string; note: string }>({ issue: null, grade: 'local', price: '', note: '' });
  const [showExtra, setShowExtra] = useState(false);
  // Rider's new price list at the door, before pickup (null = closed).
  const [reprice, setReprice] = useState<{ issue_id: number; grade: string | null; price: string }[] | null>(null);
  const [why, setWhy] = useState('');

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
  const lk = look(j.status);
  const damage = Object.entries(j.condition).filter(([, v]) => v);
  const qcDone = QC.filter((q) => qc[q]).length;
  const extraIssue = cat.issues.find((i) => i.id === extra.issue);
  const repriceTotal = (reprice ?? []).reduce((sum, l) => sum + (Number(l.price) || 0), 0) + Number(j.visit_fee);

  // Suggested price for one line from the price list for this model.
  async function suggest(idx: number, issueId: number, grade: string | null) {
    try {
      const e = await estimate(j.model_id, [{ issue_id: issueId, grade }]);
      const p = e.items[0]?.price;
      if (p) setReprice((rows) => rows && rows.map((r, n) => (n === idx && r.issue_id === issueId && r.grade === grade ? { ...r, price: String(Number(p)) } : r)));
    } catch {
      // The rider types the price instead.
    }
  }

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

  function nextStep() {
    if (isRider) {
      switch (j.status) {
        case 'confirmed':
          return (
            <NextStep title="Pick up the phone">
              <HowTo
                lines={[
                  'Check the phone with the customer and note any damage.',
                  'Take at least 2 photos: front with the screen on, back and sides.',
                  `Seal it in a pouch with sticker ${j.booking_no}.`,
                  'Ask the customer for the 4-digit pickup code.',
                ]}
              />
              <ScrollView horizontal style={{ marginVertical: 12 }} showsHorizontalScrollIndicator={false}>
                {photos.map((p) => (
                  <Photo key={p} path={p} />
                ))}
                <PressScale
                  onPress={snap}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Add photo"
                  style={{ width: SIZE, height: SIZE, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <Ionicons name="camera" size={26} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>Photo {photos.length + 1}</Text>
                </PressScale>
              </ScrollView>
              <CodeInput label="Pickup code from customer" value={code} onChange={setCode} />
              <Button
                label="Picked up and sealed"
                busy={busy}
                disabled={photos.length < 2 || code.length !== 4}
                onPress={() => act(() => rpc('repair_handover', { p_booking: jobId, p_kind: 'pickup', p_code: code, p_photo_paths: photos }), () => { setCode(''); setPhotos([]); })}
              />
              {photos.length < 2 ? <Hint text={`Take ${2 - photos.length} more ${photos.length === 1 ? 'picture' : 'pictures'} to continue.`} /> : code.length !== 4 ? <Hint text="Enter the 4-digit code from the customer." /> : null}
            </NextStep>
          );
        case 'picked_up':
          return (
            <NextStep title="Take it to the bench" tone="calm">
              <Muted>Hand the sealed pouch to the technician. They start the repair from their app.</Muted>
            </NextStep>
          );
        case 'on_bench':
        case 'awaiting_approval':
          return (
            <NextStep title="Being repaired" tone="calm">
              <Muted>Nothing to do yet. It moves to Deliveries on your home screen when it is ready.</Muted>
            </NextStep>
          );
        case 'ready':
          return (
            <NextStep title="Collect it from the bench">
              <HowTo lines={[`Check the pouch has sticker ${j.booking_no}.`, `The customer pays ${rupees(j.total)} at delivery.`]} />
              <Button label="Collected from bench, start delivery" busy={busy} onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'out_for_delivery' }))} />
            </NextStep>
          );
        case 'out_for_delivery':
          return (
            <NextStep title={`Deliver and collect ${rupees(j.total)}`}>
              <HowTo lines={['Let the customer check the phone.', 'Ask for the 4-digit delivery code.', 'Collect the payment.']} />
              <View style={{ height: 10 }} />
              <CodeInput label="Delivery code from customer" value={code} onChange={setCode} />
              <Text style={styles.label}>Paid by</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {PAY.map((p) => {
                  const on = pay === p.key;
                  return (
                    <PressScale
                      key={p.key}
                      onPress={() => setPay(p.key)}
                      accessibilityRole="button"
                      outerStyle={{ flex: 1 }}
                      style={{ alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : '#fff' }}
                    >
                      <Ionicons name={p.icon} size={22} color={on ? colors.primary : colors.muted} />
                      <Text style={{ fontWeight: '800', color: on ? colors.primary : colors.text }}>{p.label}</Text>
                    </PressScale>
                  );
                })}
              </View>
              <Button
                label="Delivered and paid"
                busy={busy}
                disabled={code.length !== 4 || !pay}
                onPress={() => act(() => rpc('repair_handover', { p_booking: jobId, p_kind: 'delivery', p_code: code, p_photo_paths: [], p_payment_method: pay }), () => router.back())}
              />
              {code.length !== 4 ? <Hint text="Enter the 4-digit code from the customer." /> : !pay ? <Hint text="Choose how the customer paid." /> : null}
            </NextStep>
          );
        case 'delivered':
          return (
            <NextStep title="Delivered" tone="good">
              <Muted>{j.payment_method ? `Paid by ${j.payment_method.toUpperCase()}.` : 'All done.'}</Muted>
            </NextStep>
          );
        default:
          return null;
      }
    }
    if (isTech) {
      switch (j.status) {
        case 'confirmed':
          return (
            <NextStep title="Rider is picking it up" tone="calm">
              <Muted>It shows under Waiting to start once the rider brings it to the bench.</Muted>
            </NextStep>
          );
        case 'picked_up':
          return (
            <NextStep title="Start the repair">
              <HowTo lines={['Open the sealed pouch and check the sticker number.', 'Put the phone on the mat under the bench camera.', 'Tap Start. The customer can now watch live.']} />
              <Button label="Start repair (camera goes live)" busy={busy} onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'on_bench', p_note: 'Repair started' }))} />
            </NextStep>
          );
        case 'on_bench':
          if (!mine) {
            return (
              <NextStep title="Another technician has this phone" tone="calm">
                <Muted>Only the technician who started the repair can finish it.</Muted>
              </NextStep>
            );
          }
          return (
            <NextStep title="Repair it, then test everything">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, marginBottom: 4 }}>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
                  <View style={{ width: `${(qcDone / QC.length) * 100}%`, height: 8, backgroundColor: qcDone === QC.length ? colors.good : colors.accent }} />
                </View>
                <Text style={{ fontWeight: '900', color: qcDone === QC.length ? colors.good : colors.text }}>
                  {qcDone} of {QC.length} checked
                </Text>
              </View>
              {QC.map((q) => (
                <Check key={q} label={q} checked={!!qc[q]} onPress={() => setQc({ ...qc, [q]: !qc[q] })} />
              ))}
              <Button
                label="Repair done, ready for delivery"
                busy={busy}
                disabled={qcDone !== QC.length}
                onPress={() => act(() => rpc('repair_advance', { p_booking: jobId, p_status: 'ready', p_note: 'Repaired and tested: ' + QC.join(', ') }), () => setQc({}))}
              />
              <Hint text="Tick every check. If the phone does not have something, tick it too." />
            </NextStep>
          );
        case 'awaiting_approval':
          return (
            <NextStep title="Waiting for the customer's OK" tone="calm">
              <Muted>Carry on with the approved work only. This page refreshes by itself when the customer answers.</Muted>
            </NextStep>
          );
        case 'ready':
          return (
            <NextStep title="Repaired and tested" tone="good">
              <Muted>Keep it in the sealed pouch. The rider collects it from the bench.</Muted>
            </NextStep>
          );
        case 'out_for_delivery':
        case 'delivered':
          return (
            <NextStep title={j.status === 'delivered' ? 'Delivered' : 'Out for delivery'} tone="good">
              <Muted>Nothing more to do on this one.</Muted>
            </NextStep>
          );
        default:
          return null;
      }
    }
    return null;
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: j.booking_no, headerLeft: homeBack() }} />

      <FadeIn from={10}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: lk.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={lk.icon} size={23} color={lk.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text, letterSpacing: -0.3 }}>{j.model_text}</Text>
              <Muted>{j.booking_no}</Muted>
            </View>
            <Pill text={STATUS_LABEL[j.status]} tone={j.status === 'awaiting_approval' ? 'amber' : j.status === 'delivered' || j.status === 'ready' ? 'green' : j.status === 'cancelled' ? 'red' : 'blue'} />
          </View>
          {j.status !== 'cancelled' ? <Stepper steps={STAGES} current={stageIndex(j.status)} /> : null}
        </Card>
      </FadeIn>

      <FadeIn delay={80} from={12}>{nextStep()}</FadeIn>

      {isRider && j.status === 'confirmed' && j.rider_id === me ? (
        <Card>
          <Pressable
            onPress={() => {
              if (reprice) return setReprice(null);
              setReprice(items.filter((i) => i.approved !== false).map((i) => ({ issue_id: i.issue_id, grade: i.grade, price: String(Number(i.price) || '') })));
              setWhy('');
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            accessibilityRole="button"
          >
            <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="pricetag" size={18} color="#B45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>Price different after checking?</Text>
              <Muted>Change the repairs or price before pickup. The customer sees it in their app.</Muted>
            </View>
            <Ionicons name={reprice ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
          </Pressable>
          {reprice ? (
            <>
              {reprice.map((l, idx) => {
                const iss = cat.issues.find((i) => i.id === l.issue_id);
                return (
                  <View key={`${l.issue_id}-${idx}`} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 10, marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ flex: 1, fontWeight: '800', color: colors.text }}>{iss?.name ?? 'Repair'}</Text>
                      <Text style={{ color: colors.muted, fontWeight: '700' }}>₹</Text>
                      <TextInput
                        value={l.price}
                        onChangeText={(v) => setReprice(reprice.map((r, n) => (n === idx ? { ...r, price: v.replace(/\D/g, '') } : r)))}
                        keyboardType="number-pad"
                        accessibilityLabel={`Price for ${iss?.name ?? 'repair'}`}
                        style={[styles.input, { width: 96, paddingVertical: 6, marginBottom: 0 }]}
                      />
                      <Pressable onPress={() => setReprice(reprice.filter((_, n) => n !== idx))} accessibilityRole="button" accessibilityLabel={`Remove ${iss?.name ?? 'repair'}`} style={{ padding: 4 }}>
                        <Ionicons name="trash-outline" size={20} color={colors.bad} />
                      </Pressable>
                    </View>
                    {iss?.has_grades ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
                        {cat.grades.map((g) => (
                          <Chip
                            key={g.code}
                            label={g.name}
                            active={(l.grade ?? 'local') === g.code}
                            onPress={() => {
                              setReprice(reprice.map((r, n) => (n === idx ? { ...r, grade: g.code } : r)));
                              suggest(idx, l.issue_id, g.code);
                            }}
                          />
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              <Text style={[styles.label, { marginTop: 12 }]}>Add a repair</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {cat.issues
                  .filter((i) => !reprice.some((r) => r.issue_id === i.id))
                  .map((i) => (
                    <Chip
                      key={i.id}
                      label={`+ ${i.name}`}
                      onPress={() => {
                        const grade = i.has_grades ? 'local' : null;
                        setReprice([...reprice, { issue_id: i.id, grade, price: '' }]);
                        suggest(reprice.length, i.id, grade);
                      }}
                    />
                  ))}
              </View>
              <Text style={styles.label}>Why is the price changing? (customer sees this)</Text>
              <TextInput value={why} onChangeText={setWhy} placeholder="e.g. Frame is also bent, needs the original screen" placeholderTextColor={colors.muted} style={[styles.input, { marginBottom: 8 }]} />
              <Line label={`New total (was ${rupees(j.total)})`} value={rupees(repriceTotal)} strong />
              <Button
                label="Send new price to customer"
                busy={busy}
                disabled={!reprice.length || !why.trim() || reprice.some((l) => !(Number(l.price) > 0))}
                onPress={() =>
                  act(
                    () => rpc('repair_doorstep_price', {
                      p_booking: jobId,
                      p_items: reprice.map((l) => ({ issue_id: l.issue_id, grade: cat.issues.find((i) => i.id === l.issue_id)?.has_grades ? l.grade ?? 'local' : null, price: Number(l.price) })),
                      p_note: why.trim(),
                    }),
                    () => {
                      setReprice(null);
                      setWhy('');
                      alert('New price sent', 'Ask the customer to check it in their app. Take the pickup code only if they agree.');
                    },
                  )
                }
              />
              {reprice.some((l) => !(Number(l.price) > 0)) ? <Hint text="Enter a price for every repair." /> : !why.trim() ? <Hint text="Write why the price is changing." /> : null}
            </>
          ) : null}
          {j.price_changed_at && !reprice ? (
            <View style={{ backgroundColor: '#FEF3C7', borderRadius: 12, padding: 10, marginTop: 10 }}>
              <Text style={{ color: '#92400E', fontWeight: '800' }}>
                Price changed from {rupees(j.price_changed_from)} to {rupees(j.total)}. The customer must agree before giving the pickup code.
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {isTech && j.status === 'on_bench' && mine ? (
        <Card>
          <Pressable onPress={() => setShowExtra(!showExtra)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="add" size={20} color="#B45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>Found more to fix?</Text>
              <Muted>Ask the customer to approve extra work and price.</Muted>
            </View>
            <Ionicons name={showExtra ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
          </Pressable>
          {showExtra ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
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
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 17 }}>{j.customer_name.trim().charAt(0).toUpperCase()}</Text>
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
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 16 }}>
          <IconAction icon="call" label="Call" onPress={() => Linking.openURL(`tel:+91${j.customer_phone}`)} />
          <IconAction
            icon="logo-whatsapp"
            label="WhatsApp"
            tint="#15803D"
            bg="#DCFCE7"
            onPress={() => Linking.openURL(whatsappUrl(j.customer_phone, `Hi ${j.customer_name}, this is AK Mobifix about your ${j.model_text} (${j.booking_no}).`))}
          />
          {isRider ? <IconAction icon="navigate" label="Directions" tint="#0891B2" bg="#CFFAFE" onPress={() => Linking.openURL(mapsUrl(j))} /> : null}
        </View>
      </Card>

      <Card>
        <CardTitle icon="construct">Repair</CardTitle>
        {items.map((i) => (
          <Line
            key={i.id}
            label={`${issueName(i.issue_id)}${gradeName(i.grade) ? ` · ${gradeName(i.grade)}` : ''}${i.approved === null ? ' (waiting OK)' : i.approved === false ? ' (declined)' : ''}`}
            value={Number(i.price) ? rupees(i.price) : 'On check'}
          />
        ))}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 6 }} />
        <Line label="Total to collect" value={rupees(j.total)} strong />
        {j.description ? (
          <View style={{ backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginTop: 8 }}>
            <Text style={{ color: colors.text, fontStyle: 'italic' }}>“{j.description}”</Text>
          </View>
        ) : null}
      </Card>

      <Card>
        <CardTitle icon="eye">Condition at pickup</CardTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {damage.length ? (
            damage.map(([k]) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FEF2F2', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Ionicons name="alert-circle" size={13} color={colors.bad} />
                <Text style={{ color: colors.bad, fontWeight: '700', fontSize: 13 }}>{CONDITION_LABEL[k] ?? k}</Text>
              </View>
            ))
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Ionicons name="checkmark-circle" size={13} color={colors.good} />
              <Text style={{ color: colors.good, fontWeight: '700', fontSize: 13 }}>Customer marked no damage</Text>
            </View>
          )}
        </View>
        {Object.keys(j.diagnosis ?? {}).length ? (
          <>
            <Text style={{ fontWeight: '800', color: colors.text, marginTop: 12 }}>Guided check answers</Text>
            {Object.entries(j.diagnosis).map(([k, v]) => (
              <Muted key={k}>
                {k.replace(/_/g, ' ')}: {v}
              </Muted>
            ))}
          </>
        ) : null}
        {allPhotos.length ? (
          <ScrollView horizontal style={{ marginTop: 12 }} showsHorizontalScrollIndicator={false}>
            {allPhotos.map((p) => (
              <Photo key={p} path={p} />
            ))}
          </ScrollView>
        ) : null}
      </Card>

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
                <Text style={{ fontWeight: '700', color: colors.text }}>{e.note || STATUS_LABEL[e.status as keyof typeof STATUS_LABEL] || e.status}</Text>
                <Muted>{shortDate(e.at)}</Muted>
              </View>
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

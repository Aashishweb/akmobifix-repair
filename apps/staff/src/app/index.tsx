import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ask } from '../components/dialog';
import { EmptyState, INK, MiniAction, NIGHT, SectionHead, type IconName } from '../components/kit';
import { FadeIn, PressScale, PulseDot } from '../components/motion';
import { colors } from '../components/ui';
import { ROLE_LABEL, useCrew, type CrewRole } from '../lib/crew';
import { rupees, timeOnly } from '../lib/format';
import { sessionPhone } from '../lib/phoneLogin';
import { JOB_SELECT, type Job, type Status } from '../lib/repair';
import { greeting, look, mapsUrl, task, timing, whatsappUrl } from '../lib/stage';
import { supabase } from '../lib/supabase';
import { must, useLoad } from '../lib/useLoad';
import { signOutHere } from '../lib/who';

const ROLE_ICON: Record<CrewRole, IconName> = { technician: 'construct', rider: 'bicycle', camera: 'videocam' };

interface Group {
  title: string;
  short: string;
  icon: IconName;
  jobs: Job[];
  empty: string;
  hideEmpty?: boolean;
}

/** Earliest pickup first; "as soon as possible" counts as earliest. */
function byPickup(a: Job, b: Job) {
  return (a.pickup_at ? Date.parse(a.pickup_at) : 0) - (b.pickup_at ? Date.parse(b.pickup_at) : 0);
}

function groupsFor(role: CrewRole | undefined, jobs: Job[], me: string | undefined): Group[] {
  const is = (...s: Status[]) => (j: Job) => s.includes(j.status);
  if (role === 'rider') {
    return [
      { title: 'Pickups', short: 'Pickups', icon: 'bicycle', jobs: jobs.filter(is('confirmed')).sort(byPickup), empty: 'No pickups assigned to you right now.' },
      {
        title: 'Deliveries',
        short: 'Deliveries',
        icon: 'home',
        jobs: [...jobs.filter(is('out_for_delivery')), ...jobs.filter(is('ready'))],
        empty: 'No deliveries yet. Repaired phones show up here.',
      },
      { title: 'Carrying to the bench', short: 'In your bag', icon: 'cube', jobs: jobs.filter(is('picked_up')), empty: 'Nothing in your bag.' },
    ];
  }
  if (role === 'camera') {
    return [{ title: 'Phones on the bench', short: 'On the bench', icon: 'videocam', jobs, empty: 'No repair is running. A job appears here when the technician taps Start repair.' }];
  }
  const benching = is('on_bench', 'awaiting_approval');
  return [
    { title: 'On my bench', short: 'My bench', icon: 'construct', jobs: jobs.filter((j) => benching(j) && j.technician_id === me), empty: 'Nothing on your bench.' },
    { title: 'Waiting to start', short: 'Waiting', icon: 'cube', jobs: jobs.filter(is('picked_up')), empty: 'No phones waiting at the bench.' },
    { title: 'Ready for delivery', short: 'Ready', icon: 'shield-checkmark', jobs: jobs.filter(is('ready')), empty: 'None ready yet.' },
    { title: 'Other benches', short: 'Others', icon: 'people', jobs: jobs.filter((j) => benching(j) && j.technician_id !== me), empty: '', hideEmpty: true },
  ];
}

/** The one job this person should open next. */
function upNext(role: CrewRole | undefined, jobs: Job[], me: string | undefined): number | undefined {
  const first = (f: (j: Job) => boolean, list = jobs) => list.find(f)?.id;
  if (role === 'rider') return first((j) => j.status === 'out_for_delivery') ?? first((j) => j.status === 'confirmed', [...jobs].sort(byPickup)) ?? first((j) => j.status === 'ready');
  if (role === 'camera') return jobs[0]?.id;
  return first((j) => j.status === 'on_bench' && j.technician_id === me) ?? first((j) => j.status === 'picked_up');
}

function Tag({ icon, text, tone = 'gray' }: { icon: IconName; text: string; tone?: 'gray' | 'red' | 'amber' | 'green' }) {
  const [bg, fg] = { gray: ['#F1F5F9', '#475569'], red: ['#FEE2E2', '#B91C1C'], amber: ['#FEF3C7', '#92400E'], green: ['#DCFCE7', '#15803D'] }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
      <Ionicons name={icon} size={12} color={fg} />
      <Text style={{ color: fg, fontWeight: '700', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

function JobCard({ j, role, me, next, onOpen }: { j: Job; role?: CrewRole; me?: string; next: boolean; onOpen: () => void }) {
  const lk = look(j.status);
  const t = timing(j);
  const rider = role === 'rider';
  const onRoad = rider && (j.status === 'confirmed' || j.status === 'out_for_delivery');
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      style={{
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        borderWidth: next ? 2 : 1,
        borderColor: next ? colors.accent : colors.border,
        shadowColor: next ? colors.accent : '#0F172A',
        shadowOpacity: next ? 0.2 : 0.05,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        overflow: 'hidden',
      }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: lk.color }} />
      {next ? (
        <View style={{ position: 'absolute', right: 0, top: 0, backgroundColor: colors.accent, borderBottomLeftRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ color: INK, fontWeight: '900', fontSize: 11, letterSpacing: 0.8 }}>UP NEXT</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: lk.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={lk.icon} size={22} color={lk.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ fontWeight: '900', fontSize: 17, color: colors.text, letterSpacing: -0.2, paddingRight: next ? 64 : 0 }}>
            {j.model_text}
          </Text>
          <Text style={{ color: lk.color, fontWeight: '800', fontSize: 13, marginTop: 2 }}>{task(j, role, me)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#CBD5E1" />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
        <Tag icon="person" text={j.customer_name} />
        {j.repair_areas?.name ? <Tag icon="location" text={j.repair_areas.name} /> : null}
        <Tag icon="time" text={t.text} tone={t.tone} />
        {rider && (j.status === 'ready' || j.status === 'out_for_delivery') ? <Tag icon="cash" text={`Collect ${rupees(j.total)}`} tone="green" /> : null}
        <Tag icon="receipt-outline" text={j.booking_no} />
      </View>
      {onRoad ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <MiniAction icon="call" label="Call" onPress={() => Linking.openURL(`tel:+91${j.customer_phone}`)} />
          <MiniAction icon="navigate" label="Map" onPress={() => Linking.openURL(mapsUrl(j))} />
          <MiniAction
            icon="logo-whatsapp"
            label="WhatsApp"
            tint="#15803D"
            onPress={() => Linking.openURL(whatsappUrl(j.customer_phone, `Hi ${j.customer_name}, this is AK Mobifix about your ${j.model_text} (${j.booking_no}).`))}
          />
        </View>
      ) : null}
    </PressScale>
  );
}

export default function Home() {
  const { crew, session } = useCrew();
  const me = session?.user.id;
  const insets = useSafeAreaInsets();
  const [updated, setUpdated] = useState<string | null>(null);
  const { data, reload, refreshing, refresh } = useLoad(async () => {
    const statuses: Status[] =
      crew?.role === 'rider' ? ['confirmed', 'picked_up', 'ready', 'out_for_delivery']
        : crew?.role === 'camera' ? ['on_bench', 'awaiting_approval']
          : ['picked_up', 'on_bench', 'awaiting_approval', 'ready'];
    let q = supabase.from('repair_bookings').select(JOB_SELECT).in('status', statuses).order('created_at');
    if (crew?.role === 'rider') q = q.eq('rider_id', me ?? '');
    return must(await q) as Job[];
  }, [crew?.role, me], 'jobs');

  useEffect(() => {
    const t = setInterval(reload, 15_000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    if (data) setUpdated(timeOnly(new Date().toISOString()));
  }, [data]);

  const role = crew?.role;
  const jobs = data ?? [];
  const groups = groupsFor(role, jobs, me);
  const nextId = upNext(role, jobs, me);
  const open = (j: Job) => router.push(role === 'camera' ? `/camera/${j.id}` : `/job/${j.id}`);
  const who = sessionPhone(session?.user) || session?.user.email || '';
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  async function signOut() {
    if (await ask('Sign out?', 'You will need to log in again to see your jobs.', 'Sign out', 'Stay')) signOutHere();
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" />}
    >
      {/* Hero */}
      <View style={{ backgroundColor: INK, paddingTop: insets.top + 16, paddingBottom: 22, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 360, height: 360, borderRadius: 180, backgroundColor: NIGHT, right: -140, top: -160 }} />
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="build" size={16} color={INK} />
              </View>
              <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>AK Mobifix</Text>
              <Text style={{ color: '#94A3B8', fontWeight: '700', fontSize: 13 }}>Staff</Text>
            </View>
            <PressScale
              onPress={reload}
              accessibilityRole="button"
              accessibilityLabel="Refresh"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}
            >
              <PulseDot color="#22C55E" size={7} />
              <Text style={{ color: '#CBD5E1', fontSize: 12, fontWeight: '700' }}>{updated ? `Live · ${updated}` : 'Loading…'}</Text>
            </PressScale>
          </View>

          <FadeIn delay={60}>
            <Text style={{ color: '#AEBBD3', fontSize: 15, marginTop: 22 }}>{greeting()},</Text>
            <Text style={{ color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.6 }}>{crew?.name ?? ''}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
              {role ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(245,158,11,0.16)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Ionicons name={ROLE_ICON[role]} size={13} color={colors.accent} />
                  <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 12 }}>{ROLE_LABEL[role]}</Text>
                </View>
              ) : null}
              <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '600' }}>{today}</Text>
            </View>
          </FadeIn>

          <FadeIn delay={140}>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              {groups
                .filter((g) => !g.hideEmpty)
                .slice(0, 3)
                .map((g) => (
                  <View key={g.title} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 16, padding: 12 }}>
                    <Ionicons name={g.icon} size={16} color={colors.accent} />
                    <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900', marginTop: 4 }}>{data ? g.jobs.length : '–'}</Text>
                    <Text numberOfLines={1} style={{ color: '#AEBBD3', fontSize: 12, fontWeight: '700' }}>{g.short}</Text>
                  </View>
                ))}
            </View>
          </FadeIn>
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 8 }}>
        {role === 'camera' ? (
          <View style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.primarySoft, borderRadius: 18, padding: 14, marginTop: 14 }}>
            <Ionicons name="phone-portrait-outline" size={22} color={colors.primary} />
            <Text style={{ flex: 1, color: colors.primary, lineHeight: 20 }}>
              Put this phone on the stand above the repair mat. Tap the job being repaired to go live for that customer.
            </Text>
          </View>
        ) : null}

        {groups.map((g) =>
          g.hideEmpty && !g.jobs.length ? null : (
            <View key={g.title}>
              <SectionHead title={g.title} count={g.jobs.length} icon={g.icon} />
              {g.jobs.length ? (
                g.jobs.map((j, i) => (
                  <FadeIn key={j.id} delay={Math.min(i, 5) * 50} from={10}>
                    <JobCard j={j} role={role} me={me} next={j.id === nextId} onOpen={() => open(j)} />
                  </FadeIn>
                ))
              ) : (
                <EmptyState icon={g.icon} text={data ? g.empty : 'Loading…'} />
              )}
            </View>
          ),
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 26, padding: 14, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>{(crew?.name ?? '?').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: colors.text }}>{crew?.name}</Text>
            <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>{who}</Text>
          </View>
          <PressScale onPress={signOut} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}>
            <Ionicons name="log-out-outline" size={16} color={colors.bad} />
            <Text style={{ color: colors.bad, fontWeight: '800', fontSize: 13 }}>Sign out</Text>
          </PressScale>
        </View>
      </View>
    </ScrollView>
  );
}

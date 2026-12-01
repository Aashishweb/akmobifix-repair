import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, colors, Empty, Muted, Pill } from '../components/ui';
import { Screen } from '../components/ui';
import { ROLE_LABEL, useCrew } from '../lib/crew';
import { shortDate, timeOnly } from '../lib/format';
import { JOB_SELECT, STATUS_LABEL, type Job, type Status } from '../lib/repair';
import { supabase } from '../lib/supabase';
import { must, useLoad } from '../lib/useLoad';

function JobRow({ j, onPress }: { j: Job; onPress: () => void }) {
  const tone = j.status === 'awaiting_approval' ? 'amber' : j.status === 'ready' ? 'green' : 'blue';
  return (
    <Pressable onPress={onPress}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, flex: 1 }}>{j.model_text}</Text>
          <Pill text={STATUS_LABEL[j.status]} tone={tone} />
        </View>
        <Muted>
          {j.booking_no} · {j.customer_name} · {j.repair_areas?.name ?? ''}
        </Muted>
        <Muted>{j.pickup_at ? `Pickup ${shortDate(j.pickup_at)}` : `Booked ${timeOnly(j.created_at)}, pickup ASAP`}</Muted>
      </Card>
    </Pressable>
  );
}

function Section({ title, jobs, empty, onOpen }: { title: string; jobs: Job[]; empty: string; onOpen: (j: Job) => void }) {
  return (
    <>
      <Text style={{ fontSize: 17, fontWeight: '900', color: colors.text, marginTop: 8, marginBottom: 8 }}>
        {title} {jobs.length ? `(${jobs.length})` : ''}
      </Text>
      {jobs.length ? jobs.map((j) => <JobRow key={j.id} j={j} onPress={() => onOpen(j)} />) : <Empty text={empty} />}
    </>
  );
}

export default function Home() {
  const { crew, session } = useCrew();
  const me = session?.user.id;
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

  const jobs = data ?? [];
  const open = (j: Job) => router.push(crew?.role === 'camera' ? `/camera/${j.id}` : `/job/${j.id}`);

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Stack.Screen options={{ title: crew ? ROLE_LABEL[crew.role] : 'AK Mobifix Staff' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <Ionicons name="person-circle" size={34} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '900', fontSize: 17, color: colors.text }}>Hi {crew?.name}</Text>
          <Muted>{crew ? ROLE_LABEL[crew.role] : ''}</Muted>
        </View>
      </View>

      {crew?.role === 'technician' ? (
        <>
          <Section title="On my bench" jobs={jobs.filter((j) => (j.status === 'on_bench' || j.status === 'awaiting_approval') && j.technician_id === me)} empty="Nothing on your bench." onOpen={open} />
          <Section title="Waiting to start" jobs={jobs.filter((j) => j.status === 'picked_up')} empty="No phones waiting." onOpen={open} />
          <Section title="Ready for delivery" jobs={jobs.filter((j) => j.status === 'ready')} empty="None." onOpen={open} />
          <Section title="Other benches" jobs={jobs.filter((j) => (j.status === 'on_bench' || j.status === 'awaiting_approval') && j.technician_id !== me)} empty="None." onOpen={open} />
        </>
      ) : null}

      {crew?.role === 'rider' ? (
        <>
          <Section title="Pickups" jobs={jobs.filter((j) => j.status === 'confirmed')} empty="No pickups assigned." onOpen={open} />
          <Section title="Deliveries" jobs={jobs.filter((j) => j.status === 'ready' || j.status === 'out_for_delivery')} empty="No deliveries yet." onOpen={open} />
          <Section title="Carrying to the bench" jobs={jobs.filter((j) => j.status === 'picked_up')} empty="None." onOpen={open} />
        </>
      ) : null}

      {crew?.role === 'camera' ? (
        <>
          <Card style={{ backgroundColor: colors.primarySoft }}>
            <Text style={{ fontWeight: '800', color: colors.primary }}>Bench camera</Text>
            <Muted>Put this phone on the stand above the repair mat. Tap the job being repaired to go live for that customer.</Muted>
          </Card>
          <Section title="Phones on the bench" jobs={jobs} empty="No repair is running. A job appears here when the technician taps Start repair." onOpen={open} />
        </>
      ) : null}

      <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}

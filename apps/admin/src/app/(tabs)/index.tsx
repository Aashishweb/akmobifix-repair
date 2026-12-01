import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Card, Chip, colors, Empty, Muted, Pill, Screen, Stat } from '../../components/ui';
import { rupees, shortDate } from '../../lib/format';
import { JOB_SELECT, STATUS_LABEL, type Job, type Status } from '../../lib/repair';
import { supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

const FILTERS: { key: string; label: string; statuses: Status[] | null }[] = [
  { key: 'action', label: 'Needs action', statuses: ['booked', 'confirmed', 'ready'] },
  { key: 'active', label: 'In progress', statuses: ['quoted', 'confirmed', 'picked_up', 'on_bench', 'awaiting_approval', 'ready', 'out_for_delivery'] },
  { key: 'delivered', label: 'Delivered', statuses: ['delivered'] },
  { key: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
  { key: 'all', label: 'All', statuses: null },
];

/** What admin should do next, shown on each row. */
function nextStep(j: Job): string | null {
  if (j.status === 'booked') return 'Check price and confirm';
  if (j.status === 'confirmed' && !j.rider_id) return 'Assign a rider';
  if (j.status === 'ready' && !j.rider_id) return 'Assign a rider for delivery';
  return null;
}

export default function Bookings() {
  const [filter, setFilter] = useState('action');
  const seen = useRef<number | null>(null);
  const { data, reload, refreshing, refresh } = useLoad(async () => {
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const [all, today] = await Promise.all([
      supabase.from('repair_bookings').select(JOB_SELECT).order('created_at', { ascending: false }).limit(300),
      supabase.from('repair_bookings').select('total').eq('status', 'delivered').gte('delivered_at', since.toISOString()),
    ]);
    const t = must(today) as { total: number }[];
    return { jobs: must(all) as Job[], deliveredToday: t.length, revenueToday: t.reduce((s, r) => s + Number(r.total), 0) };
  }, [], 'bookings');

  // New booking: beep in the browser and refresh every 20 seconds.
  useEffect(() => {
    const t = setInterval(reload, 20_000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    const newest = data?.jobs[0]?.id ?? null;
    if (seen.current !== null && newest !== null && newest > seen.current && Platform.OS === 'web') {
      try {
        const ctx = new AudioContext();
        const o = ctx.createOscillator();
        o.connect(ctx.destination);
        o.frequency.value = 880;
        o.start();
        o.stop(ctx.currentTime + 0.25);
      } catch {
        /* sound is optional */
      }
    }
    if (newest !== null) seen.current = newest;
  }, [data?.jobs]);

  const jobs = data?.jobs ?? [];
  const f = FILTERS.find((x) => x.key === filter)!;
  let shown = f.statuses ? jobs.filter((j) => f.statuses!.includes(j.status)) : jobs;
  if (filter === 'action') shown = shown.filter((j) => nextStep(j));
  const count = (s: Status[]) => jobs.filter((j) => s.includes(j.status)).length;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ marginBottom: 12 }}>
        {[
          ['New', String(count(['booked']))],
          ['Waiting customer OK', String(count(['quoted', 'awaiting_approval']))],
          ['To pick up', String(count(['confirmed']))],
          ['On the bench', String(count(['picked_up', 'on_bench']))],
          ['To deliver', String(count(['ready', 'out_for_delivery']))],
          ['Delivered today', String(data?.deliveredToday ?? 0)],
          ['Revenue today', rupees(data?.revenueToday ?? 0)],
        ].map(([l, v]) => (
          <View key={l} style={{ minWidth: 130 }}>
            <Stat label={l} value={v} />
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {FILTERS.map((x) => (
          <Chip key={x.key} label={x.label} active={filter === x.key} onPress={() => setFilter(x.key)} />
        ))}
      </View>
      {shown.length === 0 ? <Empty text={filter === 'action' ? 'Nothing needs you right now.' : 'No bookings here.'} /> : null}
      {shown.map((j) => {
        const step = nextStep(j);
        return (
          <Pressable key={j.id} onPress={() => router.push(`/booking/${j.id}`)}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, flex: 1 }}>
                  {j.booking_no} · {j.model_text}
                </Text>
                <Pill text={STATUS_LABEL[j.status]} tone={j.status === 'cancelled' ? 'red' : j.status === 'delivered' ? 'green' : j.status === 'booked' ? 'amber' : 'blue'} />
              </View>
              <Muted>
                {j.customer_name} · {j.customer_phone} · {j.repair_areas?.name} · {rupees(j.total)}
              </Muted>
              <Muted>
                {shortDate(j.created_at)}
                {j.pickup_at ? ` · pickup ${shortDate(j.pickup_at)}` : ' · pickup ASAP'}
              </Muted>
              {step ? <Text style={{ color: '#B45309', fontWeight: '800', marginTop: 4 }}>→ {step}</Text> : null}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

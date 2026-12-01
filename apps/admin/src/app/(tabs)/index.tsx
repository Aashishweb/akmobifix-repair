import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { EmptyState, type IconName } from '../../components/kit';
import { FadeIn, PressScale, PulseDot } from '../../components/motion';
import { Chip, colors, Pill, Screen } from '../../components/ui';
import { rupees, shortDate, timeOnly } from '../../lib/format';
import { JOB_SELECT, STATUS_LABEL, type Job, type Status } from '../../lib/repair';
import { look } from '../../lib/stage';
import { supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

interface Filter {
  key: string;
  label: string;
  statuses: Status[] | null;
}

const FILTERS: Filter[] = [
  { key: 'action', label: 'Needs action', statuses: ['booked', 'confirmed', 'ready'] },
  { key: 'active', label: 'In progress', statuses: ['quoted', 'confirmed', 'picked_up', 'on_bench', 'awaiting_approval', 'ready', 'out_for_delivery'] },
  { key: 'delivered', label: 'Delivered', statuses: ['delivered'] },
  { key: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
  { key: 'all', label: 'All', statuses: null },
];

/** The tiles at the top. Tapping one shows just those bookings. */
const TILES: { key: string; label: string; short: string; icon: IconName; color: string; soft: string; statuses: Status[] }[] = [
  { key: 'new', label: 'New', short: 'New', icon: 'sparkles', color: '#B45309', soft: '#FEF3C7', statuses: ['booked'] },
  { key: 'waiting', label: 'Waiting customer OK', short: 'Waiting OK', icon: 'hourglass', color: '#7C3AED', soft: '#EDE9FE', statuses: ['quoted', 'awaiting_approval'] },
  { key: 'pickup', label: 'To pick up', short: 'To pick up', icon: 'bicycle', color: '#2563EB', soft: '#DBEAFE', statuses: ['confirmed'] },
  { key: 'bench', label: 'On the bench', short: 'On bench', icon: 'construct', color: '#D97706', soft: '#FEF3C7', statuses: ['picked_up', 'on_bench'] },
  { key: 'deliver', label: 'To deliver', short: 'To deliver', icon: 'home', color: '#0891B2', soft: '#CFFAFE', statuses: ['ready', 'out_for_delivery'] },
];

/** What admin should do next, shown on each row. */
function nextStep(j: Job): string | null {
  if (j.status === 'booked') return 'Check price and confirm';
  if (j.status === 'confirmed' && !j.rider_id) return 'Assign a rider';
  if (j.status === 'ready' && !j.rider_id) return 'Assign a rider for delivery';
  return null;
}

function tone(s: Status): 'red' | 'green' | 'amber' | 'blue' {
  return s === 'cancelled' ? 'red' : s === 'delivered' || s === 'ready' ? 'green' : s === 'booked' || s === 'awaiting_approval' ? 'amber' : 'blue';
}

function Tile({ label, value, icon, color, soft, active, onPress, wide, basis }: { label: string; value: string; icon: IconName; color: string; soft: string; active?: boolean; onPress?: () => void; wide: boolean; basis?: string }) {
  return (
    <PressScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      outerStyle={{ flexGrow: 1, flexBasis: wide ? 0 : (basis ?? '30%'), minWidth: wide ? 128 : 96 }}
      style={{
        backgroundColor: '#fff',
        borderRadius: wide ? 18 : 16,
        padding: wide ? 14 : 11,
        borderWidth: active ? 2 : 1,
        borderColor: active ? colors.primary : colors.border,
        shadowColor: '#0F172A',
        shadowOpacity: 0.05,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      <View style={{ flexDirection: wide ? 'column' : 'row', alignItems: wide ? 'flex-start' : 'center', justifyContent: 'space-between' }}>
        <View style={{ width: wide ? 34 : 28, height: wide ? 34 : 28, borderRadius: 10, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={wide ? 18 : 15} color={color} />
        </View>
        <Text style={{ fontSize: wide ? 26 : 21, fontWeight: '900', color: colors.text, marginTop: wide ? 10 : 0, letterSpacing: -0.5 }}>{value}</Text>
      </View>
      <Text numberOfLines={1} style={{ color: colors.muted, fontSize: wide ? 13 : 12, fontWeight: '600', marginTop: wide ? 0 : 6 }}>{label}</Text>
    </PressScale>
  );
}

function Row({ j, crew, wide }: { j: Job; crew: Record<string, string>; wide: boolean }) {
  const lk = look(j.status);
  const step = nextStep(j);
  const team = [j.rider_id ? `Rider ${crew[j.rider_id] ?? ''}` : null, j.technician_id ? `Tech ${crew[j.technician_id] ?? ''}` : null].filter(Boolean).join(' · ');
  return (
    <PressScale
      onPress={() => router.push(`/booking/${j.id}`)}
      accessibilityRole="link"
      style={{
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: step ? '#FCD34D' : colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        shadowColor: '#0F172A',
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
      }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: lk.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={lk.icon} size={21} color={lk.color} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 }}>
          <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>{j.booking_no}</Text>
          <Text style={{ fontWeight: '700', fontSize: 15, color: colors.text }}>{j.model_text}</Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {j.customer_name} · {j.customer_phone} · {j.repair_areas?.name ?? ''}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          Booked {shortDate(j.created_at)} · {j.pickup_at ? `pickup ${shortDate(j.pickup_at)}` : 'pickup ASAP'}
          {team ? ` · ${team}` : ''}
        </Text>
        {step ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: '#FEF3C7', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, marginTop: 3 }}>
            <Ionicons name="arrow-forward-circle" size={14} color="#B45309" />
            <Text style={{ color: '#92400E', fontWeight: '800', fontSize: 12 }}>{step}</Text>
          </View>
        ) : null}
        {!wide ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <Pill text={STATUS_LABEL[j.status]} tone={tone(j.status)} />
            <Text style={{ fontWeight: '900', color: colors.text }}>{rupees(j.total)}</Text>
          </View>
        ) : null}
      </View>
      {wide ? (
        <View style={{ alignItems: 'flex-end', gap: 6, minWidth: 150 }}>
          <Pill text={STATUS_LABEL[j.status]} tone={tone(j.status)} />
          <Text style={{ fontWeight: '900', fontSize: 17, color: colors.text }}>{rupees(j.total)}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
    </PressScale>
  );
}

export default function Bookings() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [filter, setFilter] = useState('action');
  const [query, setQuery] = useState('');
  const [updated, setUpdated] = useState<string | null>(null);
  const seen = useRef<number | null>(null);
  const { data, reload, refreshing, refresh } = useLoad(async () => {
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const [all, today, crew] = await Promise.all([
      supabase.from('repair_bookings').select(JOB_SELECT).order('created_at', { ascending: false }).limit(300),
      supabase.from('repair_bookings').select('total').eq('status', 'delivered').gte('delivered_at', since.toISOString()),
      supabase.from('repair_crew').select('user_id, name'),
    ]);
    const t = must(today) as { total: number }[];
    const names: Record<string, string> = {};
    for (const c of (crew.data ?? []) as { user_id: string; name: string }[]) names[c.user_id] = c.name;
    return { jobs: must(all) as Job[], deliveredToday: t.length, revenueToday: t.reduce((s, r) => s + Number(r.total), 0), names };
  }, [], 'bookings');

  // New booking: beep in the browser and refresh every 20 seconds.
  useEffect(() => {
    const t = setInterval(reload, 20_000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    if (data) setUpdated(timeOnly(new Date().toISOString()));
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
  }, [data]);

  const jobs = data?.jobs ?? [];
  const count = (s: Status[]) => jobs.filter((j) => s.includes(j.status)).length;
  const tile = TILES.find((t) => t.key === filter);
  const f = FILTERS.find((x) => x.key === filter);
  const q = query.trim().toLowerCase();
  let shown: Job[];
  if (q) {
    const digits = q.replace(/\D/g, '');
    shown = jobs.filter(
      (j) =>
        j.booking_no.toLowerCase().includes(q) ||
        j.customer_name.toLowerCase().includes(q) ||
        j.model_text.toLowerCase().includes(q) ||
        (digits.length >= 3 && j.customer_phone.includes(digits)),
    );
  } else if (tile) {
    shown = jobs.filter((j) => tile.statuses.includes(j.status));
  } else {
    shown = f?.statuses ? jobs.filter((j) => f.statuses!.includes(j.status)) : jobs;
    if (filter === 'action') shown = shown.filter((j) => nextStep(j));
  }
  const actionCount = jobs.filter((j) => nextStep(j)).length;
  const heading = q ? `Search results (${shown.length})` : tile ? `${tile.label} (${shown.length})` : `${f?.label ?? ''} (${shown.length})`;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 }}>
        <Text style={{ color: colors.muted, fontWeight: '700' }}>
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        <Pressable onPress={reload} accessibilityRole="button" accessibilityLabel="Refresh" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
          <PulseDot color="#22C55E" size={7} />
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{updated ? `Live · ${updated}` : 'Loading…'}</Text>
        </Pressable>
      </View>

      <FadeIn from={10}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          {TILES.map((t) => (
            <Tile
              key={t.key}
              wide={wide}
              label={wide ? t.label : t.short}
              value={data ? String(count(t.statuses)) : '–'}
              icon={t.icon}
              color={t.color}
              soft={t.soft}
              active={filter === t.key && !q}
              onPress={() => {
                setQuery('');
                setFilter(filter === t.key ? 'action' : t.key);
              }}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <Tile wide={wide} basis="46%" label="Delivered today" value={String(data?.deliveredToday ?? 0)} icon="checkmark-done" color={colors.good} soft="#DCFCE7" />
          <Tile wide={wide} basis="46%" label="Revenue today" value={rupees(data?.revenueToday ?? 0)} icon="wallet" color={colors.good} soft="#DCFCE7" />
        </View>
      </FadeIn>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, marginBottom: 12 }}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search booking no, name, phone or model"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          style={{ flex: 1, paddingVertical: 13, fontSize: 15, color: colors.text }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {FILTERS.map((x) => (
          <Chip
            key={x.key}
            label={x.key === 'action' && actionCount ? `${x.label} (${actionCount})` : x.label}
            active={filter === x.key && !q}
            onPress={() => {
              setQuery('');
              setFilter(x.key);
            }}
          />
        ))}
      </View>

      <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, marginTop: 6, marginBottom: 10 }}>{heading}</Text>
      {shown.length === 0 ? (
        <EmptyState
          icon={filter === 'action' && !q ? 'checkmark-circle' : 'file-tray-outline'}
          text={!data ? 'Loading…' : q ? 'No booking matches that search.' : filter === 'action' ? 'Nothing needs you right now.' : 'No bookings here.'}
        />
      ) : null}
      {shown.map((j) => (
        <Row key={j.id} j={j} crew={data?.names ?? {}} wide={wide} />
      ))}
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BottomBar, Card, Check, Chip, colors, Field, Loading, Muted, Screen, StepHeader, styles } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { sessionPhone } from '../../lib/phoneLogin';
import { loadCatalog } from '../../lib/repair';
import { useSession } from '../../lib/session';
import { errorText, supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { alert } from '../../components/dialog';

/** Pickup time choices. null = as soon as possible (within 2 hours). */
function slots(): { label: string; at: string | null }[] {
  const now = new Date();
  const at = (dayOffset: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const list: { label: string; at: string | null }[] = [{ label: 'Now (within 2 hours)', at: null }];
  for (const h of [12, 15, 18]) if (at(0, h).getTime() - now.getTime() > 2 * 3600_000) list.push({ label: `Today ${h > 12 ? h - 12 : h} ${h >= 12 ? 'PM' : 'AM'}`, at: at(0, h).toISOString() });
  for (const h of [10, 13, 16]) list.push({ label: `Tomorrow ${h > 12 ? h - 12 : h} ${h >= 12 ? 'PM' : 'AM'}`, at: at(1, h).toISOString() });
  return list;
}

const TERMS = [
  { key: 'lines', label: 'AK Mobifix is not responsible for lines or spots that appear on an old display when it is opened.' },
  { key: 'warranty', label: 'Warranty covers touch and function only, not new physical or water damage.' },
  { key: 'backup', label: 'I have backed up my data, or I accept the risk of data loss.' },
];

/** Step 5: where and when to pick up, contact details, and the terms. Then book. */
export default function Address() {
  const { draft, reset } = useBooking();
  const { session } = useSession();
  const { data } = useLoad(loadCatalog, [], 'catalog');
  const [areaId, setAreaId] = useState<number | null>(null);
  const [line, setLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pin, setPin] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [agreed, setAgreed] = useState<Record<string, boolean>>({});
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const slotList = slots();

  useEffect(() => {
    if (!session) return;
    if (!phone) setPhone(sessionPhone(session.user));
    const metaName = session.user.user_metadata?.name;
    if (!name && typeof metaName === 'string') setName(metaName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  async function locate() {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Location permission was not given.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      const [place] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
      if (place) {
        if (!line) setLine([place.name, place.street, place.district].filter(Boolean).join(', '));
        if (place.postalCode) setPin(place.postalCode);
        const match = data?.areas.find((a) =>
          a.pincodes.includes(place.postalCode ?? '') ||
          [place.district, place.subregion, place.city, place.name].some((x) => x && x.toLowerCase().includes(a.name.toLowerCase())),
        );
        if (match) setAreaId(match.id);
      }
    } catch (e) {
      alert('Could not get your location', errorText(e));
    }
    setLocating(false);
  }

  const allAgreed = TERMS.every((t) => agreed[t.key]);
  const ready = areaId && line.trim() && name.trim() && /^[6-9]\d{9}$/.test(phone.replace(/\D/g, '').slice(-10)) && allAgreed;

  async function book() {
    if (!session) {
      router.push('/login?next=/book/address');
      return;
    }
    setBusy(true);
    const { data: id, error } = await supabase.rpc('book_repair', {
      p: {
        model_id: draft.modelId,
        model_text: draft.modelText,
        items: draft.issues.map((issue_id) => ({ issue_id, grade: draft.grades[issue_id] ?? 'local' })),
        description: draft.description,
        condition: draft.condition,
        diagnosis: draft.diagnosis,
        photo_paths: draft.photoPaths,
        area_id: areaId,
        address: { line: line.trim(), landmark: landmark.trim(), pin: pin.trim() },
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        pickup_at: slot,
        name: name.trim(),
        phone,
        terms_accepted: allAgreed,
      },
    });
    setBusy(false);
    if (error) {
      alert('Could not book', error.message);
      return;
    }
    reset();
    router.dismissAll();
    router.push(`/repair/${id}`);
  }

  if (!data) return <Loading />;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <StepHeader step={5} total={5} title="Where should we pick it up?" />
        <Card>
          <Text style={styles.label}>Your area</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {data.areas.map((a) => (
              <Chip key={a.id} label={a.name} active={areaId === a.id} onPress={() => setAreaId(a.id)} />
            ))}
          </View>
          <Muted>We serve only these areas for now. More areas coming soon.</Muted>
          <Pressable onPress={locate} disabled={locating} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }}>
            <Ionicons name="navigate-circle-outline" size={22} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '800' }}>{locating ? 'Finding you…' : coords ? 'Location added ✓' : 'Use my current location'}</Text>
          </Pressable>
          <Field label="House / flat, building, street" value={line} onChangeText={setLine} placeholder="Flat 12, Shipra Suncity" />
          <Field label="Landmark (optional)" value={landmark} onChangeText={setLandmark} placeholder="Near the park gate" />
          <Field label="PIN code (optional)" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} />
        </Card>
        <Card>
          <Text style={styles.label}>Pickup time</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {slotList.map((s) => (
              <Chip key={s.label} label={s.label} active={slot === s.at} onPress={() => setSlot(s.at)} />
            ))}
          </View>
        </Card>
        <Card>
          <Field label="Your name" value={name} onChangeText={setName} />
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={14} placeholder="98xxxxxxxx" />
        </Card>
        <Card>
          <Text style={{ fontWeight: '800', color: colors.text, fontSize: 16 }}>Please agree</Text>
          {TERMS.map((t) => (
            <Check key={t.key} label={t.label} checked={!!agreed[t.key]} onPress={() => setAgreed({ ...agreed, [t.key]: !agreed[t.key] })} />
          ))}
          <Pressable onPress={() => router.push('/terms')}>
            <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 4 }}>Read the full repair terms ›</Text>
          </Pressable>
        </Card>
        {!session ? <Muted>You will log in with your mobile number on the next step.</Muted> : null}
      </Screen>
      <BottomBar label={session ? 'Book pickup' : 'Log in and book'} onPress={book} busy={busy} disabled={!ready} />
    </View>
  );
}

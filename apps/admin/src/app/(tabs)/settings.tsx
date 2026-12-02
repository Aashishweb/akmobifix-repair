import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Check, Chip, colors, Field, Loading, Muted, Screen, Title } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { say } from '../../lib/notify';
import { errorText, supabase } from '../../lib/supabase';
import { signOutHere } from '../../lib/who';
import { must, useLoad } from '../../lib/useLoad';

interface Settings { visit_fee: number; free_pickup: boolean; whatsapp: string | null; phone: string | null; gstin: string | null; udyam_no: string | null; address: string | null }
interface Area { id: number; name: string; pincodes: string[]; active: boolean }

export default function SettingsScreen() {
  const { session, admin } = useAuth();
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [free, setFree] = useState(false);
  const [newArea, setNewArea] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, reload } = useLoad(async () => {
    const [s, a] = await Promise.all([
      supabase.from('repair_settings').select('*').eq('id', 1).single(),
      supabase.from('repair_areas').select('*').order('sort_order'),
    ]);
    return { s: must(s) as Settings, areas: must(a) as Area[] };
  }, [], 'settings');

  useEffect(() => {
    if (data && !form) {
      const s = data.s;
      setForm({ visit_fee: String(Number(s.visit_fee)), whatsapp: s.whatsapp ?? '', phone: s.phone ?? '', gstin: s.gstin ?? '', udyam_no: s.udyam_no ?? '', address: s.address ?? '' });
      setFree(!!s.free_pickup);
    }
  }, [data, form]);

  if (!data || !form) return <Loading />;

  async function save() {
    setBusy(true);
    try {
      must(
        await supabase
          .from('repair_settings')
          .update({
            visit_fee: Number(form!.visit_fee) || 0,
            free_pickup: free,
            address: form!.address.trim() || null,
            whatsapp: form!.whatsapp.replace(/\D/g, '') || null,
            phone: form!.phone.trim() || null,
            gstin: form!.gstin.trim().toUpperCase() || null,
            udyam_no: form!.udyam_no.trim().toUpperCase() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', 1),
      );
      say('Saved');
    } catch (e) {
      say('Could not save', errorText(e));
    }
    setBusy(false);
  }

  async function area(fn: () => PromiseLike<{ error: unknown }>) {
    const { error } = await fn();
    if (error) say('Could not save', errorText(error));
    reload();
  }

  const f = (k: string) => ({ value: form[k], onChangeText: (v: string) => setForm({ ...form, [k]: v }) });

  return (
    <Screen>
      <Card>
        <Title>Business details</Title>
        <Muted>Customers see these on the home screen, tracker and bill.</Muted>
        <Field label="Pickup and drop fee (₹)" keyboardType="number-pad" {...f('visit_fee')} />
        <Check
          label={`Free pickup and drop offer (customers see ₹${Number(form.visit_fee) || 0} crossed out and FREE)`}
          checked={free}
          onPress={() => setFree(!free)}
        />
        <Field label="WhatsApp number (with 91)" keyboardType="phone-pad" placeholder="919876543210" {...f('whatsapp')} />
        <Field label="Call number" keyboardType="phone-pad" placeholder="+919876543210" {...f('phone')} />
        <Field label="GSTIN" autoCapitalize="characters" {...f('gstin')} />
        <Field label="Udyam registration number" autoCapitalize="characters" placeholder="UDYAM-UP-00-0000000" {...f('udyam_no')} />
        <Field label="Business address (printed on the GST bill)" multiline {...f('address')} />
        {!form.gstin.trim() ? <Muted>Add your GSTIN so customer bills show as Tax invoice with CGST and SGST.</Muted> : null}
        <Button label="Save" onPress={save} busy={busy} />
      </Card>
      <Card>
        <Title>Service areas</Title>
        <Muted>Customers can book only in active areas. Tap to switch on or off.</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {data.areas.map((a) => (
            <Chip key={a.id} label={`${a.active ? '✓ ' : ''}${a.name}`} active={a.active} onPress={() => area(() => supabase.from('repair_areas').update({ active: !a.active }).eq('id', a.id))} />
          ))}
        </View>
        <Field label="Add an area" value={newArea} onChangeText={setNewArea} placeholder="e.g. Kaushambi" />
        <Button
          label="Add area"
          kind="secondary"
          disabled={!newArea.trim()}
          onPress={() => area(async () => {
            const r = await supabase.from('repair_areas').insert({ name: newArea.trim(), sort_order: data.areas.length + 1 });
            if (!r.error) setNewArea('');
            return r;
          })}
        />
      </Card>
      <Card>
        <Text style={{ fontWeight: '800', color: colors.text }}>{admin?.name}</Text>
        <Muted>{session?.user.email} · {admin?.role === 'owner' ? 'Owner' : 'Manager'}</Muted>
        <Button label="Sign out" kind="secondary" onPress={() => signOutHere()} />
      </Card>
    </Screen>
  );
}

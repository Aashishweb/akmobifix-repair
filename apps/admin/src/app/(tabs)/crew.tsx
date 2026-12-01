import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Chip, colors, Field, Muted, Pill, Screen, Title } from '../../components/ui';
import { ask, say } from '../../lib/notify';
import { errorText, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

type Role = 'technician' | 'rider' | 'camera';
interface Crew { user_id: string; name: string; phone: string | null; role: Role; active: boolean }
const ROLE: Record<Role, string> = { technician: 'Technician', rider: 'Pickup and delivery', camera: 'Bench camera phone' };

export default function CrewScreen() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('technician');
  const [busy, setBusy] = useState(false);
  const { data, reload } = useLoad(async () => must(await supabase.from('repair_crew').select('*').order('role').order('name')) as Crew[], [], 'crew');

  async function add() {
    setBusy(true);
    const { error } = await supabase.rpc('repair_add_crew', { p_phone: phone, p_name: name, p_role: role });
    setBusy(false);
    if (error) return say('Could not add', error.message);
    setName('');
    setPhone('');
    reload();
  }

  async function toggle(c: Crew) {
    if (c.active && !(await ask(`Remove ${c.name}?`, 'They will not be able to open the Staff app.', 'Remove'))) return;
    try {
      must(await supabase.from('repair_crew').update({ active: !c.active }).eq('user_id', c.user_id));
      reload();
    } catch (e) {
      say('Could not save', errorText(e));
    }
  }

  return (
    <Screen>
      <Card>
        <Title>Add a crew member</Title>
        <Muted>
          1. They install the AK Mobifix Staff app and tap "Create an account" with their mobile number. 2. You add the same number here
          with their job. For the bench camera, create an account on that phone and add it as Bench camera phone.
        </Muted>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Imran" />
        <Field label="Mobile number they signed up with" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(Object.keys(ROLE) as Role[]).map((r) => (
            <Chip key={r} label={ROLE[r]} active={role === r} onPress={() => setRole(r)} />
          ))}
        </View>
        <Button label="Add" onPress={add} busy={busy} disabled={phone.replace(/\D/g, '').length < 10} />
      </Card>
      {(data ?? []).map((c) => (
        <Card key={c.user_id} style={{ opacity: c.active ? 1 : 0.55 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>{c.name}</Text>
              <Muted>{c.phone}</Muted>
            </View>
            <Pill text={ROLE[c.role]} tone={c.active ? 'blue' : 'gray'} />
          </View>
          <Button label={c.active ? 'Remove access' : 'Give access again'} kind="secondary" onPress={() => toggle(c)} />
        </Card>
      ))}
    </Screen>
  );
}

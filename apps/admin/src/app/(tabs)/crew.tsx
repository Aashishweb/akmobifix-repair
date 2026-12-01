import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { INK, type IconName } from '../../components/kit';
import { PressScale } from '../../components/motion';
import { Button, Card, Chip, colors, Field, Muted, Pill, Screen, Title } from '../../components/ui';
import { ask, say } from '../../lib/notify';
import { errorText, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

type Role = 'technician' | 'rider' | 'camera';
interface Crew { user_id: string; name: string; phone: string | null; email: string | null; role: Role; active: boolean }
const ROLE: Record<Role, string> = { technician: 'Technician', rider: 'Pickup and delivery', camera: 'Bench camera phone' };
const ROLE_ICON: Record<Role, IconName> = { technician: 'construct', rider: 'bicycle', camera: 'videocam' };
const GROUP: Record<Role, string> = { technician: 'Technicians', rider: 'Riders', camera: 'Bench cameras' };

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
          1. They open the AK Mobifix Staff app and tap "Continue with Google" (or create an account with their mobile number). 2. You
          add the same Gmail or number here with their job. For the bench camera, sign in on that phone and add it as Bench camera
          phone. Gmail is safer: Google has already checked it belongs to them.
        </Muted>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Imran" />
        <Field label="Gmail or mobile number they signed in with" value={phone} onChangeText={setPhone} autoCapitalize="none" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(Object.keys(ROLE) as Role[]).map((r) => (
            <Chip key={r} label={ROLE[r]} active={role === r} onPress={() => setRole(r)} />
          ))}
        </View>
        <Button label="Add" onPress={add} busy={busy} disabled={!(phone.includes('@') || phone.replace(/\D/g, '').length >= 10)} />
      </Card>
      {(['technician', 'rider', 'camera'] as Role[]).map((r) => {
        const list = (data ?? []).filter((c) => c.role === r);
        if (!list.length) return null;
        return (
          <Card key={r}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Ionicons name={ROLE_ICON[r]} size={18} color={colors.primary} />
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, flex: 1 }}>{GROUP[r]}</Text>
              <Pill text={`${list.filter((c) => c.active).length} active`} tone="gray" />
            </View>
            {list.map((c, i) => (
              <View
                key={c.user_id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: c.active ? 1 : 0.55 }}
              >
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.active ? INK : '#94A3B8', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontWeight: '900' }}>{c.name.trim().charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 15, color: colors.text }}>{c.name}</Text>
                  <Muted>{c.email || c.phone}</Muted>
                </View>
                {!c.active ? <Pill text="No access" tone="gray" /> : null}
                <PressScale
                  onPress={() => toggle(c)}
                  accessibilityRole="button"
                  style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: c.active ? '#FCA5A5' : colors.primary, backgroundColor: c.active ? '#fff' : colors.primarySoft }}
                >
                  <Text style={{ color: c.active ? colors.bad : colors.primary, fontWeight: '800', fontSize: 13 }}>{c.active ? 'Remove access' : 'Give access again'}</Text>
                </PressScale>
              </View>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}

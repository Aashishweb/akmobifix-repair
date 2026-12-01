import { router } from 'expo-router';
import { Linking, Pressable, Text } from 'react-native';

import { Button, Card, colors, Muted, Screen, Title } from '../../components/ui';
import { sessionPhone } from '../../lib/phoneLogin';
import { BUSINESS, loadCatalog } from '../../lib/repair';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';

export default function Account() {
  const { session } = useSession();
  const { data } = useLoad(loadCatalog, [], 'catalog');
  const s = data?.settings;
  return (
    <Screen>
      <Card>
        {session ? (
          <>
            <Title>{String(session.user.user_metadata?.name ?? 'My account')}</Title>
            <Muted>{sessionPhone(session.user) ? `Mobile ${sessionPhone(session.user)}` : session.user.email}</Muted>
            <Button label="Log out" kind="secondary" onPress={() => supabase.auth.signOut()} />
          </>
        ) : (
          <>
            <Title>Log in</Title>
            <Muted>Use Google or your mobile number to book and track repairs.</Muted>
            <Button label="Log in or create account" onPress={() => router.push('/login?next=/account')} />
          </>
        )}
      </Card>
      <Card>
        <Title>{BUSINESS.name}</Title>
        <Muted>Udyam registration: {s?.udyam_no || BUSINESS.udyam}</Muted>
        <Muted>GSTIN: {s?.gstin || BUSINESS.gstin || 'shown on your bill'}</Muted>
        {s?.phone || BUSINESS.phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${s?.phone || BUSINESS.phone}`)}>
            <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 8 }}>Call {s?.phone || BUSINESS.phone}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.push('/terms')}>
          <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 8 }}>Repair terms and warranty ›</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/privacy')}>
          <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 8 }}>Privacy policy ›</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}

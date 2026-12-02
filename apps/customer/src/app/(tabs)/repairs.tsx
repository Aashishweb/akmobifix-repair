import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, colors, Empty, Muted, Pill, Screen, Title } from '../../components/ui';
import { rupees, shortDate } from '../../lib/format';
import { STATUS_LABEL, type Booking } from '../../lib/repair';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

export default function MyRepairs() {
  const { session, ready } = useSession();
  const { data, refreshing, refresh } = useLoad(async () => {
    if (!session) return [];
    return must(
      await supabase
        .from('repair_bookings')
        .select('id, booking_no, model_text, status, total, created_at, invoice_no')
        .eq('customer_id', session.user.id)
        .order('created_at', { ascending: false }),
    ) as Booking[];
  }, [session?.user.id], 'my-repairs');

  if (ready && !session) {
    return (
      <Screen>
        <Card>
          <Title>Your repairs show here</Title>
          <Muted>Log in with your mobile number to see and track your repairs.</Muted>
          <Button label="Log in" onPress={() => router.push('/login?next=/repairs')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {data && data.length === 0 ? (
        <>
          <Empty text="No repairs yet." />
          <Button label="Book a repair" onPress={() => router.push('/book')} />
        </>
      ) : null}
      {(data ?? []).map((b) => (
        <Pressable key={b.id} onPress={() => router.push(`/repair/${b.id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text, flex: 1 }}>{b.model_text}</Text>
              <Pill text={STATUS_LABEL[b.status]} tone={b.status === 'cancelled' ? 'red' : b.status === 'delivered' ? 'green' : 'blue'} />
            </View>
            <Muted>
              {b.booking_no} · {shortDate(b.created_at)} · {rupees(b.total)}
            </Muted>
            {b.invoice_no ? (
              <Pressable onPress={() => router.push(`/bill/${b.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }} accessibilityRole="button">
                <Ionicons name="receipt-outline" size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '800' }}>GST bill {b.invoice_no}</Text>
              </Pressable>
            ) : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

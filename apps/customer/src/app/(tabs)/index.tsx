import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { BUSINESS, loadCatalog } from '../../lib/repair';
import { useLoad } from '../../lib/useLoad';

type IconName = ComponentProps<typeof Ionicons>['name'];

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'videocam-outline', title: 'Watch it live', text: 'See your phone being repaired on a live bench camera.' },
  { icon: 'time-outline', title: 'Same day', text: 'Pickup within 2 hours, back the same day.' },
  { icon: 'shield-checkmark-outline', title: '3 month warranty', text: 'On touch and display repairs.' },
  { icon: 'receipt-outline', title: 'GST bill', text: 'Fixed price before we start. No surprises.' },
];

const HOW: { icon: IconName; text: string }[] = [
  { icon: 'phone-portrait-outline', text: 'Pick your phone and the problem' },
  { icon: 'pricetag-outline', text: 'See the price for local, OEM or original parts' },
  { icon: 'bicycle-outline', text: 'Our rider picks it up from your door' },
  { icon: 'videocam-outline', text: 'Watch the repair live in the app' },
  { icon: 'home-outline', text: 'Get it back the same day, pay after' },
];

export default function Home() {
  const insets = useSafeAreaInsets();
  const { reset } = useBooking();
  const { data } = useLoad(loadCatalog, [], 'catalog');
  const areas = data?.areas.map((a) => a.name).join(', ');
  const whatsapp = data?.settings.whatsapp || BUSINESS.whatsapp;

  function book() {
    reset();
    router.push('/book');
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ backgroundColor: colors.primary, paddingTop: insets.top + 18, paddingHorizontal: 18, paddingBottom: 30, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
        <Text style={{ color: '#C7D6F5', fontWeight: '700', letterSpacing: 1 }}>{BUSINESS.name.toUpperCase()}</Text>
        <Text style={{ color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 6, lineHeight: 36 }}>
          Phone repair at your doorstep
        </Text>
        <Text style={{ color: '#DCE6FA', marginTop: 8, fontSize: 15 }}>
          We pick up, repair in front of your eyes on a live camera, and return it the same day.
        </Text>
        <Pressable
          onPress={book}
          style={({ pressed }) => ({ marginTop: 20, backgroundColor: colors.accent, borderRadius: 16, paddingVertical: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, opacity: pressed ? 0.85 : 1 })}
        >
          <Ionicons name="construct" size={20} color="#111827" />
          <Text style={{ color: '#111827', fontWeight: '900', fontSize: 17 }}>Book a repair</Text>
        </Pressable>
        {areas ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
            <Ionicons name="location" size={16} color="#C7D6F5" />
            <Text style={{ color: '#C7D6F5', flex: 1 }}>Now serving {areas}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {PROMISES.map((p) => (
            <View key={p.title} style={{ width: '48%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={p.icon} size={20} color={colors.primary} />
              </View>
              <Text style={{ fontWeight: '800', color: colors.text, marginTop: 10 }}>{p.title}</Text>
              <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13 }}>{p.text}</Text>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 16, backgroundColor: '#ECFDF5', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#A7F3D0', flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Ionicons name="ribbon-outline" size={30} color={colors.good} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: colors.text }}>Registered business you can trust</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
              Udyam registered{data?.settings.udyam_no ? ` (${data.settings.udyam_no})` : ''} · GST billed
              {data?.settings.gstin ? ` (${data.settings.gstin})` : ''}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 18, fontWeight: '900', color: colors.text, marginTop: 24, marginBottom: 10 }}>How it works</Text>
        <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 6 }}>
          {HOW.map((h, i) => (
            <View key={h.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '900' }}>{i + 1}</Text>
              </View>
              <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>{h.text}</Text>
              <Ionicons name={h.icon} size={20} color={colors.muted} />
            </View>
          ))}
        </View>

        <View style={{ marginTop: 16, backgroundColor: '#FFF7E6', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#FCD9A0' }}>
          <Text style={{ fontWeight: '800', color: colors.text }}>Good to know</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13 }}>
            Older displays can get lines when opened. We are not responsible for display lines. Warranty covers touch and
            function, not new physical or water damage.
          </Text>
          <Pressable onPress={() => router.push('/terms')}>
            <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 8 }}>Read the repair terms ›</Text>
          </Pressable>
        </View>

        {whatsapp ? (
          <Pressable
            onPress={() => Linking.openURL(`https://wa.me/${whatsapp}`)}
            style={{ marginTop: 16, backgroundColor: '#16A34A', borderRadius: 14, paddingVertical: 13, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
          >
            <Ionicons name="logo-whatsapp" size={20} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800' }}>Questions? Chat on WhatsApp</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

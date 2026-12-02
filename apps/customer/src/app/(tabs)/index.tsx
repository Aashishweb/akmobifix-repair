import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeIn, Float, PressScale, PulseDot } from '../../components/motion';
import { colors } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { BUSINESS, loadCatalog } from '../../lib/repair';
import { useLoad } from '../../lib/useLoad';

type IconName = ComponentProps<typeof Ionicons>['name'];

const INK = '#07142F';
const NIGHT = '#0B1E4A';

const PROMISES: { icon: IconName; title: string; text: string; tint: string }[] = [
  { icon: 'videocam', title: 'Watch it live', text: 'A camera on our bench shows your phone being fixed, start to finish.', tint: '#FDE68A' },
  { icon: 'flash', title: 'Back the same day', text: 'Pickup within 2 hours. Most repairs return by evening.', tint: '#BFDBFE' },
  { icon: 'shield-checkmark', title: '3 month warranty', text: 'On touch and display work, with a GST bill.', tint: '#BBF7D0' },
  { icon: 'lock-closed', title: 'Sealed handover', text: 'Your phone is photographed and sealed with a code at your door.', tint: '#FBCFE8' },
];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'phone-portrait', title: 'Pick phone & problem', text: 'Or let the app find the fault.' },
  { icon: 'pricetags', title: 'See the price', text: 'Local, OEM or original parts.' },
  { icon: 'bicycle', title: 'We pick it up', text: 'Rider at your door in 2 hours.' },
  { icon: 'videocam', title: 'Watch the repair', text: 'Live, right in the app.' },
  { icon: 'home', title: 'Back home, pay after', text: 'UPI, card or cash.' },
];

const BRANDS = ['Samsung', 'Apple', 'Redmi', 'Vivo', 'Oppo', 'Realme', 'OnePlus', 'Poco', 'Motorola', 'iQOO', 'Nothing', 'Pixel'];

function Wrap({ children, wide }: { children: ReactNode; wide: boolean }) {
  return <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: wide ? 32 : 18 }}>{children}</View>;
}

/** The "live bench" phone in the hero: a little picture of what the customer will see. */
function LivePhone() {
  return (
    <Float style={{ alignSelf: 'center' }}>
      <View style={{ width: 230, height: 420, borderRadius: 38, backgroundColor: '#0F172A', padding: 10, borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 30, shadowOffset: { width: 0, height: 18 } }}>
        <View style={{ flex: 1, borderRadius: 30, overflow: 'hidden', backgroundColor: '#111827' }}>
          <View style={{ flex: 1.35, backgroundColor: '#1F2937', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 }}>
              <PulseDot />
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11, letterSpacing: 1 }}>LIVE</Text>
            </View>
            <View style={{ width: 86, height: 150, borderRadius: 14, borderWidth: 3, borderColor: '#64748B', backgroundColor: '#0B1220', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="hardware-chip-outline" size={34} color="#94A3B8" />
            </View>
            <Ionicons name="hand-left" size={34} color="#FBBF24" style={{ position: 'absolute', left: 26, bottom: 26, transform: [{ rotate: '35deg' }] }} />
            <Ionicons name="construct" size={26} color="#E5E7EB" style={{ position: 'absolute', right: 30, top: 70 }} />
          </View>
          <View style={{ flex: 1, backgroundColor: '#F8FAFC', padding: 12, gap: 8 }}>
            <Text style={{ fontWeight: '900', color: INK, fontSize: 13 }}>Galaxy A34 · Screen</Text>
            {['Picked up', 'On the bench', 'Ready'].map((s, i) => (
              <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: i < 2 ? '#16A34A' : '#E2E8F0', alignItems: 'center', justifyContent: 'center' }}>
                  {i < 2 ? <Ionicons name="checkmark" size={11} color="#fff" /> : null}
                </View>
                <Text style={{ fontSize: 12, color: i < 2 ? INK : '#94A3B8', fontWeight: i === 1 ? '800' : '500' }}>{s}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Float>
  );
}

function Tag({ icon, text, style }: { icon: IconName; text: string; style?: object }) {
  return (
    <View style={[{ position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }, style]}>
      <Ionicons name={icon} size={16} color={colors.primary} />
      <Text style={{ fontWeight: '800', color: INK, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { reset } = useBooking();
  const { data } = useLoad(loadCatalog, [], 'catalog');
  const areas = data?.areas.map((a) => a.name) ?? ['Indirapuram', 'Vaishali', 'Ramnagar Extension'];
  const whatsapp = data?.settings.whatsapp || BUSINESS.whatsapp;
  const fee = Number(data?.settings.visit_fee ?? 99);
  const freePickup = data ? data.settings.free_pickup : false;

  function book() {
    reset();
    router.push('/book');
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#F5F7FB' }} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Hero */}
      <View style={{ backgroundColor: INK, paddingTop: insets.top + (wide ? 28 : 18), paddingBottom: wide ? 64 : 34, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: NIGHT, right: -160, top: -180 }} />
        <View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(59,130,246,0.10)', left: -90, bottom: -120 }} />
        <Wrap wide={wide}>
          <FadeIn>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="build" size={18} color={INK} />
                </View>
                <Text style={{ color: '#fff', fontWeight: '900', fontSize: 17, letterSpacing: 0.3 }}>AK Mobifix</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <PulseDot color="#22C55E" size={7} />
                <Text style={{ color: '#CBD5E1', fontSize: 12, fontWeight: '700' }}>Taking bookings now</Text>
              </View>
            </View>
          </FadeIn>

          <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', gap: wide ? 48 : 26, marginTop: wide ? 48 : 26 }}>
            <View style={{ flex: wide ? 1.15 : undefined }}>
              <FadeIn delay={80}>
                <Text style={{ color: colors.accent, fontWeight: '800', letterSpacing: 2, fontSize: 12 }}>DOORSTEP PHONE REPAIR · GHAZIABAD</Text>
                <Text style={{ color: '#fff', fontSize: wide ? 54 : 36, fontWeight: '900', lineHeight: wide ? 60 : 42, marginTop: 12, letterSpacing: -1 }}>
                  Don't hand over your phone blindly.{'\n'}
                  <Text style={{ color: colors.accent }}>Watch it get fixed.</Text>
                </Text>
                <Text style={{ color: '#AEBBD3', marginTop: 14, fontSize: wide ? 18 : 16, lineHeight: wide ? 27 : 24, maxWidth: 520 }}>
                  We pick your phone up from your door, repair it on a live camera you can watch in the app, and bring it back the same day.
                </Text>
              </FadeIn>
              <FadeIn delay={180}>
                <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12, marginTop: 26 }}>
                  <PressScale
                    onPress={book}
                    style={{ backgroundColor: colors.accent, borderRadius: 18, paddingVertical: 18, paddingHorizontal: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, shadowColor: colors.accent, shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } }}
                  >
                    <Text style={{ color: INK, fontWeight: '900', fontSize: 18 }}>Check price & book</Text>
                    <Ionicons name="arrow-forward" size={20} color={INK} />
                  </PressScale>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, justifyContent: wide ? 'flex-start' : 'center' }}>
                    <Ionicons name="pricetag" size={15} color="#94A3B8" />
                    {freePickup ? (
                      <Text style={{ color: '#94A3B8', fontSize: 14 }}>
                        Pickup and drop <Text style={{ textDecorationLine: 'line-through' }}>₹{fee}</Text> <Text style={{ color: '#4ADE80', fontWeight: '900' }}>FREE</Text> (offer). Pay for the repair after.
                      </Text>
                    ) : (
                      <Text style={{ color: '#94A3B8', fontSize: 14 }}>Visit fee only ₹{fee}. Pay for the repair after.</Text>
                    )}
                  </View>
                </View>
              </FadeIn>
              <FadeIn delay={260}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 24 }}>
                  {areas.map((a) => (
                    <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 }}>
                      <Ionicons name="location" size={13} color={colors.accent} />
                      <Text style={{ color: '#E2E8F0', fontSize: 13, fontWeight: '600' }}>{a}</Text>
                    </View>
                  ))}
                </View>
              </FadeIn>
            </View>

            <FadeIn delay={220} from={30} style={{ flex: wide ? 0.85 : undefined, alignItems: 'center', paddingVertical: 10 }}>
              <View style={{ width: 320, alignItems: 'center' }}>
                <LivePhone />
                <Tag icon="time" text="Pickup in 2 hrs" style={{ left: -6, top: 70 }} />
                <Tag icon="shield-checkmark" text="3 month warranty" style={{ right: -10, bottom: 90 }} />
              </View>
            </FadeIn>
          </View>
        </Wrap>
      </View>

      {/* Brand strip */}
      <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E8ECF3', paddingVertical: 14 }}>
        <Wrap wide={wide}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: wide ? 28 : 16, rowGap: 6 }}>
            <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>WE FIX</Text>
            {BRANDS.map((b) => (
              <Text key={b} style={{ color: '#475569', fontWeight: '800', fontSize: wide ? 16 : 14 }}>{b}</Text>
            ))}
          </View>
        </Wrap>
      </View>

      <Wrap wide={wide}>
        {/* Promises */}
        <FadeIn delay={300}>
          <Text style={{ fontSize: wide ? 32 : 24, fontWeight: '900', color: INK, marginTop: wide ? 56 : 30, letterSpacing: -0.5 }}>Why people trust us with their phone</Text>
        </FadeIn>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 18 }}>
          {PROMISES.map((p, i) => (
            <FadeIn key={p.title} delay={340 + i * 70} style={{ flexBasis: wide ? '23%' : '46%', flexGrow: 1 }}>
              <View style={{ backgroundColor: '#fff', borderRadius: 22, padding: 18, minHeight: wide ? 190 : 170, borderWidth: 1, borderColor: '#E8ECF3', shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
                <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: p.tint, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={p.icon} size={22} color={INK} />
                </View>
                <Text style={{ fontWeight: '900', color: INK, marginTop: 14, fontSize: 16 }}>{p.title}</Text>
                <Text style={{ color: '#64748B', marginTop: 5, fontSize: 13, lineHeight: 19 }}>{p.text}</Text>
              </View>
            </FadeIn>
          ))}
        </View>

        {/* How it works */}
        <View style={{ marginTop: wide ? 56 : 32, backgroundColor: INK, borderRadius: 28, padding: wide ? 34 : 20, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 300, height: 300, borderRadius: 150, backgroundColor: NIGHT, right: -80, top: -120 }} />
          <Text style={{ color: colors.accent, fontWeight: '800', letterSpacing: 2, fontSize: 12 }}>HOW IT WORKS</Text>
          <Text style={{ color: '#fff', fontSize: wide ? 28 : 22, fontWeight: '900', marginTop: 8 }}>Five easy steps, zero running around</Text>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 12 : 4, marginTop: 22 }}>
            {STEPS.map((s, i) => (
              <View key={s.title} style={{ flex: wide ? 1 : undefined, flexDirection: wide ? 'column' : 'row', gap: 12, alignItems: wide ? 'flex-start' : 'center', paddingVertical: wide ? 0 : 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={s.icon} size={20} color={colors.accent} />
                  </View>
                  {wide && i < STEPS.length - 1 ? <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.15)', width: 80 }} /> : null}
                </View>
                <View style={{ flex: wide ? undefined : 1 }}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{i + 1}. {s.title}</Text>
                  <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>{s.text}</Text>
                </View>
              </View>
            ))}
          </View>
          <PressScale onPress={book} style={{ marginTop: 24, alignSelf: wide ? 'flex-start' : 'stretch', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 15, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: INK, fontWeight: '900', fontSize: 16 }}>Start now. It takes 1 minute</Text>
            <Ionicons name="arrow-forward" size={18} color={INK} />
          </PressScale>
        </View>

        {/* Trust + terms */}
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, marginTop: 20 }}>
          <View style={{ flex: 1, backgroundColor: '#ECFDF5', borderRadius: 22, padding: 18, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="ribbon" size={24} color={colors.good} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '900', color: INK, fontSize: 15 }}>Registered business</Text>
              <Text style={{ color: '#475569', fontSize: 13, marginTop: 3 }}>
                Udyam registered{data?.settings.udyam_no ? ` (${data.settings.udyam_no})` : ''} · GST bill on every repair
                {data?.settings.gstin ? ` (${data.settings.gstin})` : ''}
              </Text>
            </View>
          </View>
          <View style={{ flex: 1, backgroundColor: '#FFFBEB', borderRadius: 22, padding: 18 }}>
            <Text style={{ fontWeight: '900', color: INK, fontSize: 15 }}>Good to know</Text>
            <Text style={{ color: '#475569', fontSize: 13, marginTop: 3, lineHeight: 19 }}>
              Older displays can get lines when opened, and we are not responsible for that. Warranty covers touch and function, not new physical or water damage.
            </Text>
            <Pressable onPress={() => router.push('/terms')}>
              <Text style={{ color: colors.primary, fontWeight: '800', marginTop: 8 }}>Read the repair terms ›</Text>
            </Pressable>
          </View>
        </View>

        {whatsapp ? (
          <PressScale
            onPress={() => Linking.openURL(`https://wa.me/${whatsapp}`)}
            style={{ marginTop: 20, backgroundColor: '#16A34A', borderRadius: 18, paddingVertical: 15, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
          >
            <Ionicons name="logo-whatsapp" size={20} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Questions? Chat on WhatsApp</Text>
          </PressScale>
        ) : null}
      </Wrap>
    </ScrollView>
  );
}

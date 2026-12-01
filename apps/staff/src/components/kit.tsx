import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressScale } from './motion';
import { colors, styles } from './ui';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** The deep navy used for headers and hero panels, same as the customer app. */
export const INK = '#07142F';
export const NIGHT = '#0B1E4A';

/** A big round icon with a label under it: Call, WhatsApp, Map. */
export function IconAction({
  icon,
  label,
  onPress,
  tint = colors.primary,
  bg = colors.primarySoft,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tint?: string;
  bg?: string;
}) {
  return (
    <PressScale onPress={onPress} style={{ alignItems: 'center', gap: 6, minWidth: 72 }} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={23} color={tint} />
      </View>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </PressScale>
  );
}

/** A small pill button with an icon, for quick actions on a job card. */
export function MiniAction({ icon, label, onPress, tint = colors.primary }: { icon: IconName; label: string; onPress: () => void; tint?: string }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}
    >
      <Ionicons name={icon} size={15} color={tint} />
      <Text style={{ color: tint, fontWeight: '800', fontSize: 13 }}>{label}</Text>
    </PressScale>
  );
}

/** A heading for a group of cards, with a count badge. */
export function SectionHead({ title, count, icon }: { title: string; count?: number; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 10 }}>
      {icon ? <Ionicons name={icon} size={17} color={colors.muted} /> : null}
      <Text style={{ fontSize: 16, fontWeight: '900', color: colors.text, letterSpacing: -0.2 }}>{title}</Text>
      {count ? (
        <View style={{ backgroundColor: colors.text, borderRadius: 999, minWidth: 22, paddingHorizontal: 7, paddingVertical: 2, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A friendly empty state: an icon and one line. */
export function EmptyState({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', marginBottom: 6 }}>
      <Ionicons name={icon} size={20} color="#94A3B8" />
      <Text style={{ color: colors.muted, flex: 1 }}>{text}</Text>
    </View>
  );
}

/** Progress through the stages of a repair, as icons joined by a line. */
export function Stepper({ steps, current }: { steps: { label: string; icon: IconName }[]; current: number }) {
  return (
    <View style={{ flexDirection: 'row', marginTop: 14 }}>
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        const bg = done ? colors.good : now ? colors.accent : '#fff';
        const fg = done || now ? (now ? INK : '#fff') : '#94A3B8';
        return (
          <View key={s.label} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 3, backgroundColor: i === 0 ? 'transparent' : i <= current ? colors.good : colors.border }} />
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: bg,
                  borderWidth: done || now ? 0 : 2,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={done ? 'checkmark' : s.icon} size={17} color={fg} />
              </View>
              <View style={{ flex: 1, height: 3, backgroundColor: i === steps.length - 1 ? 'transparent' : i < current ? colors.good : colors.border }} />
            </View>
            <Text
              numberOfLines={1}
              style={{ marginTop: 6, fontSize: 11, fontWeight: now ? '900' : '700', color: now ? colors.text : done ? colors.good : '#94A3B8' }}
            >
              {s.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Four big boxes for the customer's 4-digit pickup or delivery code. */
export function CodeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ alignSelf: 'flex-start' }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[0, 1, 2, 3].map((i) => {
            const active = focus && (value.length === i || (i === 3 && value.length === 4));
            return (
              <View
                key={i}
                style={{
                  width: 54,
                  height: 62,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: active ? colors.primary : value[i] ? '#94A3B8' : colors.border,
                  backgroundColor: '#fff',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 28, fontWeight: '900', color: colors.text }}>{value[i] ?? ''}</Text>
              </View>
            );
          })}
        </View>
        <TextInput
          value={value}
          onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          autoComplete="one-time-code"
          accessibilityLabel={label}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.01, fontSize: 16, color: 'transparent' }}
        />
      </View>
    </View>
  );
}

/** A card with a coloured top label, for the one thing the crew member should do now. */
export function NextStep({
  title,
  children,
  tone = 'accent',
  label = 'YOUR NEXT STEP',
  style,
}: {
  title: string;
  children?: ReactNode;
  tone?: 'accent' | 'good' | 'calm';
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = { accent: colors.accent, good: colors.good, calm: '#94A3B8' }[tone];
  return (
    <View
      style={[
        {
          backgroundColor: '#fff',
          borderRadius: 22,
          borderWidth: 2,
          borderColor: c,
          padding: 18,
          marginBottom: 12,
          shadowColor: tone === 'accent' ? colors.accent : '#0F172A',
          shadowOpacity: tone === 'accent' ? 0.18 : 0.05,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
        <Text style={{ color: tone === 'accent' ? '#B45309' : c, fontWeight: '900', fontSize: 12, letterSpacing: 1 }}>{label}</Text>
      </View>
      <Text style={{ fontSize: 21, fontWeight: '900', color: colors.text, letterSpacing: -0.3, marginBottom: 6 }}>{title}</Text>
      {children}
    </View>
  );
}

/** Numbered how-to lines inside a next-step card. */
export function HowTo({ lines }: { lines: string[] }) {
  return (
    <View style={{ gap: 8, marginVertical: 6 }}>
      {lines.map((l, i) => (
        <View key={l} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
            <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 12 }}>{i + 1}</Text>
          </View>
          <Text style={{ flex: 1, color: colors.text, lineHeight: 21 }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Header back arrow that still works when the page was opened straight from a link
 * (no history to go back to): it then goes to the home screen.
 */
export function homeBack() {
  if (router.canGoBack()) return undefined;
  return () => (
    <Pressable onPress={() => router.replace('/')} accessibilityLabel="Back to home" hitSlop={10} style={{ paddingHorizontal: 12 }}>
      <Ionicons name="arrow-back" size={22} color="#fff" />
    </Pressable>
  );
}

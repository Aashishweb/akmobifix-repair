import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

export const colors = {
  primary: '#0F3D91',
  primarySoft: '#E8EEFA',
  accent: '#F59E0B',
  bg: '#F4F6FA',
  card: '#FFFFFF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  good: '#15803D',
  bad: '#B91C1C',
};

export function Screen({
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Pull down to refresh. */
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.screenContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  busy?: boolean;
  disabled?: boolean;
}) {
  const bg = kind === 'primary' ? colors.primary : kind === 'danger' ? colors.bad : colors.primarySoft;
  const fg = kind === 'secondary' ? colors.primary : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: pressed || disabled ? 0.6 : 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={styles.input} {...props} />
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
      <Text style={{ color: active ? '#fff' : colors.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.statValue, tone && { color: tone === 'good' ? colors.good : colors.bad }]}>{value}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
}

export function Loading() {
  return (
    <View style={{ padding: 32 }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={[styles.muted, { textAlign: 'center', padding: 24 }]}>{text}</Text>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: 16, paddingBottom: 48, width: '100%', maxWidth: 980, alignSelf: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  muted: { color: colors.muted, fontSize: 13 },
  label: { color: colors.muted, fontSize: 13, marginBottom: 4, fontWeight: '600' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  button: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', marginVertical: 4 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 4 },
  listItem: { backgroundColor: colors.card, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
});

/** "Step 2 of 5" with a progress bar, at the top of each booking screen. */
export function StepHeader({ step, total, title, hint }: { step: number; total: number; title: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, letterSpacing: 0.5 }}>
        STEP {step} OF {total}
      </Text>
      <View style={{ height: 5, backgroundColor: colors.border, borderRadius: 3, marginTop: 6, overflow: 'hidden' }}>
        <View style={{ width: `${(step / total) * 100}%`, height: 5, backgroundColor: colors.accent }} />
      </View>
      <Text style={{ fontSize: 22, fontWeight: '900', color: colors.text, marginTop: 12 }}>{title}</Text>
      {hint ? <Text style={{ color: colors.muted, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}

/** Sticky bar at the bottom of a booking screen: an optional amount and the main button. */
export function BottomBar({
  label,
  onPress,
  disabled,
  busy,
  amountLabel,
  amount,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  amountLabel?: string;
  amount?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingBottom: 20, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
      {amount ? (
        <View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{amountLabel ?? 'Estimate'}</Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text }}>{amount}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Button label={label} onPress={onPress} disabled={disabled} busy={busy} />
      </View>
    </View>
  );
}

/** A small tick box row. */
export function Check({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: checked ? colors.primary : '#9CA3AF',
          backgroundColor: checked ? colors.primary : '#fff',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ text, tone = 'blue' }: { text: string; tone?: 'blue' | 'green' | 'amber' | 'red' | 'gray' }) {
  const t = {
    blue: ['#E8EEFA', colors.primary],
    green: ['#DCFCE7', colors.good],
    amber: ['#FEF3C7', '#92400E'],
    red: ['#FEE2E2', colors.bad],
    gray: ['#F3F4F6', colors.muted],
  }[tone];
  return (
    <View style={{ backgroundColor: t[0], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: t[1], fontWeight: '800', fontSize: 12 }}>{text}</Text>
    </View>
  );
}

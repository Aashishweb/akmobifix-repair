import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/tabs';
import type { ComponentProps } from 'react';
import { Pressable, Text, useWindowDimensions, View, type ColorValue } from 'react-native';

import { ask } from '../../components/dialog';
import { INK, type IconName } from '../../components/kit';
import { colors } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { sessionPhone } from '../../lib/phoneLogin';
import { supabase } from '../../lib/supabase';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Screens wider than this get a sidebar instead of bottom tabs. */
const WIDE = 900;

const ICONS: Record<string, [IconName, IconName]> = {
  index: ['file-tray-full', 'file-tray-full-outline'],
  prices: ['pricetags', 'pricetags-outline'],
  crew: ['people', 'people-outline'],
  settings: ['settings', 'settings-outline'],
};

function icon(name: string) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={ICONS[name][focused ? 0 : 1]} color={color as string} size={size} />
  );
}

/** The laptop sidebar: logo, the four sections, and who is signed in. */
function SideBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const { admin, session } = useAuth();
  const who = sessionPhone(session?.user) || session?.user.email || '';
  return (
    <View style={{ width: 236, backgroundColor: INK, paddingTop: 22, paddingHorizontal: 14, paddingBottom: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: 28 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="build" size={18} color={INK} />
        </View>
        <View>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>AK Mobifix</Text>
          <Text style={{ color: '#94A3B8', fontWeight: '700', fontSize: 12 }}>Repair admin</Text>
        </View>
      </View>
      {state.routes.map((r, i) => {
        const focused = state.index === i;
        const label = descriptors[r.key].options.title ?? r.name;
        return (
          <Pressable
            key={r.key}
            accessibilityRole="link"
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigateToTab(r.key);
            }}
            style={(st) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 12,
              paddingVertical: 11,
              borderRadius: 12,
              marginBottom: 4,
              backgroundColor: focused ? 'rgba(255,255,255,0.10)' : (st as { hovered?: boolean }).hovered ? 'rgba(255,255,255,0.05)' : 'transparent',
            })}
          >
            <View style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: focused ? colors.accent : 'transparent' }} />
            <Ionicons name={ICONS[r.name]?.[focused ? 0 : 1] ?? 'ellipse'} size={19} color={focused ? colors.accent : '#94A3B8'} />
            <Text style={{ color: focused ? '#fff' : '#CBD5E1', fontWeight: focused ? '900' : '700', fontSize: 15 }}>{label}</Text>
          </Pressable>
        );
      })}
      <View style={{ flex: 1 }} />
      <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 14, paddingHorizontal: 6 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '800' }}>{admin?.name ?? 'Admin'}</Text>
        <Text numberOfLines={1} style={{ color: '#94A3B8', fontSize: 12, marginTop: 2 }}>
          {admin?.role === 'owner' ? 'Owner' : 'Manager'} · {who}
        </Text>
        <Pressable
          onPress={async () => {
            if (await ask('Sign out?', 'You will need to log in again.', 'Sign out', 'Stay')) supabase.auth.signOut();
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}
        >
          <Ionicons name="log-out-outline" size={16} color="#FCA5A5" />
          <Text style={{ color: '#FCA5A5', fontWeight: '800', fontSize: 13 }}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  return (
    <Tabs
      tabBar={wide ? (props) => <SideBar {...props} /> : undefined}
      screenOptions={{
        tabBarPosition: wide ? 'left' : 'bottom',
        headerStyle: wide ? { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border } : { backgroundColor: INK },
        headerTintColor: wide ? INK : '#fff',
        headerTitleStyle: { fontWeight: '900', fontSize: wide ? 22 : 18 },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: '#94A3B8',
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarStyle: { borderTopColor: colors.border },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Bookings', tabBarIcon: icon('index') }} />
      <Tabs.Screen name="prices" options={{ title: 'Prices', tabBarIcon: icon('prices') }} />
      <Tabs.Screen name="crew" options={{ title: 'Crew', tabBarIcon: icon('crew') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}

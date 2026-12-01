import { Pressable, Text, View } from 'react-native';

import { signInWithGoogle, useGoogleEnabled } from '../lib/google';

/** "Continue with Google", shown only once Google sign-in is switched on. */
export function GoogleButton({ returnTo }: { returnTo?: string }) {
  const on = useGoogleEnabled();
  if (!on) return null;
  return (
    <View>
      <Pressable
        onPress={() => signInWithGoogle(returnTo)}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingVertical: 13,
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: '#D5DCE8',
          backgroundColor: '#fff',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ fontSize: 18, fontWeight: '900', color: '#4285F4' }}>G</Text>
        <Text style={{ fontSize: 16, fontWeight: '800', color: '#07142F' }}>Continue with Google</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: '#E2E8F0' }} />
        <Text style={{ color: '#64748B', fontSize: 13 }}>or use your mobile number</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: '#E2E8F0' }} />
      </View>
    </View>
  );
}

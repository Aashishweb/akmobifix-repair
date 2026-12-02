import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '../components/dialog';
import { useGoogleReturn } from '../lib/google';
import { colors, Muted, Title } from '../components/ui';
import { BookingProvider } from '../lib/booking';
import { isConfigured } from '../lib/supabase';

export default function RootLayout() {
  useGoogleReturn();
  if (!isConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Title>Setup needed</Title>
        <Muted>Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to the .env file, then restart.</Muted>
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <BookingProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: '#07142F' },
            headerTintColor: '#fff',
            headerTitleStyle: { fontWeight: '800' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="book/index" options={{ title: 'Book a repair' }} />
          <Stack.Screen name="book/brand/[id]" options={{ title: 'Choose your model' }} />
          <Stack.Screen name="book/problems" options={{ title: "What's wrong?" }} />
          <Stack.Screen name="book/diagnose" options={{ title: 'Find the problem' }} />
          <Stack.Screen name="book/details" options={{ title: 'Phone details' }} />
          <Stack.Screen name="book/quality" options={{ title: 'Part quality and price' }} />
          <Stack.Screen name="book/address" options={{ title: 'Pickup' }} />
          <Stack.Screen name="repair/[id]" options={{ title: 'Your repair' }} />
          <Stack.Screen name="bill/[id]" options={{ title: 'GST bill' }} />
          <Stack.Screen name="login" options={{ title: 'Log in', presentation: 'modal' }} />
          <Stack.Screen name="terms" options={{ title: 'Repair terms' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        </Stack>
        <DialogHost />
      </BookingProvider>
    </SafeAreaProvider>
  );
}

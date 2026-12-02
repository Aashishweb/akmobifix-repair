import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '../components/dialog';
import { useGoogleReturn } from '../lib/google';
import { Gate } from '../components/Gate';
import { INK } from '../components/kit';
import { colors } from '../components/ui';
import { AuthProvider } from '../lib/auth';

export default function RootLayout() {
  useGoogleReturn();
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Gate>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: INK },
              headerTintColor: '#fff',
              headerTitleStyle: { fontWeight: '800' },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
            <Stack.Screen name="bill/[id]" options={{ title: 'GST bill' }} />
          </Stack>
        </Gate>
        <DialogHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

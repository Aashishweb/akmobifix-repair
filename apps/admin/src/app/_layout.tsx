import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '../components/dialog';
import { useGoogleReturn } from '../lib/google';
import { Gate } from '../components/Gate';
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
              headerStyle: { backgroundColor: colors.primary },
              headerTintColor: '#fff',
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
          </Stack>
        </Gate>
        <DialogHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

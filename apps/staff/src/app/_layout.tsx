import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '../components/dialog';
import { useGoogleReturn } from '../lib/google';
import { Gate } from '../components/Gate';
import { colors } from '../components/ui';
import { CrewProvider } from '../lib/crew';

export default function RootLayout() {
  useGoogleReturn();
  return (
    <SafeAreaProvider>
      <CrewProvider>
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
            <Stack.Screen name="index" options={{ title: 'AK Mobifix Staff' }} />
            <Stack.Screen name="job/[id]" options={{ title: 'Job' }} />
            <Stack.Screen name="camera/[id]" options={{ headerShown: false }} />
          </Stack>
        </Gate>
        <DialogHost />
      </CrewProvider>
    </SafeAreaProvider>
  );
}

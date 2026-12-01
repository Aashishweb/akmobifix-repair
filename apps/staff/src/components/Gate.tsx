import { useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from './GoogleButton';
import { useCrew } from '../lib/crew';
import { phoneEmail, sessionPhone, signUp, tenDigits } from '../lib/phoneLogin';
import { isConfigured, supabase } from '../lib/supabase';
import { Button, Card, colors, Field, Loading, Muted, Title } from './ui';
import { alert } from './dialog';

/** Shows the login screen until an active crew member is signed in. */
export function Gate({ children }: { children: ReactNode }) {
  const { loading, session, crew, reload } = useCrew();

  if (!isConfigured) {
    return (
      <Centered>
        <Title>Setup needed</Title>
        <Muted>Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to the .env file, then restart.</Muted>
      </Centered>
    );
  }
  if (loading) return <Centered><Loading /></Centered>;
  if (!session) return <Login />;
  if (!crew) {
    return (
      <Centered>
        <Title>Waiting for the owner</Title>
        <Muted>
          Your account is ready. Ask the owner to add{' '}
          {sessionPhone(session.user) ? `mobile number ${sessionPhone(session.user)}` : session.user.email} as technician, rider or
          bench camera in the Admin app, then tap Check again.
        </Muted>
        <View style={{ height: 16 }} />
        <Button label="Check again" onPress={reload} />
        <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
      </Centered>
    );
  }
  return <>{children}</>;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24 }}>
      <Card>{children}</Card>
    </SafeAreaView>
  );
}

function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const digits = tenDigits(phone);
  const signup = mode === 'signup';

  async function submit() {
    if (!/^[6-9]\d{9}$/.test(digits)) return alert('Enter your 10-digit mobile number');
    if (password.length < 6) return alert('Password must be at least 6 characters');
    if (signup && !name.trim()) return alert('Enter your name');
    setBusy(true);
    if (signup) {
      const problem = await signUp(digits, password, name.trim());
      if (problem) {
        setBusy(false);
        return alert('Could not create account', problem);
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: phoneEmail(digits), password });
    setBusy(false);
    if (error) alert('Could not log in', /invalid/i.test(error.message) ? 'Mobile number or password is wrong.' : error.message);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.primary, justifyContent: 'center', padding: 24 }}>
      <View style={{ alignItems: 'center', marginBottom: 24 }}>
        <Image source={require('../../assets/icon.png')} style={{ width: 72, height: 72, borderRadius: 16 }} />
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 12 }}>AK Mobifix Staff</Text>
        <Text style={{ color: '#C7D6F5', marginTop: 4 }}>Technician · Pickup and delivery · Bench camera</Text>
      </View>
      <Card>
        <GoogleButton />
        {signup && <Field label="Your name" value={name} onChangeText={setName} />}
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={14} />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <Button label={signup ? 'Create account' : 'Log in'} onPress={submit} busy={busy} />
        <Button label={signup ? 'I already have an account' : 'New here? Create an account'} kind="secondary" onPress={() => setMode(signup ? 'login' : 'signup')} />
      </Card>
    </SafeAreaView>
  );
}

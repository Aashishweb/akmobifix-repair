import { useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from './GoogleButton';
import { useAuth } from '../lib/auth';
import { say } from '../lib/notify';
import { phoneEmail, signUp, tenDigits } from '../lib/phoneLogin';
import { errorText, isConfigured, supabase } from '../lib/supabase';
import { Button, Card, colors, Field, Loading, Muted, Title } from './ui';

/** Shows the login screen until an admin is signed in. */
export function Gate({ children }: { children: ReactNode }) {
  const { loading, session, admin } = useAuth();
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
  if (!admin) {
    return (
      <Centered>
        <Title>No access</Title>
        <Muted>
          {session.user.email?.endsWith('@customers.akmobifix.in') ? 'This account' : session.user.email} is not an admin of AK Mobifix
          Repair yet. Ask the owner to add you.
        </Muted>
        <View style={{ height: 16 }} />
        <Button label="Sign out" kind="secondary" onPress={() => supabase.auth.signOut()} />
      </Centered>
    );
  }
  return <>{children}</>;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 440 }}>
        <Card>{children}</Card>
      </View>
    </SafeAreaView>
  );
}

function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  // Log in with a mobile number (same account style as the other apps) or an email.
  const login = email.includes('@') ? email.trim() : phoneEmail(tenDigits(email));
  async function signIn() {
    setBusy(true);
    if (signup) {
      const problem = await signUp(tenDigits(email), password, name.trim());
      if (problem) {
        setBusy(false);
        return say('Could not create account', problem);
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: login, password });
    setBusy(false);
    if (error) say('Could not sign in', errorText(error));
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.primary, justifyContent: 'center', padding: 24, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 440 }}>
        <View style={{ alignItems: 'center', marginBottom: 24 }}>
          <Image source={require('../../assets/icon.png')} style={{ width: 72, height: 72, borderRadius: 16 }} />
          <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 12 }}>AK Mobifix Admin</Text>
          <Text style={{ color: '#C7D6F5', marginTop: 4 }}>Repair bookings, prices and crew</Text>
        </View>
        <Card>
          <GoogleButton />
          {signup ? <Field label="Your name" value={name} onChangeText={setName} /> : null}
          <Field label={signup ? 'Mobile number' : 'Mobile number or email'} value={email} onChangeText={setEmail} autoCapitalize="none" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={signIn} />
          <Button label={signup ? 'Create account' : 'Sign in'} onPress={signIn} busy={busy} disabled={!email || password.length < 6 || (signup && !name.trim())} />
          <Button label={signup ? 'I already have an account' : 'First time? Create an account'} kind="secondary" onPress={() => setMode(signup ? 'login' : 'signup')} />
        </Card>
      </View>
    </SafeAreaView>
  );
}

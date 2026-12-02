import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from './GoogleButton';
import { useAuth } from '../lib/auth';
import { say } from '../lib/notify';
import { phoneEmail, sessionPhone, signUp, tenDigits } from '../lib/phoneLogin';
import { errorText, isConfigured, supabase } from '../lib/supabase';
import { actingHere, signOutHere } from '../lib/who';
import { Button, Card, colors, Field, Loading, Muted, Title } from './ui';

/** Shows the login screen until an admin is signed in. */
export function Gate({ children }: { children: ReactNode }) {
  const { loading, session, admin, notice } = useAuth();
  const uid = session?.user.id ?? null;
  const open = isConfigured && !loading && !!session && !!admin && notice?.kind !== 'switched';
  // Whose screens are open. The app stays mounted (just hidden) while the login or
  // a notice shows, so the page and anything typed on it are never lost.
  const [shownFor, setShownFor] = useState<string | null>(null);
  useEffect(() => {
    if (!open || shownFor === uid) return;
    if (shownFor) router.replace('/'); // a different person: start from home
    setShownFor(uid);
  }, [open, uid, shownFor]);
  return (
    <>
      {open || shownFor ? <View style={{ flex: 1, display: open ? 'flex' : 'none' }}>{children}</View> : null}
      <GateScreen />
    </>
  );
}

/** The login, waiting and notice screens (nothing when the app is open). */
function GateScreen() {
  const { loading, session, admin, notice, clearNotice } = useAuth();
  const [goHome, setGoHome] = useState(false);

  // After switching person, start from the bookings list, not the last person's page.
  useEffect(() => {
    if (!goHome) return;
    setGoHome(false);
    const t = setTimeout(() => router.replace('/'), 0);
    return () => clearTimeout(t);
  }, [goHome]);
  if (!isConfigured) {
    return (
      <Centered>
        <Title>Setup needed</Title>
        <Muted>Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to the .env file, then restart.</Muted>
      </Centered>
    );
  }
  if (loading) return <Centered><Loading /></Centered>;
  if (!session) return <Login signedOutElsewhere={notice?.kind === 'signed_out'} />;
  if (notice?.kind === 'switched') {
    const now = admin?.name ?? (sessionPhone(session.user) || session.user.email || 'another account');
    return (
      <Centered>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Ionicons name="swap-horizontal" size={24} color="#B45309" />
        </View>
        <Title>Now signed in as {now}</Title>
        <Muted>
          {now} signed in on another tab of this browser{notice.from ? `, so ${notice.from} was signed out here too` : ''}. One browser
          keeps one Admin login at a time. To use two accounts together, open the second one in a private window or another browser.
        </Muted>
        <View style={{ height: 16 }} />
        <Button
          label={`Continue as ${now}`}
          onPress={() => {
            clearNotice();
            setGoHome(true);
          }}
        />
        <Button
          label="Sign out"
          kind="secondary"
          onPress={() => {
            clearNotice();
            signOutHere();
          }}
        />
      </Centered>
    );
  }
  if (!admin) {
    return (
      <Centered>
        <Title>No access</Title>
        <Muted>
          {session.user.email?.endsWith('@customers.akmobifix.in') ? 'This account' : session.user.email} is not an admin of AK Mobifix
          Repair yet. Ask the owner to add you.
        </Muted>
        <View style={{ height: 16 }} />
        <Button label="Sign out" kind="secondary" onPress={() => signOutHere()} />
      </Centered>
    );
  }
  return null;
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

function Login({ signedOutElsewhere }: { signedOutElsewhere?: boolean }) {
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
    actingHere();
    if (signup) {
      const problem = await signUp(tenDigits(email), password, name.trim());
      if (problem) {
        setBusy(false);
        actingHere(false);
        return say('Could not create account', problem);
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: login, password });
    setBusy(false);
    if (error) actingHere(false);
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
          {signedOutElsewhere ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: '#FEF3C7', borderRadius: 12, padding: 10, marginBottom: 12 }}>
              <Ionicons name="information-circle" size={18} color="#B45309" />
              <Text style={{ flex: 1, color: '#92400E', fontSize: 13 }}>
                You were signed out. This happens when someone signs out in another tab of this browser.
              </Text>
            </View>
          ) : null}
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

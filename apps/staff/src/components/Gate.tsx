import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from './GoogleButton';
import { useCrew } from '../lib/crew';
import { phoneEmail, sessionPhone, signUp, tenDigits } from '../lib/phoneLogin';
import { isConfigured, supabase } from '../lib/supabase';
import { actingHere, signOutHere } from '../lib/who';
import { Button, Card, colors, Field, Loading, Muted, Title } from './ui';
import { alert } from './dialog';

/** Shows the login screen until an active crew member is signed in. */
export function Gate({ children }: { children: ReactNode }) {
  const { loading, session, crew, notice } = useCrew();
  const uid = session?.user.id ?? null;
  const open = isConfigured && !loading && !!session && !!crew && notice?.kind !== 'switched';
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
  const { loading, session, crew, reload, notice, clearNotice } = useCrew();
  const [goHome, setGoHome] = useState(false);

  // After switching person, start from the home screen, not the last person's job.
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
    const now = crew?.name ?? (sessionPhone(session.user) || session.user.email || 'another account');
    return (
      <Centered>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Ionicons name="swap-horizontal" size={24} color="#B45309" />
        </View>
        <Title>Now signed in as {now}</Title>
        <Muted>
          {now} signed in on another tab of this browser{notice.from ? `, so ${notice.from} was signed out here too` : ''}. One browser
          keeps one Staff login at a time. To use two staff accounts together, open the second one in a private window or on another
          phone.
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
        <Button label="Sign out" kind="secondary" onPress={() => signOutHere()} />
      </Centered>
    );
  }
  return null;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24 }}>
      <Card>{children}</Card>
    </SafeAreaView>
  );
}

function Login({ signedOutElsewhere }: { signedOutElsewhere?: boolean }) {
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
    actingHere();
    if (signup) {
      const problem = await signUp(digits, password, name.trim());
      if (problem) {
        setBusy(false);
        actingHere(false);
        return alert('Could not create account', problem);
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: phoneEmail(digits), password });
    setBusy(false);
    if (error) actingHere(false);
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
        {signedOutElsewhere ? (
          <View style={{ flexDirection: 'row', gap: 8, backgroundColor: '#FEF3C7', borderRadius: 12, padding: 10, marginBottom: 12 }}>
            <Ionicons name="information-circle" size={18} color="#B45309" />
            <Text style={{ flex: 1, color: '#92400E', fontSize: 13 }}>
              You were signed out. This happens when someone signs out in another tab of this browser.
            </Text>
          </View>
        ) : null}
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

import { router, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';
import { useState } from 'react';


import { GoogleButton } from '../components/GoogleButton';
import { Button, Card, Field, Muted, Screen, Title } from '../components/ui';
import { phoneEmail, signUp, tenDigits } from '../lib/phoneLogin';
import { supabase } from '../lib/supabase';
import { alert } from '../components/dialog';

/** Log in, or create an account, with a mobile number and a password. */
/** Where Google should bring the customer back to: the screen that asked them to log in. */
function googleReturn(next: string | undefined): string | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const base = window.location.pathname.replace(/\/login\/?$/, '');
  const path = next && next.startsWith('/') && !next.startsWith('//') ? next : '/account';
  return window.location.origin + base + path;
}

export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = tenDigits(phone);
  const signup = mode === 'signup';

  async function submit() {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      alert('Enter your 10-digit mobile number');
      return;
    }
    if (password.length < 6) {
      alert('Password must be at least 6 characters');
      return;
    }
    if (signup && !name.trim()) {
      alert('Enter your name');
      return;
    }
    setBusy(true);
    if (signup) {
      const problem = await signUp(digits, password, name.trim());
      if (problem) {
        setBusy(false);
        alert('Could not create account', problem);
        return;
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: phoneEmail(digits), password });
    setBusy(false);
    if (error) {
      alert(
        'Could not log in',
        /invalid/i.test(error.message)
          ? 'Mobile number or password is wrong. New here? Tap "Create an account".'
          : error.message,
      );
      return;
    }
    router.back();
  }

  return (
    <Screen>
      <Card>
        <Title>{signup ? 'Create your account' : 'Log in'}</Title>
        <GoogleButton returnTo={googleReturn(next)} />
        {signup && <Field label="Your name" value={name} onChangeText={setName} placeholder="Full name" />}
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98xxxxxxxx" maxLength={14} />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" />
        <Button label={signup ? 'Create account' : 'Log in'} onPress={submit} busy={busy} />
        <Button
          label={signup ? 'I already have an account' : 'Create an account'}
          kind="secondary"
          onPress={() => setMode(signup ? 'login' : 'signup')}
        />
        {!signup && <Muted>Forgot your password? Call AK Mobifix and we will reset it.</Muted>}
      </Card>
    </Screen>
  );
}

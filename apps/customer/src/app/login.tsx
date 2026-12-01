import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, Field, Muted, Screen, Title } from '../components/ui';
import { phoneEmail, signUp, tenDigits } from '../lib/phoneLogin';
import { supabase } from '../lib/supabase';

/** Log in, or create an account, with a mobile number and a password. */
export default function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = tenDigits(phone);
  const signup = mode === 'signup';

  async function submit() {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      Alert.alert('Enter your 10-digit mobile number');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Password must be at least 6 characters');
      return;
    }
    if (signup && !name.trim()) {
      Alert.alert('Enter your name');
      return;
    }
    setBusy(true);
    if (signup) {
      const problem = await signUp(digits, password, name.trim());
      if (problem) {
        setBusy(false);
        Alert.alert('Could not create account', problem);
        return;
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: phoneEmail(digits), password });
    setBusy(false);
    if (error) {
      Alert.alert(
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

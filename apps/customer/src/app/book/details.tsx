import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { BottomBar, Card, Check, colors, Muted, Screen, StepHeader, styles } from '../../components/ui';
import { CONDITION_CHECKS, useBooking } from '../../lib/booking';
import { addPhoto } from '../../lib/photos';
import { useSession } from '../../lib/session';
import { mediaUrl } from '../../lib/supabase';
import { alert } from '../../components/dialog';

function Thumb({ path, onRemove }: { path: string; onRemove: () => void }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    mediaUrl(path).then(setUri);
  }, [path]);
  return (
    <View style={{ marginRight: 8 }}>
      <Image source={uri ? { uri } : undefined} style={{ width: 76, height: 76, borderRadius: 12, backgroundColor: colors.border }} transition={200} />
      <Pressable
        onPress={onRemove}
        accessibilityLabel="Remove photo"
        hitSlop={8}
        style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: '#07142F', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}
      >
        <Ionicons name="close" size={14} color="#fff" />
      </Pressable>
    </View>
  );
}

/** Step 3: a few words, optional photos, and the phone's current condition (protects both sides). */
export default function Details() {
  const { draft, update } = useBooking();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const paths = useRef(draft.photoPaths);
  paths.current = draft.photoPaths;

  async function photo(fromCamera: boolean) {
    if (!session) {
      alert('Log in to add photos', 'You can also skip photos and continue.', [
        { text: 'Skip' },
        { text: 'Log in', onPress: () => router.push('/login?next=/book/details') },
      ]);
      return;
    }
    const path = await addPhoto(`new/${session.user.id}`, fromCamera, () => setBusy(true));
    setBusy(false);
    if (path) update({ photoPaths: [...paths.current, path] });
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <StepHeader step={3} total={5} title="Tell us a little more" hint="This helps the technician bring the right part." />
        <Card>
          <Text style={styles.label}>What happened? (optional)</Text>
          <TextInput
            value={draft.description}
            onChangeText={(description) => update({ description })}
            placeholder="e.g. Fell from hand, screen black but phone rings"
            placeholderTextColor={colors.muted}
            multiline
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
          />
          <Text style={[styles.label, { marginTop: 14 }]}>Photos of the damage (optional)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
            {draft.photoPaths.map((p) => (
              <Thumb key={p} path={p} onRemove={() => update({ photoPaths: draft.photoPaths.filter((x) => x !== p) })} />
            ))}
            {busy ? (
              <View style={{ width: 76, height: 76, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null}
            {[
              { cam: true, icon: 'camera-outline' as const, label: 'Camera' },
              { cam: false, icon: 'images-outline' as const, label: 'Gallery' },
            ].map((b) => (
              <Pressable
                key={b.label}
                onPress={() => photo(b.cam)}
                style={{ width: 76, height: 76, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
              >
                <Ionicons name={b.icon} size={22} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{b.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Card>
        <Card>
          <Text style={{ fontWeight: '800', color: colors.text, fontSize: 16 }}>Phone condition right now</Text>
          <Muted>Tick anything already there. Our rider checks it again with photos at pickup.</Muted>
          {CONDITION_CHECKS.map((c) => (
            <Check
              key={c.key}
              label={c.label}
              checked={!!draft.condition[c.key]}
              onPress={() => update({ condition: { ...draft.condition, [c.key]: !draft.condition[c.key] } })}
            />
          ))}
        </Card>
      </Screen>
      <BottomBar label="See price" onPress={() => router.push('/book/quality')} />
    </View>
  );
}

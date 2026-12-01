import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BottomBar, colors, Loading, Screen, StepHeader } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { loadCatalog } from '../../lib/repair';
import { useLoad } from '../../lib/useLoad';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Step 2: what is wrong. Tap one or more problems, or let the app help. */
export default function Problems() {
  const { draft, update } = useBooking();
  const { data } = useLoad(loadCatalog, [], 'catalog');

  function toggle(id: number) {
    const has = draft.issues.includes(id);
    update({ issues: has ? draft.issues.filter((x) => x !== id) : [...draft.issues, id] });
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <StepHeader step={2} total={5} title="What's wrong with it?" hint={`${draft.modelText}. Tap everything that applies.`} />
        <Pressable
          onPress={() => router.push('/book/diagnose')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.primarySoft, borderRadius: 16, padding: 14, marginBottom: 14 }}
        >
          <Ionicons name="medkit-outline" size={26} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: colors.primary }}>Not sure? Find the problem</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Answer a few quick questions and test your touch.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
        {!data ? (
          <Loading />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {data.issues.map((i) => {
              const on = draft.issues.includes(i.id);
              return (
                <Pressable
                  key={i.id}
                  onPress={() => toggle(i.id)}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    backgroundColor: on ? colors.primary : '#fff',
                    borderRadius: 16,
                    padding: 14,
                    borderWidth: 1.5,
                    borderColor: on ? colors.primary : colors.border,
                    minHeight: 92,
                  }}
                >
                  <Ionicons name={i.icon as IconName} size={26} color={on ? '#fff' : colors.primary} />
                  <Text style={{ fontWeight: '800', color: on ? '#fff' : colors.text, marginTop: 8 }}>{i.name}</Text>
                  {on ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} style={{ position: 'absolute', top: 10, right: 10 }} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </Screen>
      <BottomBar
        label={draft.issues.length ? `Continue (${draft.issues.length} selected)` : 'Choose a problem'}
        disabled={!draft.issues.length}
        onPress={() => router.push('/book/details')}
      />
    </View>
  );
}

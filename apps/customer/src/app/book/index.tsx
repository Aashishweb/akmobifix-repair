import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { FadeIn, PressScale } from '../../components/motion';
import { Button, Card, colors, Screen, StepHeader, styles } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import type { Brand } from '../../lib/repair';
import { supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

const TINT = ['#E8EEFA', '#FEF3C7', '#DCFCE7', '#FCE7F3', '#E0F2FE', '#EDE9FE'];

interface Hit { id: number; name: string; brands: { name: string } | null }

/** Step 1: pick the phone. Tap a brand, or search across all models. */
export default function PickPhone() {
  const { update } = useBooking();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [typed, setTyped] = useState('');
  const { data } = useLoad(async () => must(await supabase.from('brands').select('*').order('sort_order')) as Brand[], [], 'brands');

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      const { data: rows } = await supabase
        .from('models')
        .select('id, name, brands(name)')
        .eq('active', true)
        .ilike('name', `%${term.replace(/[%_]/g, '')}%`)
        .order('sort_order')
        .limit(20);
      setHits((rows ?? []) as unknown as Hit[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  function choose(id: number | null, text: string) {
    update({ modelId: id, modelText: text });
    router.push('/book/problems');
  }

  return (
    <Screen>
      <StepHeader step={1} total={5} title="Which phone do you have?" hint="Tap your brand, or search your model." />
      <TextInput value={q} onChangeText={setQ} placeholder="Search, e.g. A14, Note 10, iPhone 12" placeholderTextColor={colors.muted} style={styles.input} autoCorrect={false} />
      {hits.length > 0 ? (
        <Card style={{ marginTop: 8, padding: 0 }}>
          {hits.map((h) => (
            <Pressable key={h.id} onPress={() => choose(h.id, `${h.brands?.name ?? ''} ${h.name}`.trim())} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>
                {h.brands?.name} {h.name}
              </Text>
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 18, marginBottom: 10 }}>Brands</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(data ?? []).map((b, i) => (
          <FadeIn key={b.id} delay={Math.min(i, 12) * 30} from={10} style={{ width: '31%', flexGrow: 1 }}>
            <PressScale
              onPress={() => router.push(`/book/brand/${b.id}`)}
              style={{ aspectRatio: 1.15, backgroundColor: '#fff', borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}
            >
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: TINT[i % TINT.length], alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: colors.primary }}>{b.name.slice(0, 1)}</Text>
              </View>
              <Text style={{ fontWeight: '800', color: colors.text, marginTop: 8 }}>{b.name}</Text>
            </PressScale>
          </FadeIn>
        ))}
      </View>

      <Card style={{ marginTop: 18 }}>
        <Text style={{ fontWeight: '800', color: colors.text }}>Can't find your phone?</Text>
        <TextInput value={typed} onChangeText={setTyped} placeholder="Type brand and model" placeholderTextColor={colors.muted} style={[styles.input, { marginTop: 8 }]} />
        <Button label="Continue with this phone" kind="secondary" disabled={typed.trim().length < 2} onPress={() => choose(null, typed.trim())} />
      </Card>
    </Screen>
  );
}

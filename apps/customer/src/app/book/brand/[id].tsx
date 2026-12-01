import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';

import { colors, Empty, styles } from '../../../components/ui';
import { useBooking } from '../../../lib/booking';
import type { Brand, Model } from '../../../lib/repair';
import { supabase } from '../../../lib/supabase';
import { must, useLoad } from '../../../lib/useLoad';

export default function BrandModels() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { update } = useBooking();
  const [filter, setFilter] = useState('');
  const { data, loading } = useLoad(async () => {
    const [b, m] = await Promise.all([
      supabase.from('brands').select('*').eq('id', Number(id)).single(),
      supabase.from('models').select('*').eq('brand_id', Number(id)).eq('active', true).order('sort_order'),
    ]);
    return { brand: must(b) as Brand, models: must(m) as Model[] };
  }, [id], 'brand');

  const f = filter.trim().toLowerCase();
  const models = (data?.models ?? []).filter((m) => !f || m.name.toLowerCase().includes(f));

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: data?.brand.name ?? 'Choose your model' }} />
      <View style={{ padding: 12 }}>
        <TextInput value={filter} onChangeText={setFilter} placeholder="Type your model" placeholderTextColor={colors.muted} style={styles.input} autoCorrect={false} />
      </View>
      <FlatList
        data={models}
        numColumns={2}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32 }}
        columnWrapperStyle={{ gap: 10 }}
        ListEmptyComponent={loading ? undefined : <Empty text="No model found. Go back and type your phone name instead." />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              update({ modelId: item.id, modelText: `${data?.brand.name ?? ''} ${item.name}`.trim() });
              router.push('/book/problems');
            }}
            style={({ pressed }) => ({ flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border, opacity: pressed ? 0.8 : 1 })}
          >
            <Text style={{ fontWeight: '700', color: colors.text }}>{item.name}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

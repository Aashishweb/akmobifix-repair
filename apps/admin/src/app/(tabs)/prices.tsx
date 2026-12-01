import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, colors, Loading, Muted, Screen, styles, Title } from '../../components/ui';
import { say } from '../../lib/notify';
import { loadCatalog } from '../../lib/repair';
import { errorText, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

interface Rate { id: number; issue_id: number; grade: string | null; brand_id: number | null; model_id: number | null; price: number; part_cost: number | null }
interface ModelHit { id: number; name: string; brands: { name: string } | null }

/** Grid of price (and your part cost) for each problem × part quality, for all phones or one model. */
export default function Prices() {
  const [model, setModel] = useState<ModelHit | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<ModelHit[]>([]);
  const [edits, setEdits] = useState<Record<string, { price: string; cost: string }>>({});
  const [busy, setBusy] = useState(false);

  const { data, reload } = useLoad(async () => {
    const [cat, rates] = await Promise.all([loadCatalog(), supabase.rpc('repair_rates_admin')]);
    return { cat, rates: must(rates) as Rate[] };
  }, [], 'prices');

  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const t = setTimeout(async () => {
      const { data: rows } = await supabase.from('models').select('id, name, brands(name)').ilike('name', `%${q.trim()}%`).limit(12);
      setHits((rows ?? []) as unknown as ModelHit[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  if (!data) return <Loading />;
  const { cat, rates } = data;
  const find = (issueId: number, grade: string | null, modelId: number | null) =>
    rates.find((r) => r.issue_id === issueId && r.grade === grade && r.model_id === modelId && (modelId !== null || r.brand_id === null));
  const key = (issueId: number, grade: string | null) => `${issueId}:${grade ?? ''}`;

  async function save() {
    setBusy(true);
    try {
      for (const [k, v] of Object.entries(edits)) {
        const [iid, g] = k.split(':');
        const issueId = Number(iid);
        const grade = g || null;
        const existing = find(issueId, grade, model?.id ?? null);
        const price = v.price.trim() === '' ? null : Number(v.price);
        const cost = v.cost.trim() === '' ? null : Number(v.cost);
        if (existing && price === null && model) {
          must(await supabase.from('repair_rates').delete().eq('id', existing.id));
        } else if (existing && price !== null) {
          must(await supabase.from('repair_rates').update({ price, part_cost: cost }).eq('id', existing.id));
        } else if (!existing && price !== null) {
          must(await supabase.from('repair_rates').insert({ issue_id: issueId, grade, model_id: model?.id ?? null, price, part_cost: cost }));
        }
      }
      setEdits({});
      await reload();
      say('Prices saved');
    } catch (e) {
      say('Could not save', errorText(e));
    }
    setBusy(false);
  }

  return (
    <Screen>
      <Card>
        <Title>{model ? `Prices for ${model.brands?.name ?? ''} ${model.name}` : 'Default prices (all phones)'}</Title>
        <Muted>
          {model
            ? 'Fill a box only where this model costs different. Empty boxes use the default price.'
            : 'Customer price includes GST. Part cost is only for you (for margin), customers never see it.'}
        </Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {model ? <Chip label="← Back to default prices" onPress={() => { setModel(null); setEdits({}); }} /> : null}
        </View>
        <TextInput value={q} onChangeText={setQ} placeholder="Set prices for one model, e.g. iPhone 12" placeholderTextColor={colors.muted} style={styles.input} />
        {hits.map((h) => (
          <Pressable key={h.id} onPress={() => { setModel(h); setQ(''); setHits([]); setEdits({}); }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ fontWeight: '700' }}>{h.brands?.name} {h.name}</Text>
          </Pressable>
        ))}
      </Card>

      {cat.issues.map((i) => (
        <Card key={i.id}>
          <Text style={{ fontWeight: '900', fontSize: 16, marginBottom: 6 }}>{i.name}</Text>
          {(i.has_grades ? cat.grades.map((g) => ({ code: g.code as string | null, name: g.name })) : [{ code: null, name: 'Price' }]).map((g) => {
            const r = find(i.id, g.code, model?.id ?? null);
            const def = model ? find(i.id, g.code, null) : undefined;
            const e = edits[key(i.id, g.code)];
            const price = e?.price ?? (r ? String(Number(r.price)) : '');
            const cost = e?.cost ?? (r?.part_cost != null ? String(Number(r.part_cost)) : '');
            const set = (patch: Partial<{ price: string; cost: string }>) => setEdits({ ...edits, [key(i.id, g.code)]: { price, cost, ...patch } });
            return (
              <View key={g.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <Text style={{ flex: 1, color: colors.text }}>{g.name}</Text>
                <View>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Price ₹</Text>
                  <TextInput value={price} onChangeText={(v) => set({ price: v })} placeholder={def ? String(Number(def.price)) : ''} keyboardType="number-pad" style={[styles.input, { width: 100, paddingVertical: 6 }]} />
                </View>
                <View>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Part cost ₹</Text>
                  <TextInput value={cost} onChangeText={(v) => set({ cost: v })} keyboardType="number-pad" style={[styles.input, { width: 100, paddingVertical: 6 }]} />
                </View>
              </View>
            );
          })}
        </Card>
      ))}
      <Button label={`Save prices${Object.keys(edits).length ? ` (${Object.keys(edits).length} changed)` : ''}`} busy={busy} disabled={!Object.keys(edits).length} onPress={save} />
    </Screen>
  );
}

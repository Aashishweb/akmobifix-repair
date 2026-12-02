import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, colors, Loading, Muted, Screen, styles, Title } from '../../components/ui';
import { say } from '../../lib/notify';
import { loadCatalog } from '../../lib/repair';
import { errorText, supabase } from '../../lib/supabase';
import { must, useLoad } from '../../lib/useLoad';

interface Rate { id: number; issue_id: number; grade: string | null; brand_id: number | null; model_id: number | null; level: number | null; price: number; part_cost: number | null }
interface ModelHit { id: number; name: string; price_level: number | null; brands: { name: string } | null }

/** Every phone model has a price level, set from what the phone costs new. */
const LEVELS: { level: number; name: string; hint: string }[] = [
  { level: 1, name: 'Budget', hint: 'Phones up to about ₹12,000 new, like Redmi 9A, Galaxy A14, Realme C55' },
  { level: 2, name: 'Mid-range', hint: 'About ₹12,000 to ₹25,000, like Redmi Note 12, Galaxy A34, Vivo T2' },
  { level: 3, name: 'Upper mid', hint: 'About ₹25,000 to ₹45,000, like Galaxy A54, Vivo V29, iPhone 11 and XR' },
  { level: 4, name: 'Premium', hint: 'About ₹45,000 to ₹80,000, like Galaxy S23, OnePlus 11, iPhone 12 to 14' },
  { level: 5, name: 'Flagship', hint: '₹80,000 and above, like iPhone 14 Pro to 17, Galaxy S Ultra, Pixel Pro' },
];
const levelName = (l: number | null | undefined) => LEVELS.find((x) => x.level === l)?.name;

type Scope = { kind: 'level'; level: number } | { kind: 'default' } | { kind: 'model'; model: ModelHit };

/** Price (and your part cost) for each problem × part quality, by phone level or for one model. */
export default function Prices() {
  const [scope, setScope] = useState<Scope>({ kind: 'level', level: 2 });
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
      const { data: rows } = await supabase.from('models').select('id, name, price_level, brands(name)').ilike('name', `%${q.trim()}%`).limit(12);
      setHits((rows ?? []) as unknown as ModelHit[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  if (!data) return <Loading />;
  const { cat, rates } = data;
  const general = (r: Rate) => r.model_id === null && r.brand_id === null;
  const at = (issueId: number, grade: string | null, s: Scope) =>
    rates.find(
      (r) =>
        r.issue_id === issueId &&
        r.grade === grade &&
        (s.kind === 'model' ? r.model_id === s.model.id : s.kind === 'level' ? general(r) && r.level === s.level : general(r) && r.level === null),
    );
  // What the customer is charged when this box is empty.
  const fallback = (issueId: number, grade: string | null): Rate | undefined => {
    if (scope.kind === 'model' && scope.model.price_level) return at(issueId, grade, { kind: 'level', level: scope.model.price_level }) ?? at(issueId, grade, { kind: 'default' });
    if (scope.kind !== 'default') return at(issueId, grade, { kind: 'default' });
    return undefined;
  };
  const key = (issueId: number, grade: string | null) => `${issueId}:${grade ?? ''}`;
  const pick = (s: Scope) => {
    setScope(s);
    setEdits({});
  };

  async function save() {
    setBusy(true);
    try {
      for (const [k, v] of Object.entries(edits)) {
        const [iid, g] = k.split(':');
        const issueId = Number(iid);
        const grade = g || null;
        const existing = at(issueId, grade, scope);
        const price = v.price.trim() === '' ? null : Number(v.price);
        const cost = v.cost.trim() === '' ? null : Number(v.cost);
        if (existing && price === null && scope.kind !== 'default') {
          must(await supabase.from('repair_rates').delete().eq('id', existing.id));
        } else if (existing && price !== null) {
          must(await supabase.from('repair_rates').update({ price, part_cost: cost }).eq('id', existing.id));
        } else if (!existing && price !== null) {
          must(
            await supabase.from('repair_rates').insert({
              issue_id: issueId,
              grade,
              model_id: scope.kind === 'model' ? scope.model.id : null,
              level: scope.kind === 'level' ? scope.level : null,
              price,
              part_cost: cost,
            }),
          );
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

  async function setModelLevel(level: number) {
    if (scope.kind !== 'model') return;
    const { error } = await supabase.from('models').update({ price_level: level }).eq('id', scope.model.id);
    if (error) return say('Could not save', errorText(error));
    setScope({ kind: 'model', model: { ...scope.model, price_level: level } });
    say(`${scope.model.brands?.name ?? ''} ${scope.model.name} is now ${levelName(level)}`);
  }

  const title =
    scope.kind === 'model'
      ? `Prices for ${scope.model.brands?.name ?? ''} ${scope.model.name}`
      : scope.kind === 'level'
        ? `${levelName(scope.level)} phones`
        : 'Phones not in our list';
  const hint =
    scope.kind === 'model'
      ? `Fill a box only where this model costs different from its level (${levelName(scope.model.price_level) ?? 'none'}). Empty boxes use the level price.`
      : scope.kind === 'level'
        ? `${LEVELS.find((l) => l.level === scope.level)?.hint}. Customer price includes GST. Part cost is only for you.`
        : 'Used when a customer types a model that is not in our list. Customer price includes GST.';

  return (
    <Screen>
      <Card>
        <Title>Prices by phone level</Title>
        <Muted>Every phone model has a level, from Budget to Flagship. Costly phones get the higher prices. Customers see these as estimates; the rider confirms the final price at the door.</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {LEVELS.map((l) => (
            <Chip key={l.level} label={`${l.level}. ${l.name}`} active={scope.kind === 'level' && scope.level === l.level} onPress={() => pick({ kind: 'level', level: l.level })} />
          ))}
          <Chip label="Not in list" active={scope.kind === 'default'} onPress={() => pick({ kind: 'default' })} />
        </View>
        <TextInput value={q} onChangeText={setQ} placeholder="Find a model to see or change its level, e.g. iPhone 12" placeholderTextColor={colors.muted} style={styles.input} />
        {hits.map((h) => (
          <Pressable key={h.id} onPress={() => { pick({ kind: 'model', model: h }); setQ(''); setHits([]); }} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>{h.brands?.name} {h.name}</Text>
            <Text style={{ color: colors.muted, fontWeight: '700' }}>{levelName(h.price_level) ?? 'No level'}</Text>
          </Pressable>
        ))}
      </Card>

      <Card>
        <Title>{title}</Title>
        <Muted>{hint}</Muted>
        {scope.kind === 'model' ? (
          <>
            <Text style={[styles.label, { marginTop: 10 }]}>Price level of this phone</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {LEVELS.map((l) => (
                <Chip key={l.level} label={l.name} active={scope.model.price_level === l.level} onPress={() => setModelLevel(l.level)} />
              ))}
            </View>
          </>
        ) : null}
      </Card>

      {cat.issues.map((i) => (
        <Card key={i.id}>
          <Text style={{ fontWeight: '900', fontSize: 16, marginBottom: 6, color: colors.text }}>{i.name}</Text>
          {(i.has_grades ? cat.grades.map((g) => ({ code: g.code as string | null, name: g.name })) : [{ code: null, name: 'Price' }]).map((g) => {
            const r = at(i.id, g.code, scope);
            const def = fallback(i.id, g.code);
            const e = edits[key(i.id, g.code)];
            const price = e?.price ?? (r ? String(Number(r.price)) : '');
            const cost = e?.cost ?? (r?.part_cost != null ? String(Number(r.part_cost)) : '');
            const set = (patch: Partial<{ price: string; cost: string }>) => setEdits({ ...edits, [key(i.id, g.code)]: { price, cost, ...patch } });
            return (
              <View key={g.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <Text style={{ flex: 1, color: colors.text }}>{g.name}</Text>
                <View>
                  <Text style={{ fontSize: 11, color: colors.muted }}>Price ₹</Text>
                  <TextInput value={price} onChangeText={(v) => set({ price: v })} placeholder={def ? String(Number(def.price)) : ''} placeholderTextColor="#94A3B8" keyboardType="number-pad" style={[styles.input, { width: 100, paddingVertical: 6 }]} />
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

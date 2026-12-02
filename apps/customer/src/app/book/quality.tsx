import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { BottomBar, Card, colors, Loading, Muted, Pill, Screen, StepHeader } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { rupees } from '../../lib/format';
import { estimate, loadCatalog } from '../../lib/repair';
import { useLoad } from '../../lib/useLoad';

/** Step 4: choose local, OEM or original for each part, with the price for each. */
export default function Quality() {
  const { draft, update } = useBooking();
  const { data, error } = useLoad(async () => {
    const cat = await loadCatalog();
    const chosen = cat.issues.filter((i) => draft.issues.includes(i.id));
    // One call prices every issue in every grade, so switching grade is instant.
    const combos = chosen.flatMap((i): { issue_id: number; grade: string | null }[] => (i.has_grades ? cat.grades.map((g) => ({ issue_id: i.id, grade: g.code })) : [{ issue_id: i.id, grade: null }]));
    const est = await estimate(draft.modelId, combos);
    const price: Record<string, number | null> = {};
    est.items.forEach((l) => (price[`${l.issue_id}:${l.grade ?? ''}`] = l.price));
    return { cat, chosen, price, visitFee: Number(est.visit_fee), regularFee: Number(est.visit_fee_regular ?? est.visit_fee), free: !!est.free_pickup };
  }, [draft.modelId, draft.issues.join(',')]);

  if (!data) return error ? <Muted>{error}</Muted> : <Loading />;
  const { cat, chosen, price, visitFee, regularFee, free } = data;

  const gradeOf = (issueId: number, hasGrades: boolean) => (hasGrades ? draft.grades[issueId] ?? 'local' : null);
  let total = visitFee;
  let unknown = false;
  for (const i of chosen) {
    const p = price[`${i.id}:${gradeOf(i.id, i.has_grades) ?? ''}`];
    if (p === null || p === undefined || Number(p) === 0) unknown = true;
    else total += Number(p);
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <StepHeader step={4} total={5} title="Choose part quality" hint={`Estimated prices for ${draft.modelText}, GST included.`} />
        {chosen.map((i) => (
          <Card key={i.id}>
            <Text style={{ fontWeight: '900', color: colors.text, fontSize: 16, marginBottom: 8 }}>{i.name}</Text>
            {i.has_grades ? (
              cat.grades.map((g) => {
                const on = gradeOf(i.id, true) === g.code;
                const p = price[`${i.id}:${g.code}`];
                return (
                  <Pressable
                    key={g.code}
                    onPress={() => update({ grades: { ...draft.grades, [i.id]: g.code } })}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : '#fff', marginBottom: 8 }}
                  >
                    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : '#9CA3AF', alignItems: 'center', justifyContent: 'center' }}>
                      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '800', color: colors.text }}>{g.name}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{g.blurb}</Text>
                      <View style={{ marginTop: 6 }}>
                        <Pill text={`${Math.round(g.warranty_days / 30)} month warranty`} tone="green" />
                      </View>
                    </View>
                    <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>{p ? rupees(p) : 'On check'}</Text>
                  </Pressable>
                );
              })
            ) : (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Muted>{Number(price[`${i.id}:`]) ? 'Fixed price' : 'Technician will check and tell you the price'}</Muted>
                <Text style={{ fontWeight: '900', fontSize: 16, color: colors.text }}>{Number(price[`${i.id}:`]) ? rupees(price[`${i.id}:`]) : 'On check'}</Text>
              </View>
            )}
          </Card>
        ))}
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Muted>Doorstep pickup and drop</Muted>
            {free ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {regularFee ? <Text style={{ color: colors.muted, textDecorationLine: 'line-through' }}>{rupees(regularFee)}</Text> : null}
                <Pill text="FREE · offer" tone="green" />
              </View>
            ) : (
              <Text style={{ fontWeight: '700' }}>{rupees(visitFee)}</Text>
            )}
          </View>
          <Muted>
            {unknown
              ? 'Some items need a check. We will send you the final price before any work starts.'
              : 'This is the estimated price for your model. Our rider checks the phone at your door and confirms the final price before taking it. If the technician finds anything else, we ask you first.'}
          </Muted>
        </Card>
      </Screen>
      <BottomBar label="Choose pickup" amountLabel={unknown ? 'From' : 'Total'} amount={rupees(total)} onPress={() => router.push('/book/address')} />
    </View>
  );
}

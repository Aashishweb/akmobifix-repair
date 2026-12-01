import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';

import { Button, Card, colors, Muted, Screen, Title } from '../../components/ui';
import { useBooking } from '../../lib/booking';
import { loadCatalog } from '../../lib/repair';
import { useLoad } from '../../lib/useLoad';

/** Each question: which answer points to which problem. */
const QUESTIONS: { key: string; q: string; bad: 'yes' | 'no'; issues: string[] }[] = [
  { key: 'switches_on', q: 'Does the phone switch on?', bad: 'no', issues: ['charging', 'battery'] },
  { key: 'screen_damage', q: 'Is the screen cracked, black, or showing lines?', bad: 'yes', issues: ['screen'] },
  { key: 'touch_ok', q: 'Does touch work everywhere on the screen?', bad: 'no', issues: ['touch'] },
  { key: 'charges', q: 'Does it charge when you plug it in?', bad: 'no', issues: ['charging'] },
  { key: 'battery_short', q: 'Does the battery last less than half a day?', bad: 'yes', issues: ['battery'] },
  { key: 'others_hear', q: 'Can people hear you clearly on calls?', bad: 'no', issues: ['mic'] },
  { key: 'you_hear', q: 'Can you hear ringtone and calls clearly?', bad: 'no', issues: ['speaker'] },
  { key: 'camera_bad', q: 'Is the camera blurry, black or shaking?', bad: 'yes', issues: ['camera'] },
  { key: 'back_broken', q: 'Is the back glass broken?', bad: 'yes', issues: ['back'] },
  { key: 'water', q: 'Did it fall in water or get wet?', bad: 'yes', issues: ['water'] },
  { key: 'hangs', q: 'Does it hang or restart by itself?', bad: 'yes', issues: ['software'] },
];

const COLS = 4;
const ROWS = 6;

/** Guided check: quick questions plus a touch test the customer does on their own screen. */
export default function Diagnose() {
  const { draft, update } = useBooking();
  const { data } = useLoad(loadCatalog, [], 'catalog');
  const [answers, setAnswers] = useState<Record<string, 'yes' | 'no'>>({});
  const [touched, setTouched] = useState<Set<number>>(new Set());
  const grid = useRef<React.ComponentRef<typeof View>>(null);
  const area = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const pending = useRef<[number, number][] | null>(null);
  function mark(px: number, py: number) {
    const a = area.current;
    const col = Math.floor(((px - a.x) / a.w) * COLS);
    const row = Math.floor(((py - a.y) / a.h) * ROWS);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;
    const i = row * COLS + col;
    setTouched((s) => (s.has(i) ? s : new Set(s).add(i)));
  }
  const [testing, setTesting] = useState(false);

  const found = new Set<string>();
  for (const q of QUESTIONS) if (answers[q.key] === q.bad) q.issues.forEach((i) => found.add(i));
  if (testing && touched.size < COLS * ROWS && touched.size > 0) found.add('touch');

  function finish() {
    const ids = (data?.issues ?? []).filter((i) => found.has(i.code)).map((i) => i.id);
    const diagnosis: Record<string, string> = { ...answers };
    if (testing) diagnosis.touch_test = `${touched.size} of ${COLS * ROWS} boxes responded`;
    update({ issues: Array.from(new Set([...draft.issues, ...ids])), diagnosis });
    router.back();
  }

  return (
    <Screen>
      <Title>Answer what you can</Title>
      <Muted>Skip anything you are not sure about. Our technician checks everything again.</Muted>
      <View style={{ height: 12 }} />
      {QUESTIONS.map((q) => (
        <Card key={q.key} style={{ paddingVertical: 12 }}>
          <Text style={{ fontWeight: '700', color: colors.text, fontSize: 15 }}>{q.q}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            {(['yes', 'no'] as const).map((a) => {
              const on = answers[q.key] === a;
              return (
                <Pressable
                  key={a}
                  onPress={() => setAnswers({ ...answers, [q.key]: a })}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', backgroundColor: on ? colors.primary : colors.primarySoft }}
                >
                  <Text style={{ color: on ? '#fff' : colors.primary, fontWeight: '800' }}>{a === 'yes' ? 'Yes' : 'No'}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ))}

      <Card>
        <Text style={{ fontWeight: '800', color: colors.text, fontSize: 16 }}>Touch test</Text>
        <Muted>Use this on the phone that needs repair. Slide your finger over every box. Boxes that stay grey are not responding.</Muted>
        {!testing ? (
          <Button label="Start touch test" kind="secondary" onPress={() => setTesting(true)} />
        ) : (
          <>
            <View
              ref={grid}
              // Tap or slide a finger across the boxes; every box the finger passes turns green.
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                // The page may have scrolled since the last touch, so measure again. Points that arrive
                // before the measurement is back are kept and marked once it is.
                pending.current = [[e.nativeEvent.pageX, e.nativeEvent.pageY]];
                grid.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
                  area.current = { x, y, w, h };
                  const list = pending.current ?? [];
                  pending.current = null;
                  list.forEach(([px, py]) => mark(px, py));
                });
              }}
              onResponderMove={(e: GestureResponderEvent) => {
                const pt: [number, number] = [e.nativeEvent.pageX, e.nativeEvent.pageY];
                if (pending.current) pending.current.push(pt);
                else mark(pt[0], pt[1]);
              }}
              style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, borderRadius: 10, overflow: 'hidden' }}
            >
              {Array.from({ length: COLS * ROWS }, (_, i) => (
                <View
                  key={i}
                  pointerEvents="none"
                  style={{ width: `${100 / COLS}%`, aspectRatio: 1, backgroundColor: touched.has(i) ? '#22C55E' : '#E5E7EB', borderWidth: 1, borderColor: '#fff' }}
                />
              ))}
            </View>
            <Muted>
              {touched.size} of {COLS * ROWS} boxes work.
            </Muted>
          </>
        )}
      </Card>

      <Card style={{ backgroundColor: found.size ? '#FFF7E6' : '#fff' }}>
        <Text style={{ fontWeight: '800', color: colors.text }}>
          {found.size ? 'Likely problems' : 'Nothing found yet'}
        </Text>
        <Muted>
          {found.size
            ? (data?.issues ?? []).filter((i) => found.has(i.code)).map((i) => i.name).join(', ')
            : 'Answer the questions above, or go back and pick "Something else".'}
        </Muted>
      </Card>
      <Button label={found.size ? 'Use these problems' : 'Done'} onPress={finish} />
    </Screen>
  );
}

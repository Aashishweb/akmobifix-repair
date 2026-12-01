import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, Text, View } from 'react-native';

/**
 * In-app pop-ups. React Native's Alert does nothing in a web browser, so every
 * message and question goes through here instead. Same call shape as Alert.alert.
 */
export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}
interface Dialog {
  title: string;
  message?: string;
  buttons: DialogButton[];
}

let show: ((d: Dialog) => void) | null = null;
const queue: Dialog[] = [];

export function alert(title: string, message?: string, buttons?: DialogButton[]) {
  const d = { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] };
  if (show) show(d);
  else queue.push(d);
}

/** Yes/no question. Resolves true for yes. */
export function ask(title: string, message: string, yes = 'Yes', no = 'No'): Promise<boolean> {
  return new Promise((resolve) =>
    alert(title, message, [
      { text: no, style: 'cancel', onPress: () => resolve(false) },
      { text: yes, onPress: () => resolve(true) },
    ]),
  );
}

const native = Platform.OS !== 'web';

/** Put once near the root of the app. */
export function DialogHost() {
  const [items, setItems] = useState<Dialog[]>([]);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    show = (d) => setItems((list) => [...list, d]);
    if (queue.length) setItems(queue.splice(0));
    return () => {
      show = null;
    };
  }, []);

  const current = items[0];
  useEffect(() => {
    if (!current) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [current, v]);

  function press(b: DialogButton) {
    setItems((list) => list.slice(1));
    b.onPress?.();
  }

  if (!current) return null;
  const cancel = current.buttons.find((b) => b.style === 'cancel');
  const stacked = current.buttons.length > 2;
  return (
    <Modal transparent visible animationType="none" onRequestClose={() => press(cancel ?? current.buttons[current.buttons.length - 1])}>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(7,20,47,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24, opacity: v }}>
        <Animated.View
          accessibilityRole="alert"
          style={{
            width: '100%',
            maxWidth: 380,
            backgroundColor: '#fff',
            borderRadius: 22,
            padding: 20,
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 14 },
            transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: '900', color: '#07142F' }}>{current.title}</Text>
          {current.message ? <Text style={{ marginTop: 8, fontSize: 15, lineHeight: 21, color: '#475569' }}>{current.message}</Text> : null}
          <View style={{ flexDirection: stacked ? 'column' : 'row', gap: 10, marginTop: 20 }}>
            {current.buttons.map((b, i) => {
              const main = !stacked && i === current.buttons.length - 1 && b.style !== 'cancel';
              const danger = b.style === 'destructive';
              return (
                <Pressable
                  key={b.text + i}
                  onPress={() => press(b)}
                  style={({ pressed }) => ({
                    flex: stacked ? undefined : 1,
                    paddingVertical: 13,
                    borderRadius: 14,
                    alignItems: 'center',
                    backgroundColor: danger ? '#B91C1C' : main ? '#0F3D91' : '#E8EEFA',
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text style={{ fontWeight: '800', fontSize: 15, color: danger || main ? '#fff' : '#0F3D91' }}>{b.text}</Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

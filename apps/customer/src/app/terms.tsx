import { Card, Muted, Screen, Title } from '../components/ui';
import { Text } from 'react-native';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'Price',
    body: [
      'Prices in the app are estimates for your phone model, GST included. Our rider checks the phone at your door and confirms the final price before taking it. If it changes, you see the new price in the app and give the pickup code only if you agree.',
      'If the technician finds another fault on the bench, we ask you in the app before doing anything extra.',
      'You get a GST bill in the app when your phone is delivered.',
      'If you cancel after the phone is opened, only the doorstep visit fee is charged.',
    ],
  },
  {
    title: 'Display lines',
    body: [
      'Older displays, especially OLED / AMOLED screens, can get green, pink or white lines when the phone is opened, even with careful work. AK Mobifix is not responsible for display lines.',
    ],
  },
  {
    title: 'Warranty',
    body: [
      'Local and OEM parts: 3 months. Original parts: 6 months. Warranty on displays covers touch and display function.',
      'Warranty does not cover new cracks, bends, water damage, or repairs done by someone else.',
    ],
  },
  {
    title: 'Pickup and delivery',
    body: [
      'Our rider checks your phone with you, takes photos, and seals it in a pouch with your booking number. You give the pickup code only when you hand over the phone.',
      'You give the delivery code only after checking your repaired phone.',
    ],
  },
  {
    title: 'Live camera and privacy',
    body: [
      'The bench camera shows the technician\'s hands and your phone, not your screen contents. Please remove your lock or share it only if the technician needs it for testing.',
      'Back up your data before the repair. We are not responsible for data loss.',
    ],
  },
];

export default function Terms() {
  return (
    <Screen>
      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <Title>{s.title}</Title>
          {s.body.map((p) => (
            <Text key={p} style={{ color: '#374151', marginBottom: 6, lineHeight: 20 }}>
              {p}
            </Text>
          ))}
        </Card>
      ))}
      <Muted>AK Mobifix · Udyam registered · GST billed</Muted>
    </Screen>
  );
}

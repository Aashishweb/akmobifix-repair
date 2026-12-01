import { Text } from 'react-native';

import { Card, Muted, Screen, Title } from '../components/ui';

/** Privacy policy. Linked from the Account tab and from Google's sign-in screen. */
const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'Who we are',
    body: [
      'AK Mobifix is a doorstep mobile phone repair service in Ghaziabad (Indirapuram, Vaishali and Raj Nagar Extension). This policy covers the AK Mobifix customer, staff and admin apps and websites.',
    ],
  },
  {
    title: 'What we collect',
    body: [
      'Your name and mobile number. If you sign in with Google, we receive only your name and email address from Google, never your Google password.',
      'Your pickup address, landmark and pickup time, and your location only when you tap "Use my location".',
      'Your phone model, the problem you describe, and photos you add. Our rider and technician also take photos of your phone at pickup and during the repair, and the bench camera shows the repair live.',
      'Your booking history, prices, payment method and warranty.',
    ],
  },
  {
    title: 'Why we use it',
    body: [
      'Only to repair your phone: to pick it up, fix it, show you the repair, bring it back, bill you and honour the warranty. We may call or WhatsApp you about your repair.',
      'We do not sell your data and do not use it for advertising.',
    ],
  },
  {
    title: 'Who can see it',
    body: [
      'Only the AK Mobifix owner and the rider and technician assigned to your repair. Photos are stored privately and open only through short-lived links inside the apps.',
      'Our data is stored with Supabase (database and photo storage) and the apps are served by GitHub Pages. They store it for us and do not use it for anything else.',
    ],
  },
  {
    title: 'Your phone\'s contents',
    body: [
      'We do not copy, read or keep the photos, messages or files on the phone you give us for repair. The bench camera shows the technician\'s hands and your phone, not your screen contents. Please back up your data before the repair.',
    ],
  },
  {
    title: 'How long we keep it',
    body: [
      'We keep repair records for as long as the warranty runs and as long as the law requires us to keep bills. You can ask us to delete your account and photos at any time, except bills we must keep by law.',
    ],
  },
  {
    title: 'Contact',
    body: ['To see, correct or delete your data, call or WhatsApp AK Mobifix on +91 92112 69021.'],
  },
];

export default function Privacy() {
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
      <Muted>Last updated 2 December 2026</Muted>
    </Screen>
  );
}

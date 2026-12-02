import { useLocalSearchParams } from 'expo-router';

import { BillScreen } from '../../components/Bill';

export default function Bill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BillScreen bookingId={Number(id)} backTo={`/booking/${id}`} />;
}

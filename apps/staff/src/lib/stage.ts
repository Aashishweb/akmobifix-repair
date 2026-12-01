import type { IconName } from '../components/kit';
import { shortDate, timeOnly } from './format';
import type { Job, Status } from './repair';

/** The five stages a phone goes through, as the crew sees them. */
export const STAGES: { label: string; icon: IconName }[] = [
  { label: 'Pickup', icon: 'bicycle' },
  { label: 'To bench', icon: 'cube' },
  { label: 'Repair', icon: 'construct' },
  { label: 'Tested', icon: 'shield-checkmark' },
  { label: 'Delivery', icon: 'home' },
];

export function stageIndex(s: Status): number {
  switch (s) {
    case 'booked':
    case 'quoted':
    case 'confirmed':
      return 0;
    case 'picked_up':
      return 1;
    case 'on_bench':
    case 'awaiting_approval':
      return 2;
    case 'ready':
      return 3;
    case 'out_for_delivery':
      return 4;
    default:
      return 5;
  }
}

/** Icon and colour for a job's current stage. */
export function look(s: Status): { icon: IconName; color: string; soft: string } {
  switch (s) {
    case 'booked':
      return { icon: 'sparkles', color: '#B45309', soft: '#FEF3C7' };
    case 'quoted':
      return { icon: 'hourglass', color: '#7C3AED', soft: '#EDE9FE' };
    case 'confirmed':
      return { icon: 'bicycle', color: '#2563EB', soft: '#DBEAFE' };
    case 'picked_up':
      return { icon: 'cube', color: '#7C3AED', soft: '#EDE9FE' };
    case 'on_bench':
      return { icon: 'construct', color: '#D97706', soft: '#FEF3C7' };
    case 'awaiting_approval':
      return { icon: 'hourglass', color: '#B45309', soft: '#FDE68A' };
    case 'ready':
      return { icon: 'shield-checkmark', color: '#15803D', soft: '#DCFCE7' };
    case 'out_for_delivery':
      return { icon: 'home', color: '#0891B2', soft: '#CFFAFE' };
    case 'delivered':
      return { icon: 'checkmark-done', color: '#15803D', soft: '#DCFCE7' };
    case 'cancelled':
      return { icon: 'close-circle', color: '#B91C1C', soft: '#FEE2E2' };
    default:
      return { icon: 'phone-portrait', color: '#64748B', soft: '#F1F5F9' };
  }
}

/** What this crew member has to do with the job, in two or three words. */
export function task(j: Job, role: string | undefined, me: string | undefined): string {
  const rider = role === 'rider';
  switch (j.status) {
    case 'confirmed':
      return rider ? 'Pick up' : 'Rider picking up';
    case 'picked_up':
      return rider ? 'Take to bench' : 'Start repair';
    case 'on_bench':
      return role === 'camera' ? 'Go live' : j.technician_id === me ? 'Repair and test' : 'On another bench';
    case 'awaiting_approval':
      return 'Waiting for customer OK';
    case 'ready':
      return rider ? 'Collect from bench' : 'Waiting for rider';
    case 'out_for_delivery':
      return rider ? 'Deliver and collect' : 'Out for delivery';
    default:
      return '';
  }
}

function sameDay(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

/** When the job is due, and whether it is late. */
export function timing(j: Job, now = new Date()): { text: string; tone: 'red' | 'amber' | 'gray' } {
  if (j.status === 'confirmed') {
    if (!j.pickup_at) return { text: 'Pickup ASAP', tone: 'amber' };
    const due = new Date(j.pickup_at);
    if (now.getTime() > due.getTime() + 10 * 60_000) return { text: `Late · ${sameDay(due, now) ? timeOnly(j.pickup_at) : shortDate(j.pickup_at)}`, tone: 'red' };
    return { text: sameDay(due, now) ? `Pickup ${timeOnly(j.pickup_at)}` : `Pickup ${shortDate(j.pickup_at)}`, tone: 'gray' };
  }
  return { text: `Booked ${sameDay(new Date(j.created_at), now) ? timeOnly(j.created_at) : shortDate(j.created_at)}`, tone: 'gray' };
}

export function mapsUrl(j: Job): string {
  return j.lat && j.lng
    ? `https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${j.address.line} ${j.address.landmark ?? ''} ${j.repair_areas?.name ?? ''} Ghaziabad`)}`;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/91${phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

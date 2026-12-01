import { supabase } from './supabase';

// Business details shown in the app. Ron: fill these in before going live.
export const BUSINESS = {
  name: 'AK Mobifix',
  tagline: 'Phone repair at your doorstep',
  whatsapp: '', // e.g. '919876543210' (country code, no +)
  phone: '', // e.g. '+919876543210'
  udyam: 'UDYAM-XX-00-0000000', // Udyam registration number
  gstin: '', // GST number
};

export interface Brand { id: number; name: string; sort_order: number }
export interface Model { id: number; brand_id: number; name: string; sort_order: number }
export interface Issue { id: number; code: string; name: string; icon: string; has_grades: boolean; sort_order: number }
export interface Grade { code: string; name: string; blurb: string; warranty_days: number; sort_order: number }
export interface Area { id: number; name: string; pincodes: string[]; active: boolean }
export interface Settings { visit_fee: number; whatsapp: string | null; phone: string | null; gstin: string | null; udyam_no: string | null }

export interface EstimateLine { issue_id: number; name: string; grade: string | null; price: number | null }
export interface Estimate { items: EstimateLine[]; visit_fee: number; total: number; needs_check: boolean }

export type Status =
  | 'booked' | 'quoted' | 'confirmed' | 'picked_up' | 'on_bench' | 'awaiting_approval'
  | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';

export interface Booking {
  id: number;
  booking_no: string;
  customer_name: string;
  customer_phone: string;
  model_text: string;
  description: string | null;
  condition: Record<string, boolean>;
  photo_paths: string[];
  area_id: number;
  address: { line: string; landmark?: string; pin?: string };
  pickup_at: string | null;
  status: Status;
  visit_fee: number;
  total: number;
  payment_status: string;
  live_at: string | null;
  delivered_at: string | null;
  created_at: string;
}
export interface BookingItem {
  id: number; issue_id: number; grade: string | null; price: number; approved: boolean | null;
  added_by_tech: boolean; note: string | null;
}
export interface BookingEvent { id: number; status: string; note: string | null; at: string }

export const STATUS_LABEL: Record<Status, string> = {
  booked: 'Booked',
  quoted: 'Price ready',
  confirmed: 'Confirmed',
  picked_up: 'Picked up',
  on_bench: 'Being repaired',
  awaiting_approval: 'Needs your OK',
  ready: 'Repaired, testing done',
  out_for_delivery: 'On the way back',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** The steps shown on the tracker, in order. */
export const STEPS: { status: Status[]; label: string }[] = [
  { status: ['booked', 'quoted'], label: 'Booked' },
  { status: ['confirmed'], label: 'Rider on the way' },
  { status: ['picked_up'], label: 'Picked up' },
  { status: ['on_bench', 'awaiting_approval'], label: 'Repair (watch live)' },
  { status: ['ready'], label: 'Tested' },
  { status: ['out_for_delivery'], label: 'On the way back' },
  { status: ['delivered'], label: 'Delivered' },
];

export function stepIndex(s: Status): number {
  return STEPS.findIndex((x) => x.status.includes(s));
}

/** Catalog data every booking screen needs, loaded once per app session. */
let catalog: Promise<{ issues: Issue[]; grades: Grade[]; areas: Area[]; settings: Settings }> | null = null;
export function loadCatalog() {
  if (!catalog) {
    catalog = (async () => {
      const [i, g, a, s] = await Promise.all([
        supabase.from('repair_issues').select('*').eq('active', true).order('sort_order'),
        supabase.from('repair_grades').select('*').order('sort_order'),
        supabase.from('repair_areas').select('*').eq('active', true).order('sort_order'),
        supabase.from('repair_settings').select('visit_fee, whatsapp, phone, gstin, udyam_no').eq('id', 1).single(),
      ]);
      if (i.error || g.error || a.error || s.error) throw i.error ?? g.error ?? a.error ?? s.error;
      return { issues: i.data as Issue[], grades: g.data as Grade[], areas: a.data as Area[], settings: s.data as Settings };
    })();
    catalog.catch(() => {
      catalog = null;
    });
  }
  return catalog;
}

export async function estimate(modelId: number | null, items: { issue_id: number; grade: string | null }[]): Promise<Estimate> {
  const { data, error } = await supabase.rpc('repair_estimate', { p_model_id: modelId, p_items: items });
  if (error) throw error;
  return data as Estimate;
}

/** The full job as the crew sees it. */
export interface Job extends Booking {
  lat: number | null;
  lng: number | null;
  diagnosis: Record<string, string>;
  technician_id: string | null;
  rider_id: string | null;
  payment_method: string | null;
  repair_areas: { name: string } | null;
}

export const JOB_SELECT = '*, repair_areas(name)';

export async function rpc(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(name, args);
  if (error) throw error;
}

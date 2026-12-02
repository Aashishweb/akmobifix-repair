import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { BILL_TERMS, gstSplit, inWords, longDate, money, prettyPhone, printBill, SAC, STATE, STATE_CODE } from '../lib/bill';
import { BUSINESS, loadCatalog, type Booking, type BookingItem } from '../lib/repair';
import { supabase } from '../lib/supabase';
import { must, useLoad } from '../lib/useLoad';
import { Button, colors, Loading, Muted } from './ui';

const INK = '#0B1F3A';
const LINE = '#E2E8F0';
const SOFT = '#64748B';

// Marks the bill for printing (react-native-web turns dataSet into data-* attributes).
const billMark = { dataSet: { bill: '1' } } as object;

type BillBooking = Booking & { repair_areas: { name: string } | null };

function Cell({ children, flex = 1, right, bold, muted }: { children: ReactNode; flex?: number; right?: boolean; bold?: boolean; muted?: boolean }) {
  return (
    <Text style={{ flex, textAlign: right ? 'right' : 'left', fontSize: 12.5, color: muted ? SOFT : INK, fontWeight: bold ? '800' : '500', paddingHorizontal: 4 }}>
      {children}
    </Text>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: strong ? 8 : 3, borderTopWidth: strong ? 1.5 : 0, borderTopColor: INK, marginTop: strong ? 4 : 0 }}>
      <Text style={{ color: strong ? INK : SOFT, fontWeight: strong ? '900' : '600', fontSize: strong ? 15 : 13 }}>{label}</Text>
      <Text style={{ color: INK, fontWeight: strong ? '900' : '700', fontSize: strong ? 15 : 13 }}>{value}</Text>
    </View>
  );
}

/** The GST bill for a delivered repair, ready to print or save as PDF. */
export function BillScreen({ bookingId, backTo }: { bookingId: number; backTo: string }) {
  const { data, error } = useLoad(async () => {
    const [b, items, cat] = await Promise.all([
      supabase.from('repair_bookings').select('*, repair_areas(name)').eq('id', bookingId).single(),
      supabase.from('repair_items').select('*').eq('booking_id', bookingId).order('id'),
      loadCatalog(),
    ]);
    return { b: must(b) as BillBooking, items: must(items) as BookingItem[], cat };
  }, [bookingId], 'bill');

  const top = (
    <Stack.Screen
      options={{
        title: 'GST bill',
        headerLeft: () => (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo))} style={{ paddingHorizontal: 12 }} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </Pressable>
        ),
      }}
    />
  );
  if (!data) return error ? <View style={{ padding: 20 }}>{top}<Muted>{error}</Muted></View> : <>{top}<Loading /></>;

  const { b, items, cat } = data;
  if (!b.invoice_no) {
    return (
      <View style={{ padding: 20 }}>
        {top}
        <Muted>The GST bill is made when your repaired phone is delivered. You can see it here after that.</Muted>
      </View>
    );
  }

  const s = cat.settings;
  const lines = items.filter((i) => i.approved !== false);
  const issueName = (iid: number) => cat.issues.find((i) => i.id === iid)?.name ?? 'Repair';
  const gradeOf = (g: string | null) => cat.grades.find((x) => x.code === g);
  const total = Number(b.total);
  const split = gstSplit(total);
  const hasGst = !!s.gstin;
  const billDate = b.invoice_at ?? b.delivered_at ?? b.created_at;
  const phone = prettyPhone(s.phone || BUSINESS.phone);
  const addr = [b.address.line, b.address.landmark, b.repair_areas?.name, b.address.pin].filter(Boolean).join(', ');
  const fee = Number(b.visit_fee);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      {top}
      <View {...billMark} style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: LINE, padding: 20, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {/* Seller and invoice details */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14 }}>
          <View style={{ flexShrink: 1, minWidth: 220 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="build" size={19} color={INK} />
              </View>
              <View>
                <Text style={{ fontSize: 20, fontWeight: '900', color: INK }}>{BUSINESS.name}</Text>
                <Text style={{ fontSize: 12, color: SOFT, fontWeight: '600' }}>Doorstep phone repair</Text>
              </View>
            </View>
            {s.address ? <Text style={{ fontSize: 12, color: INK, marginTop: 8, lineHeight: 18 }}>{s.address}</Text> : null}
            <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>Phone {phone}</Text>
            {s.gstin ? <Text style={{ fontSize: 12, color: INK, fontWeight: '800', lineHeight: 18 }}>GSTIN {s.gstin}</Text> : null}
            {s.udyam_no ? <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>Udyam {s.udyam_no}</Text> : null}
            <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>State {STATE}, code {STATE_CODE}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', minWidth: 180, flexGrow: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '900', color: INK, letterSpacing: 1 }}>{hasGst ? 'TAX INVOICE' : 'INVOICE'}</Text>
            <Text style={{ fontSize: 12.5, color: INK, marginTop: 6 }}>Invoice no. <Text style={{ fontWeight: '900' }}>{b.invoice_no}</Text></Text>
            <Text style={{ fontSize: 12.5, color: INK }}>Date {longDate(billDate)}</Text>
            <Text style={{ fontSize: 12.5, color: INK }}>Booking {b.booking_no}</Text>
          </View>
        </View>

        {/* Customer */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: LINE }}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={{ fontSize: 11, color: SOFT, fontWeight: '800', letterSpacing: 1 }}>BILL TO</Text>
            <Text style={{ fontSize: 14, color: INK, fontWeight: '800', marginTop: 3 }}>{b.customer_name}</Text>
            <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>+91 {b.customer_phone}</Text>
            <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>{addr}</Text>
            <Text style={{ fontSize: 12, color: INK, lineHeight: 18 }}>Place of supply {STATE} ({STATE_CODE})</Text>
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={{ fontSize: 11, color: SOFT, fontWeight: '800', letterSpacing: 1 }}>PHONE REPAIRED</Text>
            <Text style={{ fontSize: 14, color: INK, fontWeight: '800', marginTop: 3 }}>{b.model_text}</Text>
            {b.payment_status === 'paid' ? (
              <Text style={{ fontSize: 12, color: '#15803D', fontWeight: '800', lineHeight: 18 }}>
                Paid{b.payment_method ? ` by ${b.payment_method.toUpperCase()}` : ''}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Items */}
        <View style={{ marginTop: 16, borderWidth: 1, borderColor: LINE, borderRadius: 10, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', backgroundColor: '#F1F5F9', paddingVertical: 8, paddingHorizontal: 6 }}>
            <Cell flex={0.35} bold>#</Cell>
            <Cell flex={3} bold>Description</Cell>
            <Cell flex={1.1} bold>SAC</Cell>
            <Cell flex={1.4} bold right>Amount ₹</Cell>
          </View>
          {lines.map((i, n) => {
            const g = gradeOf(i.grade);
            const until = g ? new Date(new Date(billDate).getTime() + g.warranty_days * 86400000).toISOString() : null;
            return (
              <View key={i.id} style={{ flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: LINE }}>
                <Cell flex={0.35}>{n + 1}</Cell>
                <View style={{ flex: 3, paddingHorizontal: 4 }}>
                  <Text style={{ fontSize: 12.5, color: INK, fontWeight: '700' }}>
                    {issueName(i.issue_id)}
                    {g ? ` · ${g.name} part` : ''}
                  </Text>
                  {g && until ? <Text style={{ fontSize: 11, color: SOFT }}>Warranty {Math.round(g.warranty_days / 30)} months, till {longDate(until)}</Text> : null}
                  {i.note ? <Text style={{ fontSize: 11, color: SOFT }}>{i.note}</Text> : null}
                </View>
                <Cell flex={1.1}>{SAC}</Cell>
                <Cell flex={1.4} right>{money(i.price)}</Cell>
              </View>
            );
          })}
          <View style={{ flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: LINE }}>
            <Cell flex={0.35}>{lines.length + 1}</Cell>
            <View style={{ flex: 3, paddingHorizontal: 4 }}>
              <Text style={{ fontSize: 12.5, color: INK, fontWeight: '700' }}>Doorstep pickup and drop</Text>
              {fee ? null : <Text style={{ fontSize: 11, color: '#15803D', fontWeight: '700' }}>Free (offer)</Text>}
            </View>
            <Cell flex={1.1}>{SAC}</Cell>
            <Cell flex={1.4} right>{money(fee)}</Cell>
          </View>
        </View>

        {/* Totals */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14, marginTop: 14 }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Text style={{ fontSize: 11, color: SOFT, fontWeight: '800', letterSpacing: 1 }}>AMOUNT IN WORDS</Text>
            <Text style={{ fontSize: 12.5, color: INK, fontWeight: '700', marginTop: 3 }}>{inWords(total)}</Text>
          </View>
          <View style={{ width: 260, maxWidth: '100%' }}>
            {hasGst ? (
              <>
                <Sum label="Taxable value" value={`₹${money(split.taxable)}`} />
                <Sum label="CGST @ 9%" value={`₹${money(split.cgst)}`} />
                <Sum label="SGST @ 9%" value={`₹${money(split.sgst)}`} />
              </>
            ) : null}
            <Sum label="Total (GST included)" value={`₹${money(total)}`} strong />
          </View>
        </View>

        {/* Terms */}
        <View style={{ marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: LINE }}>
          <Text style={{ fontSize: 11, color: SOFT, fontWeight: '800', letterSpacing: 1, marginBottom: 4 }}>TERMS AND CONDITIONS</Text>
          {BILL_TERMS.map((t, n) => (
            <Text key={t} style={{ fontSize: 11.5, color: INK, lineHeight: 17 }}>
              {n + 1}. {t}
            </Text>
          ))}
          <Text style={{ fontSize: 11, color: SOFT, marginTop: 10 }}>This is a computer-made invoice and does not need a signature. Thank you for choosing {BUSINESS.name}.</Text>
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', marginTop: 6 }}>
        {Platform.OS === 'web' ? <Button label="Download PDF / Print" onPress={printBill} /> : null}
        <Muted>Tip: in the print screen choose “Save as PDF” to keep a copy on your phone.</Muted>
      </View>
    </ScrollView>
  );
}

import { Platform } from 'react-native';

/** SAC for "maintenance and repair of telecommunication equipment" (mobile phones). GST 18%. */
export const SAC = '998716';
export const GST_RATE = 18;
export const STATE = 'Uttar Pradesh';
export const STATE_CODE = '09';

/** Printed at the bottom of every bill. Keep in line with the Repair terms page. */
export const BILL_TERMS = [
  'Warranty on the part we replaced: Local and OEM parts 3 months, Original parts 6 months, from the invoice date. It covers touch and function of that part.',
  'Warranty does not cover new cracks, bends, water or liquid damage, burnt parts, or repairs done by anyone else after us.',
  'Older displays, especially OLED / AMOLED, can show lines when the phone is opened. AK Mobifix is not responsible for display lines.',
  'Back up your data before any repair. AK Mobifix is not responsible for data loss.',
  'To claim warranty, call or WhatsApp us with this invoice number.',
  'All prices include GST. Subject to Ghaziabad jurisdiction.',
];

const fmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function money(v: number | string | null | undefined): string {
  return fmt.format(Number(v) || 0);
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Prices include GST: split a total into taxable value, CGST and SGST (same state). */
export function gstSplit(total: number) {
  const taxable = round2(total / (1 + GST_RATE / 100));
  const tax = round2(total - taxable);
  const cgst = round2(tax / 2);
  return { taxable, cgst, sgst: round2(tax - cgst) };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const three = (n: number) => [Math.floor(n / 100) ? ONES[Math.floor(n / 100)] + ' Hundred' : '', n % 100 ? two(n % 100) : ''].filter(Boolean).join(' ');

/** 3947 -> "Rupees Three Thousand Nine Hundred Forty Seven only" (Indian lakh / crore system). */
export function inWords(amount: number): string {
  let n = Math.round(amount);
  if (!n) return 'Rupees Zero only';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(three(crore) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thousand) parts.push(two(thousand) + ' Thousand');
  if (n) parts.push(three(n));
  return 'Rupees ' + parts.join(' ') + ' only';
}

/** "+919211269021" -> "+91 92112 69021". */
export function prettyPhone(p: string): string {
  const ten = p.replace(/\D/g, '').slice(-10);
  return ten.length === 10 ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : p;
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/**
 * Print just the bill (the browser offers "Save as PDF"). The app scrolls inside
 * its own boxes, so a copy of the bill is put straight on the page for printing.
 */
export function printBill() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const bill = document.querySelector('[data-bill]');
  if (!bill) return;
  if (!document.getElementById('akr-print-style')) {
    const style = document.createElement('style');
    style.id = 'akr-print-style';
    style.textContent =
      '#akr-print{display:none}' +
      '@media print{html,body{height:auto!important;overflow:visible!important;background:#fff!important}' +
      'body>*:not(#akr-print){display:none!important}#akr-print{display:block!important}' +
      '#akr-print [data-bill]{border:none!important;box-shadow:none!important;max-width:none!important;margin:0!important}' +
      '@page{size:A4;margin:12mm}}';
    document.head.appendChild(style);
  }
  document.getElementById('akr-print')?.remove();
  const copy = document.createElement('div');
  copy.id = 'akr-print';
  copy.innerHTML = bill.outerHTML;
  document.body.appendChild(copy);
  const done = () => {
    copy.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

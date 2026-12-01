const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function rupees(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return '₹' + inr.format(Number(value));
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) +
    ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function timeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

import { supabase } from './supabase';

/** Customers log in with mobile + password; the account's email is made from the number. */
export function tenDigits(input: string): string {
  return input.replace(/\D/g, '').slice(-10);
}

export function phoneEmail(digits: string): string {
  return `91${digits}@customers.akmobifix.in`;
}

/** The customer's 10-digit mobile from their session, if they logged in by phone. */
export function sessionPhone(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined): string {
  const meta = user?.user_metadata?.phone;
  if (typeof meta === 'string') return tenDigits(meta);
  const m = user?.email?.match(/^91(\d{10})@customers\.akmobifix\.in$/);
  return m ? m[1] : '';
}

export async function signUp(phone: string, password: string, name: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('signup', { body: { phone, password, name } });
  if (error) {
    // The function puts a readable message in the body.
    const ctx = (error as { context?: Response }).context;
    try {
      const body = ctx ? await ctx.json() : null;
      if (body?.error) return String(body.error);
    } catch {
      /* fall through */
    }
    return error.message;
  }
  if (data?.error) return String(data.error);
  return null;
}

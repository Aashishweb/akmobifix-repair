// Creates an account from a mobile number and password, for customers and crew
// (crew are then added by the admin), so people can log in without an SMS service. Accounts use an internal email made from
// the number (no email is ever sent to it). Swap to SMS OTP later if wanted.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });

  let input: { phone?: unknown; password?: unknown; name?: unknown };
  try {
    input = await req.json();
  } catch {
    return reply(400, { error: 'Bad request' });
  }
  const digits = String(input.phone ?? '').replace(/\D/g, '').slice(-10);
  const password = String(input.password ?? '');
  const name = String(input.name ?? '').trim().slice(0, 80);
  if (!/^[6-9]\d{9}$/.test(digits)) return reply(400, { error: 'Enter a valid 10-digit mobile number.' });
  if (password.length < 6 || password.length > 72) return reply(400, { error: 'Password must be at least 6 characters.' });
  if (!name) return reply(400, { error: 'Enter your name.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const phone = '+91' + digits;
  const { error } = await admin.auth.admin.createUser({
    email: `91${digits}@customers.akmobifix.in`,
    password,
    email_confirm: true,
    user_metadata: { phone, name },
  });
  if (error) {
    const taken = /already|registered|exists/i.test(error.message);
    return reply(taken ? 409 : 400, {
      error: taken ? 'This number already has an account. Please log in.' : error.message,
    });
  }
  return reply(200, { ok: true });
});

// Fonction serveur Supabase : vérifie un paiement iMoney Encaissement et active l'abonnement Pro.
//
// Appelée par :
//   1. le navigateur (callback du SDK et page « Mon compte » au retour du paiement) ;
//   2. le webhook iMoney (en-tête Secret-Hash).
// Dans tous les cas, le statut est relu auprès de l'API iMoney avec la clé secrète :
// ni la redirection, ni le callback, ni le webhook ne suffisent seuls à activer un compte.
//
// Secrets à définir (supabase secrets set …) :
//   IPAY_SECRET_KEY      clé secrète marchand (sk_…)
//   IPAY_ENV             live (défaut) ou sandbox
//   IPAY_WEBHOOK_SECRET  valeur « Hash secret » saisie dans le tableau de bord iMoney
// Déploiement : supabase functions deploy ipay --no-verify-jwt

import { createClient } from 'jsr:@supabase/supabase-js@2';

const IPAY_SECRET_KEY = Deno.env.get('IPAY_SECRET_KEY') ?? '';
const IPAY_ENV = Deno.env.get('IPAY_ENV') ?? 'live';
const WEBHOOK_SECRET = Deno.env.get('IPAY_WEBHOOK_SECRET') ?? '';
const REF_RE = /^KA-[0-9A-F]{24}$/;

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Cherche notre référence (KA-…) n'importe où dans le corps reçu, quel que soit son format. */
function findRef(v: unknown, depth = 0): string | null {
  if (typeof v === 'string') return REF_RE.test(v.trim()) ? v.trim() : null;
  if (v && typeof v === 'object' && depth < 5) {
    for (const x of Object.values(v as Record<string, unknown>)) {
      const r = findRef(x, depth + 1);
      if (r) return r;
    }
  }
  return null;
}

/** Comparaison en temps constant. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function fetchIpayStatus(reference: string) {
  const res = await fetch(`https://i-pay.money/api/v1/payments/${encodeURIComponent(reference)}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${IPAY_SECRET_KEY}`,
      'Ipay-Target-Environment': IPAY_ENV,
      'Ipay-Payment-Type': 'mobile',
    },
  });
  if (res.status === 404) return { status: 'initiated' }; // pas encore créé côté iMoney
  if (!res.ok) throw new Error(`API iMoney : HTTP ${res.status}`);
  const body = await res.json();
  return (body?.data ?? body) as Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  if (!IPAY_SECRET_KEY) return json({ error: 'IPAY_SECRET_KEY non configurée' }, 500);

  const raw = await req.text();
  let body: unknown = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = Object.fromEntries(new URLSearchParams(raw)); }

  // Webhook iMoney : le Secret-Hash doit correspondre exactement
  const secretHash = req.headers.get('secret-hash');
  if (secretHash !== null && (!WEBHOOK_SECRET || !safeEqual(secretHash, WEBHOOK_SECRET))) {
    return json({ error: 'Secret-Hash invalide' }, 401);
  }

  const reference = findRef(body) ?? findRef(new URL(req.url).searchParams.get('reference'));
  if (!reference) return json({ ok: true, ignored: 'aucune référence Kayan Aiki' });

  // La référence doit exister chez nous avant d'interroger iMoney
  const { data: row, error: rowErr } = await sb.from('pro_payments').select('status, applied').eq('reference', reference).maybeSingle();
  if (rowErr) return json({ ok: false, error: rowErr.message }, 500);
  if (!row) return json({ ok: true, ignored: 'référence inconnue' });
  if (row.applied) return json({ ok: true, status: 'succeeded', applied: true, reference });

  let d: Record<string, unknown>;
  try {
    d = await fetchIpayStatus(reference);
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 502);
  }

  const status = String(d.status ?? 'initiated');
  const { data, error } = await sb.rpc('apply_pro_payment', {
    p_reference: reference,
    p_status: ['initiated', 'pending', 'succeeded', 'failed', 'refunded'].includes(status) ? status : 'pending',
    p_amount: d.amount != null ? Number(d.amount) : null,
    p_provider_ref: (d.reference as string) ?? null,
    p_msisdn: (d.msisdn as string) ?? null,
    p_method: (d.payment_method as string) ?? null,
  });
  if (error) return json({ ok: false, error: error.message }, 500);
  return json({ ...(data as object), reference });
});

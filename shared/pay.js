// Vérification d'un paiement Pro en ligne auprès de la fonction serveur (qui interroge iMoney).
import { PAY_FUNCTION_URL, SUPABASE_ANON_KEY } from './config.js';

export async function verifyPayment(reference) {
  const res = await fetch(PAY_FUNCTION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    body: JSON.stringify({ reference }),
  });
  return res.json().catch(() => ({ ok: false }));
}

/** Interroge régulièrement jusqu'à un statut définitif. Renvoie le dernier résultat. */
export async function pollPayment(reference, { every = 5000, tries = 24, onTick } = {}) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      last = await verifyPayment(reference);
      onTick?.(last);
      if (last?.applied || ['failed', 'refunded'].includes(last?.status)) return last;
    } catch (e) {
      console.warn(e);
    }
    await new Promise((r) => setTimeout(r, every));
  }
  return last;
}

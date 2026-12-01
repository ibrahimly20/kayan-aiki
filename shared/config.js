// Configuration commune à tout le portail.
export const BRAND = 'Kayan Aiki';

// Remplacez ces deux valeurs par celles de votre projet Supabase (Project Settings → API).
// La clé "anon" est publique par conception : la sécurité repose sur les règles RLS
// de supabase/schema.sql. Ne mettez JAMAIS la clé "service_role" ici.
export const SUPABASE_URL = 'https://tshqwoosoucpqnikhkam.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_usnDcjLc7bxeIyPBbxyV6A_Mr0FdSYQ';

// Indicatif ajouté aux numéros locaux à 8 chiffres pour WhatsApp (227 = Niger)
export const DEFAULT_COUNTRY_CODE = '227';

// Contact pour les abonnements Pro
export const SUPPORT_WHATSAPP = '22799735615';
export const SUPPORT_WHATSAPP_DISPLAY = '+227 99 73 56 15';

// Paiement direct (en plus du paiement en ligne)
export const DIRECT_PAYMENT_METHODS = ['Nita', 'Amana', 'MyNita', 'AmanaTa', 'iMoney Finance', 'Airtel Money'];

// Paiement en ligne iMoney Encaissement (clé PUBLIQUE uniquement ;
// la clé secrète se configure côté serveur : voir supabase/functions/ipay)
export const IPAY_PUBLIC_KEY = 'pk_918c4d1aa8304ad5890349e6cf1f7a32';
export const IPAY_ENV = 'live';
export const PAY_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/ipay`;

// Prix affiché si les réglages en ligne ne sont pas accessibles
export const DEFAULT_PRO_PRICE = 2000;

// Essais par outil et par jour SANS compte (comptés sur l'appareil).
// Avec un compte gratuit, la limite est comptée par le serveur et se règle dans l'administration.
export const ANON_DAILY_TRIALS = 1;
// Limite par défaut affichée si le serveur est injoignable
export const DEFAULT_FREE_DAILY_USES = 3;

// Visite guidée des nouveaux utilisateurs : accueil, profil, objectifs, outils conseillés.
import { getAccount, getSettings, esc, icon, hydrateIcons, ROOT, toast } from './account.js';

const GOALS = [
  { key: 'facturo', ic: 'receipt', label: 'Faire mes factures et devis', href: 'facturo/', hint: 'Facturo' },
  { key: 'caisse', ic: 'bag', label: 'Gérer ma boutique et mon stock', href: 'caisse/', hint: 'Caisse et stock' },
  { key: 'scanner', ic: 'scan', label: 'Scanner des documents en PDF', href: 'scanner/', hint: 'Scanner' },
  { key: 'photo-identite', ic: 'idcard', label: 'Photo d’identité ou de formulaire', href: 'photo-identite/', hint: 'Photo d’identité' },
  { key: 'documents', ic: 'file', label: 'CV, lettres, reçus, courriers', href: 'documents/', hint: 'Documents' },
  { key: 'studio', ic: 'studio', label: 'Créer affiches et faire-part', href: 'studio/', hint: 'Studio' },
  { key: 'pdf', ic: 'layers', label: 'Fusionner, signer ou compresser des PDF', href: 'pdf/', hint: 'Outils PDF' },
  { key: 'portfolio', ic: 'globe', label: 'Avoir mon site personnel', href: 'portfolio/', hint: 'Portfolio' },
];
const DEFAULTS = ['scanner', 'photo-identite', 'documents'];

const store = (id) => `ka-onb-${id}`;
const sbp = () => import('./supabase.js').then((m) => m.sb);

async function markDone(user, extra = {}) {
  try { localStorage.setItem(store(user.id), '1'); } catch { /* ignoré */ }
  try { await (await sbp()).auth.updateUser({ data: { onboarded: true, ...extra } }); } catch { /* sera réessayé plus tard */ }
}

/** Affiche la visite aux comptes récents qui ne l'ont pas encore faite. */
export async function maybeOnboard() {
  const acc = await getAccount();
  const u = acc.user;
  if (!u || acc.suspended || u.user_metadata?.onboarded) return;
  try { if (localStorage.getItem(store(u.id)) || sessionStorage.getItem('ka-onb-later')) return; } catch { return; }
  if (Date.now() - Date.parse(u.created_at) > 14 * 864e5) return; // les anciens comptes n'ont pas besoin de la visite
  openOnboarding();
}

export async function openOnboarding({ force = false } = {}) {
  const acc = await getAccount();
  const user = acc.user;
  if (!user || document.querySelector('.ob')) return;
  const s = await getSettings();
  const md = user.user_metadata || {};
  const state = { step: 0, name: md.full_name || '', phone: md.phone || '', goals: new Set(md.goals || []) };
  const first = (state.name || user.email.split('@')[0]).split(/\s+/)[0];
  const STEPS = 4;
  const uses = s.free_daily_tool_uses ?? 3;
  const refOn = Number(s.referral_invitee_days) > 0 || Number(s.referral_referrer_days) > 0;

  const el = document.createElement('div');
  el.className = 'ob';
  el.innerHTML = '<div class="ob-box" role="dialog" aria-modal="true" aria-labelledby="ob-t"></div>';
  document.body.append(el);
  document.body.style.overflow = 'hidden';
  const box = el.firstElementChild;
  const close = () => { el.remove(); document.body.style.overflow = ''; };

  const dots = () => `<div class="ob-dots" aria-label="Étape ${state.step + 1} sur ${STEPS}">${Array.from({ length: STEPS }, (_, i) => `<i class="${i === state.step ? 'on' : i < state.step ? 'done' : ''}"></i>`).join('')}</div>`;
  const nav = (next, label = 'Continuer') => `<div class="ob-nav">${state.step > 0 ? '<button class="btn" data-back type="button">Retour</button>' : '<span></span>'}<button class="btn primary" data-next type="button">${next ? label : 'Terminer'}</button></div>`;

  const pick = () => {
    const keys = [...state.goals];
    const list = (keys.length ? keys : DEFAULTS).map((k) => GOALS.find((g) => g.key === k)).filter(Boolean).slice(0, 5);
    return list;
  };

  function draw() {
    let h = '';
    if (state.step === 0) {
      h = `<div class="ob-hero">${icon('star')}</div><h2 id="ob-t">Bienvenue ${esc(first)} !</h2>
        <p>Votre compte est prêt. Voici l’essentiel pour bien démarrer, en moins d’une minute.</p>
        <ul class="ob-list">
          <li>${icon('check')}<span><b>${uses} utilisations par jour</b> de chaque outil, gratuitement.</span></li>
          <li>${icon('lock')}<span>Vos fichiers restent sur votre téléphone, rien n’est envoyé.</span></li>
          <li>${icon('star')}<span><b>Pro</b> retire les limites : ${new Intl.NumberFormat('fr-FR').format(s.pro_monthly_price)} FCFA par mois.</span></li>
        </ul>${nav(true, 'C’est parti')}`;
    } else if (state.step === 1) {
      h = `<h2 id="ob-t">Faisons connaissance</h2><p>Ces informations servent à personnaliser votre espace et à vous aider si besoin. Vous pouvez les modifier plus tard.</p>
        <form class="ob-form" id="ob-f"><label>Prénom et nom<input name="name" value="${esc(state.name)}" autocomplete="name"></label>
        <label><span>Numéro WhatsApp <span class="opt">(facultatif)</span></span><input name="phone" type="tel" value="${esc(state.phone)}" inputmode="tel" autocomplete="tel" placeholder="99 73 56 15"></label></form>${nav(true)}`;
    } else if (state.step === 2) {
      h = `<h2 id="ob-t">Que voulez-vous faire en premier ?</h2><p>Choisissez une ou plusieurs options, nous vous proposons les bons outils.</p>
        <div class="ob-goals">${GOALS.map((g) => `<button type="button" class="ob-goal${state.goals.has(g.key) ? ' on' : ''}" data-goal="${g.key}" aria-pressed="${state.goals.has(g.key)}"><span class="ic-wrap">${icon(g.ic)}</span><span>${g.label}</span></button>`).join('')}</div>${nav(true)}`;
    } else {
      const list = pick();
      h = `<h2 id="ob-t">Vos outils pour démarrer</h2><p>${state.goals.size ? 'Voici ce qu’il vous faut.' : 'Voici les outils les plus utilisés.'} Touchez-en un pour l’ouvrir.</p>
        <div class="ob-tools">${list.map((g) => `<a class="ob-tool" href="${ROOT}${g.href}" data-go><span class="ic-wrap">${icon(g.ic)}</span><span><b>${g.hint}</b><small>${g.label}</small></span>${icon('chevronRight')}</a>`).join('')}</div>
        <ul class="ob-list tips"><li>${icon('phone')}<span>Ajoutez le site à votre écran d’accueil pour l’ouvrir comme une application.</span></li>
        ${refOn ? `<li>${icon('heart')}<span>Invitez un ami depuis « Mon compte » et gagnez des jours de Pro.</span></li>` : ''}</ul>${nav(false)}`;
    }
    box.innerHTML = `${dots()}<button class="ob-skip" type="button" data-skip>${force ? 'Fermer' : 'Passer'}</button>${h}`;
    hydrateIcons(box);
    box.querySelector('[data-next],input,button')?.focus?.();
  }

  const finish = async () => {
    close();
    if (!force || !md.onboarded) await markDone(user, { goals: [...state.goals], onboarding: 'completed' });
  };
  box.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.dataset.skip !== undefined) {
      if (force) return close();
      try { sessionStorage.setItem('ka-onb-later', '1'); } catch { /* ignoré */ }
      close();
      markDone(user, { onboarding: 'skipped' });
      return;
    }
    if (t.dataset.back !== undefined) { state.step--; return draw(); }
    if (t.dataset.goal) { const k = t.dataset.goal; state.goals.has(k) ? state.goals.delete(k) : state.goals.add(k); t.classList.toggle('on'); t.setAttribute('aria-pressed', state.goals.has(k)); return; }
    if (t.dataset.go !== undefined) { markDone(user, { goals: [...state.goals], onboarding: 'completed' }); return; }
    if (t.dataset.next !== undefined) {
      if (state.step === 1) {
        const f = box.querySelector('#ob-f');
        state.name = f.name.value.trim(); state.phone = f.phone.value.replace(/[^\d+]/g, '');
        if (state.name !== (md.full_name || '') || state.phone !== (md.phone || '')) {
          try { await (await sbp()).auth.updateUser({ data: { full_name: state.name, phone: state.phone } }); } catch { toast('Profil non enregistré, vous pourrez le refaire dans Mon compte.', true); }
        }
      }
      if (state.step === STEPS - 1) return finish();
      state.step++; draw();
    }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.querySelector('[data-skip]')?.click(); });
  draw();
}

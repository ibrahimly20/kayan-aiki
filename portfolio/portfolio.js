import { mountHeader, consumeUse, toast, downloadBlob, esc, icon, hydrateIcons, formatBytes } from '../shared/account.js';
import { makeZip } from '../shared/zip.js';
import { MODELS, ACCENTS, SAMPLE, SOCIAL_NAMES, pageHtml, fullCss, siteFiles, siteUrl, seoTitle, seoDesc, checks, drawOg, resizeImage, slug, cleanDomain, cleanUser } from './build.js';
import { steps } from './guide.js';

const TOOL = 'portfolio', KEY = 'ka-portfolio', KEY_DONE = 'ka-portfolio-done';
mountHeader({ title: 'Portfolio', tool: TOOL });
const $ = (s) => document.querySelector(s);
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- état ----------
const EMPTY = { ...clone(SAMPLE), name: '', title: '', tagline: '', about: '', city: '', skills: '', services: '', experience: '', projects: [], photo: '', photoAlt: '' };
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v) return { ...clone(SAMPLE), ...v, links: { ...SAMPLE.links, ...(v.links || {}) } }; } catch { /* ignoré */ }
  return clone(SAMPLE);
}
let P = load(), done = {};
try { done = JSON.parse(localStorage.getItem(KEY_DONE)) || {}; } catch { /* ignoré */ }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {
    try { localStorage.setItem(KEY, JSON.stringify({ ...P, photo: '', projects: P.projects.map((x) => ({ ...x, img: '' })) })); toast('Images trop lourdes pour la sauvegarde automatique : elles ne seront pas conservées.', true); } catch { /* ignoré */ }
  }
}
const get = (path) => path.split('.').reduce((o, k) => o?.[k], P);
function set(path, v) { const ks = path.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], P)[last] = v; }

// ---------- champs ----------
const field = (key, label, { type = 'text', hint = '', ph = '', area = false, rows } = {}) => `<label>${esc(label)}${area ? `<textarea data-k="${key}" ${rows ? `rows="${rows}"` : ''} placeholder="${esc(ph)}"></textarea>` : `<input data-k="${key}" type="${type}" placeholder="${esc(ph)}" autocomplete="off">`}${hint ? `<small>${hint}</small>` : ''}</label>`;
function renderContent() {
  $('#p-content').innerHTML = `
    <div class="card fields"><h2>Vous</h2>
      <div class="g2">${field('name', 'Nom complet', { ph: 'Prénom Nom' })}${field('title', 'Métier ou titre', { ph: 'Développeur web' })}</div>
      ${field('tagline', 'Phrase d’accroche', { hint: 'Une phrase sous votre nom.', ph: 'Je crée des sites rapides pour…' })}
      <div class="g2">${field('city', 'Ville, pays', { ph: 'Niamey, Niger' })}
      <label>Langue du site<select data-k="lang"><option value="fr">Français</option><option value="en">English</option></select></label></div>
      <div class="imgrow"><img class="thumb" id="ph-th" alt="" hidden><label class="btn sm" style="margin:0">Choisir une photo<input id="ph-file" type="file" accept="image/*" hidden></label><button class="btn sm" id="ph-del" type="button" hidden>Retirer</button></div>
      ${field('photoAlt', 'Description de la photo (texte alternatif)', { hint: 'Ex. : portrait de Amadou souriant, en chemise blanche.' })}
    </div>
    <div class="card fields"><h2>À propos et compétences</h2>
      ${field('about', 'À propos de vous', { area: true, rows: 6, hint: 'Laissez une ligne vide pour changer de paragraphe. Visez au moins 150 caractères.' })}
      ${field('skills', 'Compétences', { area: true, rows: 4, hint: 'Une par ligne.' })}
      ${field('services', 'Services proposés', { area: true, rows: 4, hint: 'Une ligne par service : <code>Titre | description</code>' })}
      ${field('experience', 'Parcours', { area: true, rows: 4, hint: 'Une ligne par étape : <code>Dates | Poste | Lieu | description</code>' })}
    </div>
    <div class="card fields"><h2>Réalisations</h2><div id="projs"></div><button class="btn" id="add-pj" type="button"><span data-icon="plus"></span>Ajouter une réalisation</button></div>
    <div class="card fields"><h2>Contact</h2>
      <div class="g2">${field('email', 'Email', { type: 'email' })}${field('phone', 'Téléphone', { type: 'tel', ph: '+227 90 00 00 00' })}</div>
      ${field('whatsapp', 'WhatsApp', { type: 'tel', ph: '+227 90 00 00 00', hint: 'Avec l’indicatif du pays. Un bouton « Écrire sur WhatsApp » sera ajouté.' })}
      ${field('cv', 'Lien vers votre CV (facultatif)', { type: 'url', ph: 'https://…', hint: 'Un lien PDF ou Drive. Vous pouvez créer votre CV avec l’outil Documents.' })}
    </div>
    <div class="row"><button class="btn" id="to-sample" type="button">Remettre l’exemple</button><button class="btn danger" id="to-empty" type="button">Tout vider</button><span style="flex:1"></span><button class="btn primary" data-go="model" type="button">Suite : choisir un modèle</button></div>`;
  renderProjects();
}
function renderProjects() {
  const box = $('#projs'); if (!box) return;
  box.innerHTML = P.projects.map((x, i) => `<div class="proj" data-i="${i}"><header><span>Réalisation ${i + 1}</span><button class="btn sm danger" data-del="${i}" type="button">Supprimer</button></header>
    <div class="g2"><label>Titre<input data-p="title" value="${esc(x.title)}"></label><label>Étiquettes<input data-p="tags" value="${esc(x.tags)}" placeholder="Site web, WhatsApp"></label></div>
    <label>Description<textarea data-p="desc" rows="2">${esc(x.desc)}</textarea></label>
    <label>Lien du projet (facultatif)<input data-p="url" type="url" value="${esc(x.url)}" placeholder="https://…"></label>
    <div class="imgrow">${x.img ? `<img class="thumb" src="${x.img}" alt="">` : ''}<label class="btn sm" style="margin:0">${x.img ? 'Changer l’image' : 'Ajouter une image'}<input data-pimg="${i}" type="file" accept="image/*" hidden></label>${x.img ? `<button class="btn sm" data-pimgdel="${i}" type="button">Retirer</button>` : ''}</div>
    <label>Description de l’image (texte alternatif)<input data-p="alt" value="${esc(x.alt)}" placeholder="Capture d’écran de la page d’accueil du site…"></label></div>`).join('') || '<p class="small muted">Aucune réalisation pour l’instant. Montrer 2 à 6 travaux rassure les visiteurs.</p>';
  $('#add-pj').hidden = P.projects.length >= 6; hydrateIcons(box);
}

function renderModel() {
  $('#p-model').innerHTML = `<div class="card"><h2>Modèle</h2><div class="models" id="mlist">${MODELS.map((m) => `<button type="button" data-m="${m.id}" class="${P.model === m.id ? 'on' : ''}"><div class="th"><iframe title="Aperçu ${esc(m.label)}" tabindex="-1" sandbox></iframe></div><b>${esc(m.label)}</b><span>${esc(m.note)}</span></button>`).join('')}</div></div>
    <div class="card"><h2>Couleur principale</h2><div class="sw" id="sw">${ACCENTS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="Couleur ${c}" class="${P.accent === c ? 'on' : ''}"></button>`).join('')}<label style="margin:0;display:flex;align-items:center;gap:.4rem;font-size:.85rem">Autre <input type="color" id="accent-c" value="${P.accent}"></label></div>
    <p class="small muted" style="margin-top:.7rem">Le contraste du texte est ajusté automatiquement pour rester lisible.</p></div>
    <div class="row"><button class="btn" data-go="content" type="button">Retour</button><span style="flex:1"></span><button class="btn primary" data-go="seo" type="button">Suite : SEO et réseaux</button></div>`;
  thumbs();
}
let thTimer;
function thumbs() {
  clearTimeout(thTimer);
  thTimer = setTimeout(() => {
    document.querySelectorAll('#mlist button').forEach((b) => {
      const q = { ...P, model: b.dataset.m }, f = b.querySelector('iframe'); if (f) f.srcdoc = inline(q);
    });
  }, 150);
}

function renderSeo() {
  const net = Object.keys(SOCIAL_NAMES).map((k) => field(`links.${k}`, SOCIAL_NAMES[k], { type: 'url', ph: 'https://…' })).join('');
  $('#p-seo').innerHTML = `
    <div class="card fields"><h2>Adresse du site</h2>
      ${field('github', 'Nom d’utilisateur GitHub', { ph: 'amadou', hint: 'Votre site sera sur <code id="u-gh"></code>. Pas encore de compte ? Le guide (étape 4) vous explique comment en créer un.' })}
      ${field('domain', 'Nom de domaine personnalisé (facultatif)', { ph: 'amadou-issoufou.com', hint: 'À remplir seulement si vous en avez un ou si vous voulez en acheter un. Le guide explique la configuration.' })}
    </div>
    <div class="card fields"><h2>Google</h2>
      <label>Titre dans Google <span class="cnt" id="c-t"></span><input data-k="seoTitle" placeholder="Laissez vide pour utiliser nom et métier" maxlength="90"></label>
      <label>Description dans Google <span class="cnt" id="c-d"></span><textarea data-k="seoDesc" rows="3" placeholder="Laissez vide pour utiliser votre phrase d’accroche"></textarea></label>
      <div class="serp" aria-label="Aperçu Google"><div class="u" id="s-u"></div><div class="t" id="s-t"></div><div class="d" id="s-d"></div></div>
      ${field('keywords', 'Mots-clés', { hint: 'Séparés par des virgules. Ex. : développeur web Niamey, création de site Niger', ph: '' })}
      ${field('gsc', 'Code de vérification Google (facultatif)', { hint: 'Fourni par Google Search Console. Voir le guide.' })}
      <label class="inline"><input type="checkbox" data-k="index"> Autoriser Google à référencer le site</label>
    </div>
    <div class="card fields"><h2>Partage sur les réseaux</h2>
      <p class="small muted">Image de partage générée automatiquement à partir de votre photo, de votre nom et de la couleur du modèle (WhatsApp, Facebook, LinkedIn, X).</p>
      <div class="og"><canvas id="og" width="1200" height="630"></canvas><div><b id="o-t"></b><br><small id="o-h"></small></div></div>
      ${field('ogAlt', 'Description de l’image de partage', { hint: 'Laissez vide : « Nom, métier ».' })}
      ${field('twitter', 'Compte X / Twitter (facultatif)', { ph: '@votrenom' })}
      <h3 style="margin:1rem 0 .5rem">Vos profils</h3><div class="g2">${net}</div>
    </div>
    <div class="card"><h2>Contrôle du référencement</h2><div class="score"><b id="sc">0</b><div class="bar"><i id="sb"></i></div></div><ul class="chk" id="chk"></ul></div>
    <div class="row"><button class="btn" data-go="model" type="button">Retour</button><span style="flex:1"></span><button class="btn primary" data-go="publish" type="button">Suite : mise en ligne</button></div>`;
}
let ogTimer;
function seoLive() {
  if (!$('#c-t')) return;
  const t = seoTitle(P), d = seoDesc(P), url = siteUrl(P) || 'https://votre-nom.github.io/';
  $('#c-t').textContent = `${t.length}/60`; $('#c-t').classList.toggle('bad', t.length > 60 || t.length < 25);
  $('#c-d').textContent = `${d.length}/160`; $('#c-d').classList.toggle('bad', d.length > 160 || d.length < 70);
  $('#s-u').textContent = url.replace(/\/$/, '').replace('https://', 'https://'); $('#s-t').textContent = t.slice(0, 62); $('#s-d').textContent = d.slice(0, 160);
  $('#o-t').textContent = t; $('#o-h').textContent = url.replace(/^https:\/\//, '').replace(/\/$/, '');
  $('#u-gh').textContent = `https://${cleanUser(P.github).toLowerCase() || 'votre-nom'}.github.io/`;
  const c = checks(P); $('#sc').textContent = c.score; $('#sb').style.width = `${c.score}%`;
  $('#chk').innerHTML = c.list.map((x) => `<li class="${x.lvl}"><span class="d"></span><div><b>${esc(x.label)}</b><small>${esc(x.tip)}</small></div></li>`).join('');
  clearTimeout(ogTimer); ogTimer = setTimeout(() => drawOg(P, $('#og')), 200);
}

function renderPublish() {
  const list = steps(P), n = list.filter((s) => done[s.id]).length;
  $('#p-publish').innerHTML = `<div class="card"><h2>Publier gratuitement sur GitHub Pages</h2>
    <p>${n} étape${n > 1 ? 's' : ''} sur ${list.length} terminée${n > 1 ? 's' : ''}. Comptez 20 à 30 minutes la première fois. Les étapes 1 à 6 suffisent pour mettre le site en ligne.</p><div class="bar"><i style="width:${(n / list.length) * 100}%"></i></div>
    ${!siteUrl(P) ? '<p class="small" style="color:var(--warn)">Renseignez votre nom d’utilisateur GitHub dans l’étape 3 pour personnaliser les adresses ci-dessous.</p>' : ''}
    <div class="row" style="margin-top:.8rem"><button class="btn primary" id="dl2" type="button"><span data-icon="download"></span>Télécharger le site (ZIP)</button><button class="btn" data-go="seo" type="button">Modifier le SEO</button></div></div>
    <div class="steps" id="gsteps">${list.map((s, i) => `<details data-id="${s.id}" class="${done[s.id] ? 'done' : ''}"><summary><span class="n">${done[s.id] ? icon('check') : i + 1}</span>${esc(s.title)}</summary><div class="in">${s.body}<label class="done-row"><input type="checkbox" data-done="${s.id}" ${done[s.id] ? 'checked' : ''}> Étape terminée</label></div></details>`).join('')}</div>`;
  hydrateIcons($('#p-publish'));
}

// ---------- aperçu ----------
function inline(p) {
  let h = pageHtml(p).replace('<link rel="stylesheet" href="style.css">', `<style>${fullCss(p)}</style>`);
  if (/^data:image/.test(p.photo || '')) h = h.replace('src="photo.jpg"', `src="${p.photo}"`);
  p.projects.forEach((x, i) => { if (/^data:image/.test(x.img || '')) h = h.replace(`src="projet-${i + 1}.jpg"`, `src="${x.img}"`); });
  return h;
}
let pvTimer;
function refresh() { clearTimeout(pvTimer); pvTimer = setTimeout(() => { $('#pv').srcdoc = inline(P); }, 220); }
function changed({ thumbs: t = false } = {}) { save(); refresh(); seoLive(); if (t) thumbs(); }

// ---------- liaison des champs ----------
function syncInputs() {
  document.querySelectorAll('[data-k]').forEach((el) => { const v = get(el.dataset.k); if (el.type === 'checkbox') el.checked = v !== false; else el.value = v ?? ''; });
  const th = $('#ph-th'); if (th) { th.hidden = !P.photo; th.src = P.photo || ''; $('#ph-del').hidden = !P.photo; }
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.k) { set(el.dataset.k, el.type === 'checkbox' ? el.checked : el.value); changed(); if (el.dataset.k === 'github' || el.dataset.k === 'domain') renderPublishIfOpen(); }
  else if (el.dataset.p) { const i = Number(el.closest('.proj').dataset.i); P.projects[i][el.dataset.p] = el.value; changed(); }
  else if (el.id === 'accent-c') { P.accent = el.value; document.querySelectorAll('#sw button').forEach((b) => b.classList.remove('on')); changed({ thumbs: true }); }
});
function renderPublishIfOpen() { /* le guide se régénère à l'ouverture de l'étape */ }
document.addEventListener('change', async (e) => {
  const el = e.target;
  try {
    if (el.id === 'ph-file' && el.files[0]) { P.photo = await resizeImage(el.files[0], 600, 600); syncInputs(); changed(); }
    else if (el.dataset.pimg !== undefined && el.files[0]) { const i = Number(el.dataset.pimg); P.projects[i].img = await resizeImage(el.files[0], 800, 500); renderProjects(); changed(); }
    else if (el.dataset.done) { done[el.dataset.done] = el.checked; try { localStorage.setItem(KEY_DONE, JSON.stringify(done)); } catch { /* ignoré */ } const open = [...document.querySelectorAll('#gsteps details[open]')].map((d) => d.dataset.id); renderPublish(); open.forEach((id) => { const d = document.querySelector(`#gsteps details[data-id="${id}"]`); if (d) d.open = true; }); }
    else if (el.dataset.k === 'lang') { changed({ thumbs: true }); }
  } catch (err) { console.error(err); toast('Cette image n’a pas pu être lue.', true); }
  if (el.type === 'file') el.value = '';
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  if (b.dataset.m) { P.model = b.dataset.m; document.querySelectorAll('#mlist button').forEach((x) => x.classList.toggle('on', x === b)); changed(); }
  else if (b.dataset.c) { P.accent = b.dataset.c; $('#accent-c').value = b.dataset.c; document.querySelectorAll('#sw button').forEach((x) => x.classList.toggle('on', x === b)); changed({ thumbs: true }); }
  else if (b.id === 'add-pj') { P.projects.push({ title: '', desc: '', url: '', tags: '', img: '', alt: '' }); renderProjects(); save(); }
  else if (b.dataset.del !== undefined) { P.projects.splice(Number(b.dataset.del), 1); renderProjects(); changed(); }
  else if (b.dataset.pimgdel !== undefined) { P.projects[Number(b.dataset.pimgdel)].img = ''; renderProjects(); changed(); }
  else if (b.id === 'ph-del') { P.photo = ''; syncInputs(); changed(); }
  else if (b.id === 'to-sample') { if (confirm('Remplacer vos informations par l’exemple ?')) { P = { ...clone(SAMPLE), model: P.model, accent: P.accent, github: P.github, domain: P.domain }; renderContent(); syncInputs(); changed(); } }
  else if (b.id === 'to-empty') { if (confirm('Tout effacer ? Cette action est définitive.')) { P = { ...clone(EMPTY), model: P.model, accent: P.accent, github: P.github, domain: P.domain }; renderContent(); syncInputs(); changed(); } }
  else if (b.dataset.copy) { try { await navigator.clipboard.writeText(b.dataset.copy); const t = b.textContent; b.textContent = 'Copié'; setTimeout(() => { b.textContent = t; }, 1200); } catch { toast('Copie impossible : sélectionnez la valeur à la main.', true); } }
  else if (b.id === 'dl' || b.id === 'dl2') download();
  else if (b.dataset.d) { $('#frame').classList.toggle('mob', b.dataset.d === 'mob'); document.querySelectorAll('#dev button').forEach((x) => x.classList.toggle('active', x === b)); }
});

// ---------- navigation ----------
function go(step) {
  document.querySelectorAll('#steps button').forEach((b) => b.classList.toggle('active', b.dataset.step === step));
  ['content', 'model', 'seo', 'publish'].forEach((s) => { $(`#p-${s}`).hidden = s !== step; });
  $('#dg').classList.toggle('solo', step === 'publish');
  if (step === 'model') { renderModel(); } if (step === 'seo') { syncInputs(); seoLive(); } if (step === 'publish') renderPublish();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$('#steps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) go(b.dataset.step); });

// ---------- téléchargement ----------
async function download() {
  const problems = checks(P).list.filter((x) => x.lvl === 'bad');
  if (!P.name.trim()) return toast('Renseignez au moins votre nom.', true);
  if (problems.length && !confirm(`Certains points importants sont à corriger :\n\n- ${problems.map((x) => x.label).join('\n- ')}\n\nTélécharger quand même ?`)) return;
  if (!(await consumeUse(TOOL))) return;
  const msg = $('#msg'); msg.textContent = 'Création du site…';
  try {
    const files = await siteFiles(P), z = makeZip(files), name = `${slug(P.name) || 'portfolio'}-site.zip`;
    downloadBlob(z, name); msg.textContent = `${name} : ${files.length} fichiers, ${formatBytes(z.size)}. Extrayez-le puis suivez l’étape 4.`;
  } catch (e) { console.error(e); msg.textContent = 'Le site n’a pas pu être créé.'; }
}

renderContent(); renderSeo(); syncInputs(); refresh(); hydrateIcons(document);
const q = new URLSearchParams(location.search).get('step'); if (q) go(q);

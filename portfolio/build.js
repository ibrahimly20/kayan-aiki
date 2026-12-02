// Génération du site portfolio : HTML sémantique, CSS par modèle, SEO, fichiers pour GitHub Pages.
import { esc } from '../shared/account.js';

export const MODELS = [
  { id: 'epure', label: 'Épure', note: 'Clair, grand titre, sobre' },
  { id: 'nuit', label: 'Nuit', note: 'Sombre, cartes arrondies' },
  { id: 'editorial', label: 'Éditorial', note: 'Serif, filets, magazine' },
  { id: 'vitrine', label: 'Vitrine', note: 'Bandeau de couleur, cartes' },
];
export const ACCENTS = ['#087443', '#1d4ed8', '#be123c', '#6d28d9', '#c2410c', '#0f766e'];

export const SAMPLE = {
  name: 'Amadou Issoufou', title: 'Développeur web', tagline: 'Je crée des sites rapides et clairs pour les entreprises de Niamey.',
  about: 'Développeur web basé à Niamey, je conçois des sites et des applications simples à utiliser, même avec une connexion lente.\n\nJe travaille avec des commerces, des associations et des indépendants qui veulent être trouvés en ligne.',
  city: 'Niamey, Niger', email: '', phone: '', whatsapp: '', photo: '', photoAlt: '',
  skills: 'HTML et CSS\nJavaScript\nWordPress\nDesign d’interface\nRéférencement (SEO)',
  services: 'Site vitrine | Un site clair pour présenter votre activité et être trouvé sur Google.\nBoutique en ligne | Catalogue, panier et commande par WhatsApp.\nFormation | Initiation au numérique pour vos équipes.',
  projects: [
    { title: 'Site d’un restaurant', desc: 'Menu, horaires et réservation par WhatsApp. Chargement en moins de deux secondes.', url: '', tags: 'Site vitrine, WhatsApp', img: '', alt: '' },
    { title: 'Catalogue d’une boutique', desc: 'Catalogue de produits avec recherche et commande en un clic.', url: '', tags: 'Boutique, JavaScript', img: '', alt: '' },
  ],
  experience: '2022 - Aujourd’hui | Développeur indépendant | Niamey | Sites web et applications pour des PME.\n2019 - 2022 | Technicien informatique | Entreprise locale | Support, réseau et maintenance.',
  links: { linkedin: '', github: '', facebook: '', instagram: '', x: '', youtube: '', tiktok: '' },
  cv: '', lang: 'fr', model: 'epure', accent: '#087443',
  github: '', domain: '', seoTitle: '', seoDesc: '', keywords: '', twitter: '', index: true, gsc: '', ogAlt: '',
};

const T = {
  fr: { about: 'À propos', skills: 'Compétences', services: 'Services', projects: 'Réalisations', experience: 'Parcours', contact: 'Contact', skip: 'Aller au contenu', visit: 'Voir le projet', cv: 'Télécharger mon CV', wa: 'Écrire sur WhatsApp', mail: 'Envoyer un email', call: 'Appeler', intro: 'Une question, un projet ? Écrivez-moi.', rights: 'Tous droits réservés', home: 'Retour à l’accueil', lost: 'Cette page n’existe pas.', photo: 'Portrait de' , proj: 'Capture du projet' },
  en: { about: 'About', skills: 'Skills', services: 'Services', projects: 'Work', experience: 'Experience', contact: 'Contact', skip: 'Skip to content', visit: 'View project', cv: 'Download my résumé', wa: 'Message on WhatsApp', mail: 'Send an email', call: 'Call', intro: 'Got a question or a project? Get in touch.', rights: 'All rights reserved', home: 'Back to home', lost: 'This page does not exist.', photo: 'Portrait of', proj: 'Screenshot of' },
};
const SOCIAL = { linkedin: 'LinkedIn', github: 'GitHub', facebook: 'Facebook', instagram: 'Instagram', x: 'X', youtube: 'YouTube', tiktok: 'TikTok' };
export const SOCIAL_NAMES = SOCIAL;

const lines = (t) => String(t || '').split('\n').map((s) => s.trim()).filter(Boolean);
const paras = (t) => String(t || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
const digits = (s) => String(s || '').replace(/[^\d]/g, '');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const cleanDomain = (d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
export const cleanUser = (u) => String(u || '').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/[^A-Za-z0-9-]/g, '');

export function siteUrl(p) {
  const d = cleanDomain(p.domain), u = cleanUser(p.github);
  if (d) return `https://${d}/`;
  if (u) return `https://${u.toLowerCase()}.github.io/`;
  return '';
}
export const seoTitle = (p) => clean(p.seoTitle) || clean([p.name, p.title].filter(Boolean).join(' – '));
export const seoDesc = (p) => clean(p.seoDesc) || clean(p.tagline) || clean(paras(p.about)[0] || '').slice(0, 155);
export const hasPhoto = (p) => /^data:image/.test(p.photo || '');

// ---------- couleurs ----------
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const v = m ? m[1] : '087443'; return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)); };
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const lum = (rgb) => { const f = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
export function palette(accent, dark) {
  const a = hex(accent), bg = dark ? [11, 21, 17] : [255, 255, 255];
  let t = a.slice(), k = 0; while (contrast(t, bg) < 4.5 && k++ < 20) t = mix(t, dark ? [255, 255, 255] : [0, 0, 0], 0.12);
  return { accent: toHex(a), onAccent: contrast(a, [255, 255, 255]) >= 4.5 ? '#ffffff' : '#10201a', text: toHex(t), soft: toHex(mix(a, dark ? [11, 21, 17] : [255, 255, 255], dark ? 0.78 : 0.9)) };
}

// ---------- CSS ----------
const BASE = `*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;font-family:var(--font);color:var(--fg);background:var(--bg);line-height:1.65;font-size:1.0625rem;-webkit-font-smoothing:antialiased}
img{max-width:100%;height:auto;display:block}
a{color:var(--accent-text)}
h1,h2,h3{font-family:var(--head);line-height:1.15;margin:0}
p{margin:0 0 1rem}
.skip{position:absolute;left:-999px;top:0}
.skip:focus{left:1rem;top:1rem;z-index:99;background:#fff;color:#000;padding:.6rem 1rem;border-radius:8px}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.wrap{max-width:1040px;margin:0 auto;padding:0 1.25rem}
.top{position:sticky;top:0;z-index:20;background:var(--bg);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:3.6rem}
.brand{font-family:var(--head);font-weight:700;text-decoration:none;color:var(--fg);font-size:1.1rem}
.top nav{display:flex;gap:1.1rem;flex-wrap:wrap;justify-content:flex-end}
.top nav a{color:var(--muted);text-decoration:none;font-size:.92rem;font-weight:600}
.top nav a:hover{color:var(--accent-text)}
section{padding:4.2rem 0;scroll-margin-top:3.6rem}
section>.wrap>h2{font-size:clamp(1.6rem,4vw,2.1rem);margin-bottom:1.6rem}
.hero{padding:4.5rem 0 3.5rem}
.hero .wrap{display:grid;grid-template-columns:1fr auto;gap:2.5rem;align-items:center}
.hero h1{font-size:clamp(2.5rem,7vw,4.4rem);letter-spacing:-.02em}
.role{display:block;font-size:clamp(1.15rem,3vw,1.5rem);font-weight:600;color:var(--accent-text);letter-spacing:0;margin-top:.5rem}
.tag{font-size:1.2rem;color:var(--muted);max-width:34rem;margin:1.2rem 0 1.6rem}
.hero .photo{width:clamp(150px,26vw,280px);aspect-ratio:1;object-fit:cover;border-radius:50%}
.cta{display:flex;gap:.7rem;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:.5rem;padding:.8rem 1.25rem;border-radius:12px;font-weight:700;text-decoration:none;font-size:1rem;border:2px solid var(--accent);color:var(--accent-text);background:transparent}
.btn.fill{background:var(--accent);color:var(--on-accent)}
.btn:hover{filter:brightness(.94)}
.chips{display:flex;flex-wrap:wrap;gap:.6rem;list-style:none;margin:0;padding:0}
.chips li{padding:.45rem .95rem;border-radius:99px;background:var(--soft);font-weight:600;font-size:.95rem}
.about{display:grid;grid-template-columns:1.3fr 1fr;gap:2.5rem}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1.2rem;list-style:none;margin:0;padding:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.card h3{font-size:1.2rem;margin-bottom:.5rem}
.card .in{padding:1.2rem}
.card img{width:100%;aspect-ratio:16/10;object-fit:cover}
.card .meta{font-size:.88rem;color:var(--muted);margin:0 0 .8rem}
.card a.more{font-weight:700}
.line{list-style:none;margin:0;padding:0;display:grid;gap:1.4rem}
.line li{display:grid;grid-template-columns:11rem 1fr;gap:1.2rem}
.line .when{color:var(--muted);font-weight:600;font-size:.95rem}
.line h3{font-size:1.1rem}
.line p{margin:.2rem 0 0;color:var(--muted)}
.social{display:flex;gap:1rem;flex-wrap:wrap;margin-top:1.6rem;list-style:none;padding:0}
footer{padding:2rem 0;border-top:1px solid var(--line);color:var(--muted);font-size:.92rem}
.lost{min-height:70vh;display:grid;place-content:center;text-align:center;gap:1rem}
@media(max-width:720px){.hero .wrap,.about{grid-template-columns:1fr}.hero .photo{order:-1;width:150px}.line li{grid-template-columns:1fr;gap:.2rem}section{padding:3rem 0}.top nav{display:none}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;

const THEMES = {
  epure: (c) => `:root{--bg:#fff;--fg:#14201b;--muted:#56625c;--card:#fff;--line:#e3e8e4;--r:6px;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--head:var(--font);--accent:${c.accent};--accent-text:${c.text};--on-accent:${c.onAccent};--soft:${c.soft}}
.hero h1{font-weight:800}
section>.wrap>h2{padding-left:.9rem;border-left:5px solid var(--accent)}
.card{border-width:0;border-top:3px solid var(--accent);border-radius:0;background:#f7f9f7}
.hero .photo{border-radius:14px}`,
  nuit: (c) => `:root{--bg:#0b1511;--fg:#e8f0eb;--muted:#9fb3a8;--card:#12211a;--line:#223a2f;--r:18px;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--head:var(--font);--accent:${c.accent};--accent-text:${c.text};--on-accent:${c.onAccent};--soft:${c.soft}}
body{background:radial-gradient(900px 420px at 80% -80px,${c.accent}55,transparent 70%),#0b1511 no-repeat}
.top{background:#0b1511ee;backdrop-filter:blur(8px)}
.hero h1{font-weight:800}
.hero .photo{box-shadow:0 0 0 4px #0b1511,0 0 0 7px var(--accent)}
.chips li{background:transparent;border:1px solid var(--line);color:var(--fg)}
.btn{border-radius:99px}`,
  editorial: (c) => `:root{--bg:#f3f3ee;--fg:#111;--muted:#555;--card:transparent;--line:#111;--r:0;--font:Georgia,"Times New Roman",serif;--head:Georgia,"Times New Roman",serif;--accent:${c.accent};--accent-text:${c.text};--on-accent:${c.onAccent};--soft:#e7e7df}
.top{border-bottom:2px solid #111}
.top nav a{font-family:ui-sans-serif,system-ui,sans-serif;text-transform:none}
.hero{border-bottom:1px solid #111}
.hero h1{font-weight:400;font-style:italic;font-size:clamp(2.8rem,8vw,5.4rem)}
.hero .photo{border-radius:0;aspect-ratio:3/4;filter:grayscale(.15)}
section{border-bottom:1px solid #1113}
section>.wrap>h2{font-weight:400;font-style:italic;border-bottom:1px solid #111;padding-bottom:.5rem}
.card{border:0;border-top:1px solid #111}
.card .in{padding:1rem 0}
.chips li{border-radius:0;background:transparent;border:1px solid #111}
.btn{border-radius:0;font-family:ui-sans-serif,system-ui,sans-serif}
.line{counter-reset:n}`,
  vitrine: (c) => `:root{--bg:#f5f7f4;--fg:#14201b;--muted:#53605a;--card:#fff;--line:#dfe6e1;--r:22px;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--head:var(--font);--accent:${c.accent};--accent-text:${c.text};--on-accent:${c.onAccent};--soft:${c.soft}}
.top{background:var(--accent);border-color:transparent}
.top .brand,.top nav a{color:var(--on-accent)}
.hero{background:var(--accent);color:var(--on-accent);padding:4.5rem 0 5rem;border-radius:0 0 40px 40px}
.hero .role,.hero .tag{color:var(--on-accent);opacity:.92}
.hero .photo{border:6px solid #ffffff55}
.hero .btn{border-color:var(--on-accent);color:var(--on-accent)}
.hero .btn.fill{background:var(--on-accent);color:var(--accent)}
.card{box-shadow:0 10px 28px -16px #0b2a1e66;border:0}
.hero h1{font-weight:800}`,
};
export const cssFor = (p) => { const m = THEMES[p.model] ? p.model : 'epure'; return `${BASE}\n${THEMES[m](palette(p.accent, m === 'nuit'))}\n`; };

// ---------- HTML ----------
const imgFile = (i) => (i === 'photo' ? 'photo.jpg' : `projet-${i + 1}.jpg`);
function jsonLd(p, url) {
  const same = Object.keys(SOCIAL).map((k) => p.links[k]).filter(Boolean);
  const person = { '@type': 'Person', '@id': `${url}#moi`, name: p.name, jobTitle: p.title, description: seoDesc(p), url, ...(hasPhoto(p) ? { image: `${url}photo.jpg` } : {}), ...(p.email ? { email: p.email } : {}), ...(p.city ? { address: { '@type': 'PostalAddress', addressLocality: clean(p.city.split(',')[0]), ...(p.city.includes(',') ? { addressCountry: clean(p.city.split(',').slice(-1)[0]) } : {}) } } : {}), ...(same.length ? { sameAs: same } : {}), ...(lines(p.skills).length ? { knowsAbout: lines(p.skills) } : {}) };
  const site = { '@type': 'WebSite', '@id': `${url}#site`, url, name: p.name, inLanguage: p.lang };
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [site, person] }).replace(/</g, '\\u003c');
}
export function head(p, { page = 'home' } = {}) {
  const url = siteUrl(p) || 'https://VOTRE-NOM.github.io/', title = seoTitle(p), desc = seoDesc(p), t = T[p.lang] || T.fr, c = palette(p.accent, p.model === 'nuit');
  const ogAlt = clean(p.ogAlt) || `${p.name}${p.title ? `, ${p.title}` : ''}`;
  const h = [`<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<title>${esc(page === '404' ? `${t.lost} – ${p.name}` : title)}</title>`];
  if (page === '404') return `${h.join('\n')}\n<meta name="robots" content="noindex">\n<link rel="icon" href="/favicon.png">\n<link rel="stylesheet" href="/style.css">`;
  h.push(`<meta name="description" content="${esc(desc)}">`);
  if (clean(p.keywords)) h.push(`<meta name="keywords" content="${esc(clean(p.keywords))}">`);
  h.push(`<meta name="author" content="${esc(p.name)}">`, `<meta name="robots" content="${p.index === false ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">`, `<meta name="theme-color" content="${c.accent}">`, `<link rel="canonical" href="${esc(url)}">`);
  if (clean(p.gsc)) h.push(`<meta name="google-site-verification" content="${esc(clean(p.gsc))}">`);
  h.push(`<link rel="icon" href="favicon.png" type="image/png">`, `<link rel="apple-touch-icon" href="apple-touch-icon.png">`, `<link rel="manifest" href="site.webmanifest">`);
  h.push(`<meta property="og:type" content="website">`, `<meta property="og:site_name" content="${esc(p.name)}">`, `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`, `<meta property="og:url" content="${esc(url)}">`, `<meta property="og:image" content="${esc(url)}og-image.png">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`, `<meta property="og:image:alt" content="${esc(ogAlt)}">`, `<meta property="og:locale" content="${p.lang === 'en' ? 'en_US' : 'fr_FR'}">`);
  h.push(`<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(desc)}">`, `<meta name="twitter:image" content="${esc(url)}og-image.png">`, `<meta name="twitter:image:alt" content="${esc(ogAlt)}">`);
  const tw = String(p.twitter || '').trim().replace(/^@/, ''); if (tw) h.push(`<meta name="twitter:site" content="@${esc(tw)}">`, `<meta name="twitter:creator" content="@${esc(tw)}">`);
  h.push(`<script type="application/ld+json">${jsonLd(p, url)}</script>`, `<link rel="stylesheet" href="style.css">`);
  return h.join('\n');
}

export function pageHtml(p) {
  const t = T[p.lang] || T.fr, skills = lines(p.skills), services = lines(p.services).map((l) => l.split('|').map((s) => s.trim())), exp = lines(p.experience).map((l) => l.split('|').map((s) => s.trim()));
  const projs = p.projects.filter((x) => clean(x.title)), about = paras(p.about);
  const nav = [[about.length || hasPhoto(p), 'a-propos', t.about], [skills.length, 'competences', t.skills], [services.length, 'services', t.services], [projs.length, 'realisations', t.projects], [exp.length, 'parcours', t.experience], [1, 'contact', t.contact]].filter((x) => x[0]);
  const wa = digits(p.whatsapp), ph = digits(p.phone), lk = Object.keys(SOCIAL).filter((k) => clean(p.links[k]));
  const waBtn = wa ? `<a class="btn fill" href="https://wa.me/${wa}" rel="noopener">${esc(t.wa)}</a>` : '';
  const mail = clean(p.email) ? `<a class="btn ${wa ? '' : 'fill'}" href="mailto:${esc(clean(p.email))}">${esc(t.mail)}</a>` : '';
  const call = ph ? `<a class="btn" href="tel:+${ph}">${esc(t.call)} ${esc(clean(p.phone))}</a>` : '';
  const cv = clean(p.cv) ? `<a class="btn" href="${esc(clean(p.cv))}" rel="noopener">${esc(t.cv)}</a>` : '';
  const out = [];
  out.push(`<a class="skip" href="#contenu">${esc(t.skip)}</a>`, `<header class="top"><div class="wrap"><a class="brand" href="#">${esc(p.name)}</a><nav aria-label="Navigation">${nav.map((n) => `<a href="#${n[1]}">${esc(n[2])}</a>`).join('')}</nav></div></header>`, `<main id="contenu">`);
  out.push(`<section class="hero"><div class="wrap"><div><h1>${esc(p.name)}${clean(p.title) ? `<span class="role">${esc(clean(p.title))}</span>` : ''}</h1>${clean(p.tagline) ? `<p class="tag">${esc(clean(p.tagline))}</p>` : ''}<div class="cta">${waBtn || mail}${waBtn ? mail : ''}${cv}</div></div>${hasPhoto(p) ? `<img class="photo" src="${imgFile('photo')}" width="600" height="600" alt="${esc(clean(p.photoAlt) || `${t.photo} ${p.name}`)}" fetchpriority="high">` : ''}</div></section>`);
  if (about.length) out.push(`<section id="a-propos"><div class="wrap"><h2>${esc(t.about)}</h2><div>${about.map((x) => `<p>${esc(x)}</p>`).join('')}${clean(p.city) ? `<p><strong>${esc(clean(p.city))}</strong></p>` : ''}</div></div></section>`);
  if (skills.length) out.push(`<section id="competences"><div class="wrap"><h2>${esc(t.skills)}</h2><ul class="chips">${skills.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div></section>`);
  if (services.length) out.push(`<section id="services"><div class="wrap"><h2>${esc(t.services)}</h2><ul class="cards">${services.map((s) => `<li class="card"><div class="in"><h3>${esc(s[0])}</h3>${s[1] ? `<p>${esc(s[1])}</p>` : ''}</div></li>`).join('')}</ul></div></section>`);
  if (projs.length) out.push(`<section id="realisations"><div class="wrap"><h2>${esc(t.projects)}</h2><ul class="cards">${projs.map((x) => { const i = p.projects.indexOf(x), img = /^data:image/.test(x.img || ''); return `<li class="card">${img ? `<img src="${imgFile(i)}" width="800" height="500" loading="lazy" alt="${esc(clean(x.alt) || `${t.proj} ${clean(x.title)}`)}">` : ''}<div class="in"><h3>${esc(clean(x.title))}</h3>${clean(x.tags) ? `<p class="meta">${esc(clean(x.tags))}</p>` : ''}${clean(x.desc) ? `<p>${esc(clean(x.desc))}</p>` : ''}${clean(x.url) ? `<a class="more" href="${esc(clean(x.url))}" rel="noopener">${esc(t.visit)}<span class="sr"> : ${esc(clean(x.title))}</span></a>` : ''}</div></li>`; }).join('')}</ul></div></section>`);
  if (exp.length) out.push(`<section id="parcours"><div class="wrap"><h2>${esc(t.experience)}</h2><ol class="line">${exp.map((e) => `<li><span class="when">${esc(e[0] || '')}</span><div><h3>${esc(e[1] || '')}${e[2] ? ` <span style="font-weight:400;color:var(--muted)">· ${esc(e[2])}</span>` : ''}</h3>${e[3] ? `<p>${esc(e[3])}</p>` : ''}</div></li>`).join('')}</ol></div></section>`);
  out.push(`<section id="contact"><div class="wrap"><h2>${esc(t.contact)}</h2><p>${esc(t.intro)}</p><div class="cta">${waBtn}${mail}${call}</div>${lk.length ? `<ul class="social">${lk.map((k) => `<li><a href="${esc(clean(p.links[k]))}" rel="me noopener">${SOCIAL[k]}</a></li>`).join('')}</ul>` : ''}</div></section>`, `</main>`);
  out.push(`<footer><div class="wrap">© ${new Date().getFullYear()} ${esc(p.name)}. ${esc(t.rights)}.</div></footer>`);
  return `<!doctype html>\n<html lang="${p.lang === 'en' ? 'en' : 'fr'}">\n<head>\n${head(p)}\n</head>\n<body>\n${out.join('\n')}\n</body>\n</html>\n`;
}
const SR = '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}\n';
export const fullCss = (p) => SR + cssFor(p);

export function notFoundHtml(p) {
  const t = T[p.lang] || T.fr;
  return `<!doctype html>\n<html lang="${p.lang === 'en' ? 'en' : 'fr'}">\n<head>\n${head(p, { page: '404' })}\n</head>\n<body>\n<main class="lost"><h1>404</h1><p>${esc(t.lost)}</p><p><a class="btn fill" href="/">${esc(t.home)}</a></p></main>\n</body>\n</html>\n`;
}
export function sitemapXml(p) {
  const url = siteUrl(p) || 'https://VOTRE-NOM.github.io/';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${esc(url)}</loc>\n    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`;
}
export function robotsTxt(p) {
  const url = siteUrl(p) || 'https://VOTRE-NOM.github.io/';
  return p.index === false ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`;
}
export function manifestJson(p) {
  const c = palette(p.accent, false);
  return JSON.stringify({ name: p.name, short_name: clean(p.name).split(' ')[0], start_url: './', display: 'standalone', background_color: '#ffffff', theme_color: c.accent, lang: p.lang, icons: [{ src: 'favicon.png', sizes: '192x192', type: 'image/png' }] }, null, 2) + '\n';
}

// ---------- images (canvas) ----------
const initials = (n) => clean(n).split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'P';
export function drawFavicon(p, size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), a = palette(p.accent, false);
  x.fillStyle = a.accent; x.beginPath(); x.roundRect(0, 0, size, size, size * 0.22); x.fill();
  x.fillStyle = a.onAccent; x.font = `800 ${size * 0.44}px ui-sans-serif, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(p.name), size / 2, size / 2 + size * 0.03);
  return c;
}
const wrapText = (x, text, maxW, maxLines) => {
  const words = text.split(' '), rows = []; let row = '';
  for (const w of words) { const t = row ? `${row} ${w}` : w; if (x.measureText(t).width > maxW && row) { rows.push(row); row = w; } else row = t; }
  if (row) rows.push(row); if (rows.length > maxLines) { rows.length = maxLines; rows[maxLines - 1] = rows[maxLines - 1].replace(/\s?\S*$/, '…'); } return rows;
};
export async function drawOg(p, canvas) {
  const W = 1200, H = 630, a = palette(p.accent, false), x = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
  const dark = p.model === 'nuit', ed = p.model === 'editorial', vit = p.model === 'vitrine';
  x.fillStyle = vit ? a.accent : dark ? '#0b1511' : ed ? '#f3f3ee' : '#ffffff'; x.fillRect(0, 0, W, H);
  const fg = vit ? a.onAccent : dark ? '#e8f0eb' : '#14201b', sub = vit ? a.onAccent : dark ? '#9fb3a8' : '#56625c', serif = ed ? 'Georgia, serif' : 'ui-sans-serif, system-ui, sans-serif';
  if (!vit) { x.fillStyle = a.accent; x.fillRect(0, 0, 18, H); }
  let tx = 90, tw = W - 180;
  if (hasPhoto(p)) {
    const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = p.photo; });
    if (img) { const s = 330, cx = W - 90 - s / 2, cy = H / 2; x.save(); x.beginPath(); if (ed) x.rect(cx - s / 2, cy - s / 2, s, s); else x.arc(cx, cy, s / 2, 0, 7); x.clip(); x.drawImage(img, cx - s / 2, cy - s / 2, s, s); x.restore(); tw = W - 180 - s - 50; }
  }
  x.fillStyle = fg; x.textBaseline = 'alphabetic'; x.font = `${ed ? 'italic 400' : '800'} 84px ${serif}`;
  const nameRows = wrapText(x, p.name || 'Votre nom', tw, 2); let y = 250 - (nameRows.length - 1) * 40; nameRows.forEach((r) => { x.fillText(r, tx, y); y += 92; });
  x.fillStyle = vit ? a.onAccent : a.text; x.font = `600 40px ${serif}`; wrapText(x, clean(p.title), tw, 1).forEach((r) => { x.fillText(r, tx, y); y += 54; });
  x.fillStyle = sub; x.font = `400 30px ${serif}`; wrapText(x, seoDesc(p), tw, 3).forEach((r) => { x.fillText(r, tx, y + 6); y += 42; });
  const host = (siteUrl(p) || '').replace(/^https:\/\//, '').replace(/\/$/, ''); if (host) { x.fillStyle = sub; x.font = `600 28px ${serif}`; x.fillText(host, tx, H - 56); }
  return canvas;
}
export const toBlob = (c, type = 'image/png', q) => new Promise((r) => c.toBlob(r, type, q));

// ---------- images importées ----------
export async function resizeImage(file, w, h) {
  const bmp = await createImageBitmap(file), c = document.createElement('canvas'); c.width = w; c.height = h;
  const k = Math.max(w / bmp.width, h / bmp.height), dw = bmp.width * k, dh = bmp.height * k, x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return c.toDataURL('image/jpeg', 0.82);
}
const dataBytes = (u) => { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

// ---------- fichiers du site ----------
export async function siteFiles(p) {
  const enc = new TextEncoder(), f = [], add = (name, text) => f.push({ name, data: enc.encode(text) });
  add('index.html', pageHtml(p)); add('style.css', fullCss(p)); add('404.html', notFoundHtml(p)); add('robots.txt', robotsTxt(p)); add('sitemap.xml', sitemapXml(p)); add('site.webmanifest', manifestJson(p));
  const d = cleanDomain(p.domain); if (d) add('CNAME', `${d}\n`);
  if (hasPhoto(p)) f.push({ name: 'photo.jpg', data: dataBytes(p.photo) });
  p.projects.forEach((x, i) => { if (clean(x.title) && /^data:image/.test(x.img || '')) f.push({ name: imgFile(i), data: dataBytes(x.img) }); });
  for (const [n, s] of [['favicon.png', 192], ['apple-touch-icon.png', 180]]) f.push({ name: n, data: new Uint8Array(await (await toBlob(drawFavicon(p, s))).arrayBuffer()) });
  const og = await drawOg(p, document.createElement('canvas')); f.push({ name: 'og-image.png', data: new Uint8Array(await (await toBlob(og)).arrayBuffer()) });
  add('LISEZMOI.txt', `Site portfolio de ${p.name}\n\nCe dossier contient votre site complet. Pour le mettre en ligne :\n1. Créez un compte sur github.com\n2. Créez un dépôt public nommé ${cleanUser(p.github) ? `${cleanUser(p.github).toLowerCase()}.github.io` : 'votre-nom.github.io'}\n3. Envoyez tous les fichiers de ce dossier (Add file > Upload files)\n4. Dans Settings > Pages, choisissez la branche main, dossier /(root), puis Save\n\nLe guide détaillé est dans l'outil Portfolio de Kayan Aiki, étape « Mise en ligne ».\n`);
  return f;
}

// ---------- contrôle SEO ----------
export function checks(p) {
  const url = siteUrl(p), title = seoTitle(p), desc = seoDesc(p), r = [], add = (lvl, label, tip) => r.push({ lvl, label, tip });
  const ex = p.name === SAMPLE.name;
  add(ex ? 'bad' : clean(p.name) ? 'ok' : 'bad', 'Nom et titre (balise h1)', ex ? 'Remplacez le nom d’exemple par le vôtre.' : 'Votre nom est le titre principal de la page.');
  add(title.length >= 25 && title.length <= 60 ? 'ok' : 'warn', `Titre du site (${title.length} caractères)`, 'Entre 25 et 60 caractères, avec votre nom et votre métier. Google coupe au-delà de 60.');
  add(desc.length >= 70 && desc.length <= 160 ? 'ok' : 'warn', `Description (${desc.length} caractères)`, 'Entre 70 et 160 caractères : une phrase qui dit qui vous êtes, ce que vous faites et où.');
  add(url ? 'ok' : 'bad', 'Adresse du site', 'Indiquez votre nom d’utilisateur GitHub ou votre domaine pour que les liens de partage et Google fonctionnent.');
  add(hasPhoto(p) ? (clean(p.photoAlt) ? 'ok' : 'warn') : 'warn', 'Photo avec texte alternatif', hasPhoto(p) ? 'Décrivez la photo en une phrase (ex. : portrait de Amadou en chemise blanche).' : 'Une photo de vous rassure les visiteurs et améliore le partage.');
  const pj = p.projects.filter((x) => clean(x.title)), withImg = pj.filter((x) => /^data:image/.test(x.img || ''));
  add(pj.length ? (withImg.every((x) => clean(x.alt)) ? 'ok' : 'warn') : 'warn', 'Réalisations et alts des captures', pj.length ? 'Chaque image de projet doit avoir un texte alternatif : il aide l’accessibilité et Google Images.' : 'Ajoutez au moins une réalisation.');
  add(paras(p.about).join(' ').length >= 150 ? 'ok' : 'warn', 'Texte « À propos » assez développé', 'Au moins 150 caractères : Google a besoin de texte pour comprendre votre page.');
  add(clean(p.keywords) ? 'ok' : 'warn', 'Mots-clés', 'Facultatif pour Google, utile pour vous : 3 à 6 expressions qu’on tape pour vous trouver.');
  const lk = Object.keys(SOCIAL).filter((k) => clean(p.links[k])).length;
  add(lk >= 2 ? 'ok' : 'warn', `Réseaux sociaux (${lk})`, 'Liez au moins deux profils : ils renforcent votre identité en ligne (sameAs).');
  add(clean(p.email) || digits(p.whatsapp) ? 'ok' : 'bad', 'Moyen de contact', 'Ajoutez un email ou un numéro WhatsApp.');
  add(p.index === false ? 'warn' : 'ok', 'Visible sur Google', p.index === false ? 'Le site demande aux moteurs de ne pas l’indexer. Réactivez-le avant la publication.' : 'Les moteurs de recherche sont autorisés à indexer le site.');
  const score = Math.round((r.reduce((a, c) => a + (c.lvl === 'ok' ? 1 : c.lvl === 'warn' ? 0.5 : 0), 0) / r.length) * 100);
  return { list: r, score };
}

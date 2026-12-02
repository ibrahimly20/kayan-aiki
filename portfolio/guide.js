// Guide de mise en ligne sur GitHub Pages, personnalisé avec les informations de l'utilisateur.
import { esc } from '../shared/account.js';
import { cleanUser, cleanDomain } from './build.js';

const A = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
const copy = (v) => `<button class="btn sm cp" type="button" data-copy="${esc(v)}">Copier</button>`;
const rec = (type, host, value) => `<tr><td><b>${type}</b></td><td><code>${esc(host)}</code></td><td><code>${esc(value)}</code></td><td>${copy(value)}</td></tr>`;

export function steps(p) {
  const user = cleanUser(p.github).toLowerCase() || 'votre-nom', repo = `${user}.github.io`, dom = cleanDomain(p.domain);
  const apex = dom && dom.split('.').length <= 2 ? dom : '';
  const sub = dom && !apex ? dom.split('.')[0] : 'www';
  const dnsRows = [
    ...['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'].map((ip) => rec('A', '@', ip)),
    rec('CNAME', 'www', repo),
  ].join('');
  const aaaa = ['2606:50c0:8000::153', '2606:50c0:8001::153', '2606:50c0:8002::153', '2606:50c0:8003::153'].map((ip) => rec('AAAA', '@', ip)).join('');
  return [
    { id: 'zip', title: 'Télécharger et extraire votre site', body: `
      <p>Cliquez sur « Télécharger le site » : vous recevez un fichier <b>.zip</b>. GitHub n’accepte pas ce fichier tel quel : il faut d’abord l’<b>extraire</b>.</p>
      <ul><li><b>Ordinateur</b> : clic droit sur le ZIP, puis « Extraire tout ».</li><li><b>Téléphone</b> : ouvrez le ZIP avec « Fichiers » (Android : Files de Google), touchez-le, puis « Extraire ».</li></ul>
      <p>Tous les fichiers sont à plat, sans dossier, pour pouvoir les envoyer facilement depuis un téléphone.</p>` },
    { id: 'compte', title: 'Créer un compte GitHub', body: `
      <p>Allez sur ${A('https://github.com/signup', 'github.com/signup')} et créez un compte gratuit. Le <b>nom d’utilisateur</b> devient votre adresse : <code>nom.github.io</code>.</p>
      <ul><li>Choisissez un nom court, lisible, de préférence votre prénom ou prénom-nom. Les lettres, chiffres et tirets sont acceptés.</li><li>Confirmez votre adresse email : GitHub envoie un code.</li><li>Notez le nom choisi, puis renseignez-le dans l’étape « SEO et réseaux » : ce guide se met alors à jour.</li></ul>` },
    { id: 'depot', title: 'Créer le dépôt de votre site', body: `
      <p>Un dépôt est un dossier en ligne qui contient votre site. Allez sur ${A('https://github.com/new', 'github.com/new')} puis :</p>
      <ol><li>Dans « Repository name », écrivez exactement <code>${esc(repo)}</code> ${copy(repo)}</li><li>Choisissez <b>Public</b>.</li><li>Cliquez sur <b>Create repository</b>.</li></ol>
      <p class="warn">Ce nom exact est ce qui donne l’adresse <code>https://${esc(repo)}/</code>. Une faute de frappe, et le site ne s’affichera pas.</p>` },
    { id: 'envoi', title: 'Envoyer vos fichiers', body: `
      <ol><li>Dans le dépôt vide, cliquez sur <b>uploading an existing file</b> (ou « Add file », puis « Upload files »).</li><li>Sélectionnez <b>tous</b> les fichiers extraits (<code>index.html</code>, <code>style.css</code>, les images, <code>sitemap.xml</code>, etc.). Sur ordinateur, glissez-les dans la zone. Sur téléphone, touchez « choose your files » et sélectionnez-les tous.</li><li>Attendez que toute la liste soit chargée.</li><li>En bas, cliquez sur <b>Commit changes</b>.</li></ol>
      <p class="hint">Le fichier <code>index.html</code> doit être à la racine du dépôt, pas dans un dossier.</p>` },
    { id: 'pages', title: 'Activer GitHub Pages', body: `
      <ol><li>Dans le dépôt, ouvrez <b>Settings</b>, puis <b>Pages</b> dans le menu de gauche.</li><li>Sous « Build and deployment », « Source » : choisissez <b>Deploy from a branch</b>.</li><li>« Branch » : choisissez <code>main</code> et le dossier <code>/ (root)</code>, puis <b>Save</b>.</li><li>Patientez 1 à 10 minutes. L’adresse apparaît en haut de la page : « Your site is live at… ».</li></ol>` },
    { id: 'verif', title: 'Vérifier que le site est en ligne', body: `
      <p>Ouvrez ${A(`https://${repo}/`, `https://${esc(repo)}/`)}.</p>
      <ul><li><b>Erreur 404</b> : patientez encore, puis vérifiez le nom exact du dépôt et la présence de <code>index.html</code> à la racine.</li><li><b>Ancienne version affichée</b> : rechargez la page ou ouvrez-la en navigation privée.</li><li>L’onglet <b>Actions</b> du dépôt montre l’avancement de la publication.</li></ul>
      <p>Votre site est en ligne. Les étapes suivantes sont facultatives mais recommandées.</p>` },
    { id: 'domaine', title: 'Utiliser votre propre nom de domaine', body: `
      <p>Un domaine comme <code>${esc(dom || 'votrenom.com')}</code> est plus professionnel qu’une adresse <code>github.io</code>. Il coûte en général 10 à 15 dollars par an pour un <code>.com</code>.</p>
      <h4>1. Acheter le domaine</h4>
      <p>Chez un registraire de votre choix (Namecheap, Porkbun, Gandi, OVH, Cloudflare…). Vous pouvez aussi utiliser un sous-domaine d’un domaine que vous possédez déjà, par exemple <code>portfolio.votredomaine.com</code>.</p>
      <h4>2. Renseigner le domaine dans l’outil</h4>
      <p>Dans « SEO et réseaux », saisissez le domaine, puis <b>téléchargez le site à nouveau</b> : l’adresse canonique, le plan du site et le fichier <code>CNAME</code> seront à jour. Envoyez-les sur GitHub en remplaçant les anciens fichiers.</p>
      <h4>3. Configurer le DNS chez le registraire</h4>
      <p>Dans la zone DNS du domaine, ${apex || !dom ? 'ajoutez ces enregistrements' : 'ajoutez cet enregistrement'} :</p>
      ${dom && !apex ? `<div class="tw"><table><tr><th>Type</th><th>Nom</th><th>Valeur</th><th></th></tr>${rec('CNAME', sub, repo)}</table></div><p class="hint">Un sous-domaine n’a besoin que d’un enregistrement CNAME, qui pointe vers <code>${esc(repo)}</code> (sans le nom du dépôt).</p>` : `<div class="tw"><table><tr><th>Type</th><th>Nom</th><th>Valeur</th><th></th></tr>${dnsRows}</table></div><details class="more"><summary>Ajouter aussi l’IPv6 (facultatif)</summary><div class="tw"><table><tr><th>Type</th><th>Nom</th><th>Valeur</th><th></th></tr>${aaaa}</table></div></details><p class="hint">« @ » désigne le domaine lui-même. Supprimez les anciens enregistrements A ou CNAME qui entrent en conflit.</p>`}
      <h4>4. Déclarer le domaine dans GitHub</h4>
      <p>Dépôt, <b>Settings</b>, <b>Pages</b>, « Custom domain » : saisissez <code>${esc(dom || 'votrenom.com')}</code>, puis <b>Save</b>. GitHub vérifie le DNS (de quelques minutes à 48 heures).</p>
      <h4>5. Activer le HTTPS</h4>
      <p>Quand « DNS check successful » s’affiche, cochez <b>Enforce HTTPS</b>. Le certificat est gratuit et peut prendre jusqu’à une heure.</p>
      <p class="hint">Conseil : vérifiez aussi votre domaine dans GitHub (Settings du compte, Pages, « Add a domain ») pour empêcher qu’un tiers ne l’utilise.</p>` },
    { id: 'google', title: 'Se faire référencer sur Google', body: `
      <ol><li>Ouvrez ${A('https://search.google.com/search-console', 'Google Search Console')}, puis « Ajouter une propriété », type « Préfixe d’URL », avec l’adresse de votre site.</li><li>Choisissez la validation par <b>balise HTML</b>. Copiez uniquement le code du champ <code>content</code>, collez-le dans « Code de vérification Google » (étape SEO), téléchargez et renvoyez le site, puis cliquez sur « Valider ».</li><li>Dans « Sitemaps », ajoutez <code>sitemap.xml</code>.</li><li>Dans « Inspection de l’URL », saisissez l’adresse de votre site, puis « Demander une indexation ».</li></ol>
      <p>L’apparition dans Google prend de quelques jours à quelques semaines. Pensez aussi à ${A('https://www.bing.com/webmasters', 'Bing Webmaster Tools')}, qui peut importer votre propriété depuis Google.</p>` },
    { id: 'partage', title: 'Tester le partage et la vitesse', body: `
      <ul><li><b>WhatsApp, Facebook, LinkedIn, X</b> : envoyez votre lien dans une discussion avec vous-même. L’image, le titre et la description doivent apparaître.</li><li>Facebook garde l’ancien aperçu en mémoire : ${A('https://developers.facebook.com/tools/debug/', 'Débogueur de partage')} permet de le réactualiser. LinkedIn propose le ${A('https://www.linkedin.com/post-inspector/', 'Post Inspector')}.</li><li>${A('https://pagespeed.web.dev/', 'PageSpeed Insights')} mesure la vitesse sur mobile.</li><li>Ajoutez le lien dans votre profil LinkedIn, GitHub, WhatsApp Business et vos réseaux : ces liens aident le référencement.</li></ul>` },
    { id: 'maj', title: 'Mettre à jour le site plus tard', body: `
      <p>Revenez dans cet outil (vos informations restent dans ce navigateur), modifiez, téléchargez le nouveau ZIP, extrayez-le, puis dans le dépôt : « Add file », « Upload files », envoyez les fichiers avec les mêmes noms. GitHub remplace les anciens. Le site se met à jour en quelques minutes.</p>` },
  ];
}

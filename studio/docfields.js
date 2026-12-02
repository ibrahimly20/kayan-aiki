import { numToWords } from '../facturo/render.js';
// Champs dynamiques des modèles de documents (CV, lettre, carte de visite, texte en PDF).
// Un modèle est un document du Studio dont les textes contiennent des champs {{nom}}.
export const KINDS = {
  cv: { label: 'CV', w: 1240, h: 1754, fields: [
    ['nom', 'Nom complet', 'text', 'Aïcha Moussa'], ['titre', 'Poste visé', 'text', 'Assistante de gestion'],
    ['email', 'E-mail', 'text', 'aicha.moussa@exemple.com'], ['tel', 'Téléphone', 'text', '+227 90 00 00 00'], ['ville', 'Ville', 'text', 'Niamey, Niger'],
    ['resume', 'Profil', 'area', 'Assistante de gestion rigoureuse, deux ans d’expérience en comptabilité et en relation client. Je cherche un poste où mettre mon sens de l’organisation au service d’une équipe.'],
    ['experiences', 'Expériences (séparez-les par une ligne vide)', 'area', 'Assistante comptable, Société Sahel Services (2023 – 2025)\nSaisie des factures, suivi des paiements, relances clients.\n\nStagiaire administrative, Mairie de Niamey (2022)\nAccueil du public, classement et archivage des dossiers.'],
    ['formations', 'Formations (séparez-les par une ligne vide)', 'area', 'Licence en gestion, Université Abdou Moumouni (2022)\n\nBaccalauréat série G, Lycée Kassaï (2019)'],
    ['competences', 'Compétences (une par ligne)', 'area', 'Comptabilité de base\nExcel et Word\nRelation client\nOrganisation'], ['langues', 'Langues (une par ligne)', 'area', 'Français : courant\nHaoussa : langue maternelle\nAnglais : intermédiaire'],
  ] },
  lettre: { label: 'Lettre', w: 1240, h: 1754, fields: [
    ['nom', 'Votre nom', 'text', 'Aïcha Moussa'], ['adresse', 'Votre adresse', 'text', 'Quartier Plateau, Niamey'], ['tel', 'Téléphone', 'text', '+227 90 00 00 00'], ['email', 'E-mail', 'text', 'aicha.moussa@exemple.com'],
    ['dest', 'Destinataire (une ligne par information)', 'area', 'Monsieur le Directeur des ressources humaines\nSociété Sahel Services\nNiamey'], ['lieu', 'Fait à', 'text', 'Niamey'], ['date', 'Date', 'text', ''],
    ['objet', 'Objet', 'text', 'Candidature au poste d’assistante comptable'],
    ['corps', 'Texte de la lettre', 'area', 'Madame, Monsieur,\n\nJe me permets de vous adresser ma candidature pour le poste d’assistante comptable au sein de votre société. Titulaire d’une licence en gestion, j’ai acquis deux ans d’expérience dans le suivi des factures et la relation client.\n\nRigoureuse et organisée, je souhaite mettre mes compétences à votre service. Je reste disponible pour un entretien à votre convenance.'],
    ['formule', 'Formule de politesse', 'text', 'Veuillez agréer, Madame, Monsieur, l’expression de mes salutations distinguées.'],
  ] },
  carte: { label: 'Carte de visite', w: 1050, h: 600, fields: [
    ['nom', 'Nom', 'text', 'Aïcha Moussa'], ['titre', 'Fonction', 'text', 'Directrice commerciale'], ['entreprise', 'Entreprise', 'text', 'Sahel Services'],
    ['tel', 'Téléphone', 'text', '+227 90 00 00 00'], ['email', 'E-mail', 'text', 'contact@sahelservices.ne'], ['site', 'Site web', 'text', 'www.sahelservices.ne'], ['adresse', 'Adresse', 'text', 'Niamey, Niger'],
    ['qr', 'Lien du QR code (WhatsApp, site…)', 'text', 'https://wa.me/22790000000'],
  ] },
  texte: { label: 'Texte en PDF', w: 1240, h: 1754, fields: [
    ['titre', 'Titre', 'text', 'Compte rendu de la réunion'], ['auteur', 'Auteur', 'text', 'Aïcha Moussa'], ['date', 'Date', 'text', ''],
    ['contenu', 'Texte', 'area', 'Collez ou écrivez votre texte ici. Il est mis en page automatiquement et réparti sur autant de pages que nécessaire.\n\nVous pouvez choisir un modèle, ou créer le vôtre dans le Studio avec un en-tête, un logo et des couleurs à votre image.'],
  ] },
  recu: { label: 'Reçu de paiement', w: 1240, h: 1754, admin: true, fields: [
    ['numero', 'Numéro du reçu', 'text', '001'], ['date', 'Date', 'text', ''], ['lieu', 'Fait à', 'text', 'Niamey'],
    ['recu_par', 'Reçu par (nom de celui qui encaisse)', 'text', 'Aïcha Moussa'], ['recu_de', 'Reçu de (nom de celui qui paie)', 'text', 'Moussa Ibrahim'],
    ['montant', 'Montant en chiffres (FCFA)', 'text', '150000'], ['motif', 'Motif du paiement', 'text', 'Loyer du mois de décembre'], ['mode', 'Mode de paiement', 'text', 'Espèces'],
  ] },
  attestation: { label: 'Attestation', w: 1240, h: 1754, admin: true, fields: [
    ['attestant', 'Nom de la personne qui atteste', 'text', 'Aïcha Moussa'], ['qualite', 'Sa qualité', 'text', 'Directrice de la société Sahel Services'],
    ['beneficiaire', 'Nom de la personne concernée', 'text', 'Moussa Ibrahim'], ['naissance', 'Née ou né le', 'text', '12 mars 1998'], ['lieu_naissance', 'Né(e) à', 'text', 'Maradi'],
    ['objet', 'Ce que vous attestez', 'area', 'travaille au sein de notre société en qualité de comptable depuis le 1er janvier 2023 et donne entière satisfaction.'],
    ['lieu', 'Fait à', 'text', 'Niamey'], ['date', 'Date', 'text', ''],
  ] },
  procuration: { label: 'Procuration', w: 1240, h: 1754, admin: true, fields: [
    ['mandant', 'Votre nom (celui qui donne la procuration)', 'text', 'Aïcha Moussa'], ['naissance', 'Né(e) le et à', 'text', '12 mars 1990 à Niamey'], ['adresse', 'Demeurant à', 'text', 'Quartier Plateau, Niamey'], ['piece', 'Votre pièce d’identité', 'text', 'CNI n° 123456'],
    ['mandataire', 'Nom de la personne mandatée', 'text', 'Moussa Ibrahim'], ['piece2', 'Sa pièce d’identité', 'text', 'CNI n° 654321'],
    ['objet', 'Objet de la procuration', 'area', 'retirer en mon nom mon acte de naissance à la mairie de Niamey.'], ['duree', 'Durée de validité', 'text', 'jusqu’au 31 décembre 2026'],
    ['lieu', 'Fait à', 'text', 'Niamey'], ['date', 'Date', 'text', ''],
  ] },
  dette: { label: 'Reconnaissance de dette', w: 1240, h: 1754, admin: true, fields: [
    ['debiteur', 'Nom du débiteur (celui qui doit)', 'text', 'Moussa Ibrahim'], ['d_piece', 'Pièce d’identité du débiteur', 'text', 'CNI n° 654321'],
    ['creancier', 'Nom du créancier (celui qui prête)', 'text', 'Aïcha Moussa'], ['montant', 'Montant en chiffres (FCFA)', 'text', '500000'],
    ['echeance', 'Date de remboursement', 'text', 'le 30 juin 2026'], ['modalites', 'Modalités de remboursement', 'area', 'Remboursement en une seule fois, en espèces ou par mobile money.'],
    ['lieu', 'Fait à', 'text', 'Niamey'], ['date', 'Date', 'text', ''],
  ] },
  livraison: { label: 'Bon de livraison', w: 1240, h: 1754, admin: true, fields: [
    ['numero', 'Numéro du bon', 'text', 'BL-001'], ['date', 'Date', 'text', ''], ['societe', 'Votre société', 'text', 'Sahel Services'],
    ['client', 'Client', 'text', 'Boutique Al Kheir'], ['adresse', 'Adresse de livraison', 'text', 'Marché Katako, Niamey'],
    ['articles', 'Articles : désignation | quantité (une ligne par article)', 'area', 'Sacs de riz 50 kg | 20\nCartons d’huile | 10\nBidons de 5 L | 30'],
    ['livreur', 'Livreur', 'text', 'Ibrahim Salissou'], ['remarques', 'Remarques', 'text', 'Marchandise vérifiée à la livraison.'],
  ] },
};
export const fieldKeys = (kind) => KINDS[kind].fields.map((f) => f[0]).concat(['page', 'pages']);
export const today = () => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export const ADMIN_KINDS = Object.keys(KINDS).filter((k) => KINDS[k].admin);
const fmtNum = (n) => String(Math.round(Number(String(n).replace(/[^\d.-]/g, '')) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Ajoute les champs calculés (montants en lettres, colonnes d'articles). */
export function derive(kind, values) {
  const v = { ...values };
  if ('montant' in v) {
    const n = Number(String(v.montant).replace(/[^\d.-]/g, '')) || 0;
    v.montant_fmt = fmtNum(v.montant); v.montant_lettres = `${numToWords(n)} francs CFA`;
  }
  if (kind === 'livraison') {
    const rows = String(v.articles || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split('|').map((s) => s.trim()));
    v.art_noms = rows.map((r) => r[0] || '').join('\n'); v.art_qtes = rows.map((r) => r[1] || '').join('\n');
  }
  return v;
}

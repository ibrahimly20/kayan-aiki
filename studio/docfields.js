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
};
export const fieldKeys = (kind) => KINDS[kind].fields.map((f) => f[0]).concat(['page', 'pages']);
export const today = () => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

# Reste à faire

État au 2 décembre 2026. Les cases cochées sont faites et vérifiées.

## Déjà fait et vérifié
- [x] Portail, en-tête commun, fenêtre « Passer Pro », compte unique pour tous les outils
- [x] Schéma Supabase testé sur PostgreSQL 16 : RLS, quota Facturo, suspension, abonnement commun, paiements idempotents, refus d'un montant insuffisant, droits des fonctions
- [x] Scanner : détection de la feuille, redressement, filtres, rotation, ordre des pages (testé dans Chrome)
- [x] Photo d'identité : cadrage, repères, export 300 ppp, planche 10×15 (testé dans Chrome)
- [x] Calculs de compression PDF et vidéo (tests unitaires)
- [x] Facturo intégré au portail, administration commune
- [x] Quota des outils compté côté serveur (testé sur PostgreSQL et dans Chrome)
- [x] Charte graphique Kayan Aiki (logo, vert #087443, jaune #F5A900, vert forêt #123C2D), icônes PNG du manifest
- [x] Studio : calques, groupes, masques, dégradés, pot de peinture, sélections, modes de fusion, cadres, mise en page automatique, composants, bibliothèque UI, export de code (HTML + CSS, Bootstrap, Tailwind)
- [x] Compression d'images, pages légales (CGU, confidentialité), export CSV de Facturo

## 1. Mise en service (bloquant)
- [ ] Créer le projet Supabase, exécuter `supabase/schema.sql`, renseigner `shared/config.js`
- [ ] Configurer les Redirect URLs Supabase (voir README)
- [ ] Déployer la fonction `ipay` et définir `IPAY_SECRET_KEY`, `IPAY_ENV`, `IPAY_WEBHOOK_SECRET`
- [ ] Déclarer le webhook dans le tableau de bord iMoney
- [ ] Activer GitHub Pages (branche `main`, racine)
- [ ] S'ajouter comme administrateur (requête SQL du README)
- [ ] Personnaliser l'e-mail de confirmation Supabase (en français, avec le nom Kayan Aiki)

## 2. À tester sur de vrais appareils
- [ ] **Paiement iMoney de bout en bout** : un petit paiement réel, puis vérifier l'activation, le webhook et le retour sur `compte/`. Le format exact envoyé par le callback du SDK n'est pas documenté : la fonction cherche la référence `KA-…` n'importe où dans le corps reçu, à confirmer en réel.
- [ ] Vérifier que la clé publique fournie correspond bien à l'environnement `live` (les clés sont normalement préfixées `pk_live_` / `pk_sandbox_`)
- [ ] Compression vidéo sur Android (Chrome) et iPhone (Safari) : format de sortie MP4 ou WebM, son, vidéos verticales
- [ ] Compression PDF sur de gros fichiers (50 pages et plus) avec un téléphone d'entrée de gamme
- [ ] Fond blanc automatique (MediaPipe) : qualité du détourage sur cheveux crépus et tresses, temps de chargement en 3G
- [ ] Scanner : photos HEIC d'iPhone (Safari seulement), photos très grandes
- [ ] Partage natif vers WhatsApp (bouton « Partager ») sur Android et iPhone

## 3. Fonctionnalités à ajouter
### Abonnement et paiements
- [ ] Rappel automatique avant expiration du Pro (e-mail ou WhatsApp), via une tâche planifiée Supabase (`pg_cron` + Edge Function)
- [ ] Rapprochement automatique : tâche planifiée qui revérifie les paiements `pending` restés sans réponse (la documentation iMoney recommande de ne pas dépendre uniquement des webhooks)
- [ ] Gestion des remboursements (`refunded`) : retirer les jours correspondants
- [ ] Reçu PDF de l'abonnement Pro
- [ ] Bouton admin « Revérifier » sur un paiement en ligne

### Quotas des outils
- [x] Limites comptées côté serveur pour les comptes (`use_tool`, `tool_usage`), essai local de 1 par jour sans compte
- [x] Statistiques d'usage des outils dans l'admin
- [ ] Limite connue : les fichiers étant traités dans le téléphone, un développeur qui modifie le code de la page peut contourner la limite. C'est acceptable à ce niveau de prix.

### Facturo
- [ ] Logo de l'entreprise (Supabase Storage)
- [ ] PDF généré directement (pdf-lib), pour l'envoyer en pièce jointe au lieu d'un lien
- [ ] Relances 100 % automatiques (nécessite l'API WhatsApp Business de Meta, payante)
- [ ] Export comptable (CSV ou Excel) des factures et paiements
- [ ] Catalogue de produits et services réutilisables

### Outils
- [ ] Scanner : OCR en français (Tesseract.js) pour un PDF avec texte sélectionnable
- [ ] Compression : onglet « Images » (JPG/PNG/WebP, redimensionnement)
- [ ] Photo d'identité : vérifier les formats officiels exacts du Niger (passeport, CNI, concours) et ajouter des préréglages dédiés
- [ ] Outils proposés ensuite : fusion et découpe de PDF, montant en lettres FCFA, page de garde de mémoire, calculateur de moyenne LMD, générateur de QR codes

## 4. Qualité et exploitation
- [ ] Nom de domaine personnalisé (par exemple `kayanaiki.com`) dans GitHub Pages
- [ ] Pages légales : conditions d'utilisation, confidentialité, mentions sur les paiements
- [ ] Mesure d'audience respectueuse de la vie privée (Plausible ou équivalent)
- [ ] Icônes PNG 192 et 512 px pour une meilleure installation sur Android
- [ ] Tests automatisés dans GitHub Actions (tests SQL et des modules `*-core.js` / `imaging.js`)
- [ ] Copie locale des bibliothèques CDN, pour ne pas dépendre de jsDelivr
- [ ] Traduction en haoussa et zarma des textes principaux

## Studio (éditeur de visuels et de photos)

Livré : modèles, texte (10 polices), formes, icônes, crayon, images, calques, rotation, alignement avec repères magnétiques, filtres et réglages d'image, recadrage, suppression du fond (portraits), historique, projets enregistrés sur l'appareil, export PNG, JPG et PDF.

- [ ] Tester sur téléphone : gestes tactiles, taille des poignées, mémoire avec de grandes photos
- [ ] Sélection multiple et groupes de calques
- [ ] Gomme et pinceau sur les photos (calques bitmap)
- [ ] Rognage libre (poignées de découpe) en plus du recadrage dans le cadre
- [ ] Synchronisation des projets sur le compte (Pro)
- [x] 41 modèles en 6 catégories (commerce, événements, fêtes, emploi et études, professionnel, réseaux sociaux)
- [ ] Davantage de polices et de modèles (santé, associations, agriculture)
- [ ] Code QR, tableaux, dégradés sur les textes

# Kayan Aiki — vos outils du quotidien

Portail d'outils simples, en français, pensés pour le Niger et l'Afrique francophone :

| Outil | Dossier | Fonctionnement |
|---|---|---|
| **Facturo** : devis et factures en FCFA, envoi WhatsApp, paiements, relances | `facturo/` | Supabase (comptes + base de données) |
| **Scanner PDF** : photos → document redressé, nettoyé, PDF multi-pages | `scanner/` | 100 % dans le navigateur |
| **Photo d'identité** : formats officiels, fond blanc automatique, planche 10×15 | `photo-identite/` | 100 % dans le navigateur |
| **Compresser** : PDF sous une taille cible, vidéo légère pour WhatsApp | `compresser/` | 100 % dans le navigateur |
| **Outils PDF** : fusionner PDF et photos, garder des pages, pivoter, séparer en plusieurs fichiers (ZIP), signer et remplir un PDF, PDF en images | `pdf/` | 100 % dans le navigateur |
| **Caisse et stock** : ventes, stock, crédits clients, dépenses, bilan et exports CSV et sauvegarde. Compte requis : données enregistrées sur le compte et synchronisées entre appareils | `caisse/` | Supabase (`caisse_*`) |
| **Portfolio** : site personnel à partir de 4 modèles, SEO complet (méta, Open Graph, JSON-LD, sitemap, alts), image de partage, guide GitHub Pages et domaine personnalisé | `portfolio/` | 100 % dans le navigateur |
| **Studio** : éditeur façon Canva, Photoshop et Figma — modèles par catégories, calques, groupes, masques, dégradés, sélections, cadres à mise en page automatique, composants, bibliothèque d'interface, export PNG/JPG/PDF et code HTML + CSS, Bootstrap ou Tailwind | `studio/` | 100 % dans le navigateur, projets enregistrés sur l'appareil |

Pages communes : `index.html` (portail), `compte/` (connexion, abonnement), `paiement/` (paiement Pro en ligne), `admin/` (administration : revenus et statistiques, utilisateurs, paiements manuels, activation des services, maintenance, annonce, journal, administrateurs).

Parrainage : chaque compte a un lien `?parrain=CODE` (page Mon compte). L’invité reçoit des jours Pro à l’inscription, le parrain en reçoit au premier paiement de l’invité ; les deux durées se règlent dans l’administration.

- **Hébergement :** GitHub Pages (fichiers statiques, sans étape de build)
- **Comptes, données, abonnements :** Supabase (Postgres, Auth, RLS, Edge Function)
- **Paiement en ligne :** iMoney Encaissement (SDK JavaScript + vérification côté serveur)
- **Paiement direct :** +227 99 73 56 15 par Nita, Amana, MyNita, AmanaTa, iMoney Finance ou Airtel Money, reçu envoyé sur WhatsApp au même numéro

## Modèle gratuit / Pro

| | Sans compte | Compte gratuit | Pro (prix réglé dans l’administration, 12 mois pour le prix de 10) |
|---|---|---|---|
| Scanner, photo, compression, PDF, Studio (comptés à l'export) | 1 essai par outil et par jour | 3 utilisations par outil et par jour (réglable dans l'admin) | Illimité |
| Scanner | PDF de 5 pages maximum | PDF de 5 pages maximum | Illimité |
| Compression | PDF ≤ 20 Mo, vidéo ≤ 100 Mo | PDF ≤ 20 Mo, vidéo ≤ 100 Mo | Illimité |
| Facturo | — | 10 documents par mois (réglable dans l'admin) | Illimité |

L'abonnement Pro est **commun à tous les outils** (table `accounts`).
Les limites des comptes sont **comptées par le serveur** : fonction `use_tool` et table `tool_usage` pour les outils, trigger Postgres pour Facturo. Vider le navigateur ne les remet pas à zéro. Seul l'essai sans compte est compté sur l'appareil.

## Installation

### 1. Supabase
1. Créez un projet sur [supabase.com](https://supabase.com).
2. **SQL Editor → New query** : collez `supabase/schema.sql`, puis **Run**. Le script peut être relancé sans risque.
3. **Project Settings → API** : copiez la *Project URL* et la clé *anon public* dans `shared/config.js`.
4. **Authentication → URL Configuration** :
   - *Site URL* : `https://kayan-aiki.itnetwork-solutions.com/`
   - *Redirect URLs* : la même adresse, plus `https://kayan-aiki.itnetwork-solutions.com/compte/`

Ne mettez **jamais** la clé `service_role` ni la clé secrète iMoney dans ce dépôt.

### 2. Paiement en ligne iMoney
La clé **publique** est déjà dans `shared/config.js` (`IPAY_PUBLIC_KEY`, environnement `live`).

Déployez la fonction de vérification avec la [CLI Supabase](https://supabase.com/docs/guides/cli) :

```bash
supabase login
supabase link --project-ref VOTRE_REF_PROJET
supabase secrets set IPAY_SECRET_KEY=sk_live_xxx IPAY_ENV=live IPAY_WEBHOOK_SECRET=une-valeur-longue-et-aleatoire
supabase functions deploy ipay --no-verify-jwt
```

Puis, dans le tableau de bord iMoney → **Développeurs → Webhooks → Ajouter** :
- **URL** : `https://VOTRE-PROJET.supabase.co/functions/v1/ipay`
- **Hash secret** : la même valeur que `IPAY_WEBHOOK_SECRET`
- Événements : `payment_succeeded`, `payment_failed`, `payment_refunded`, `payment_pending`

**Fonctionnement :**
1. La page `paiement/` crée une référence unique (`KA-…`) avec le montant attendu (`start_pro_payment`).
2. Le bouton du SDK iMoney ouvre le paiement.
3. Le callback du navigateur, le webhook et le retour sur `compte/` appellent la fonction `ipay`. Celle-ci **relit toujours le statut auprès de l'API iMoney** avec la clé secrète avant d'activer le Pro (`apply_pro_payment`). Le montant payé doit être au moins égal au montant attendu, et l'activation n'a lieu qu'une seule fois par référence.

### 3. GitHub Pages et sous-domaine
1. **Settings → Pages → Build and deployment** : *Deploy from a branch*, branche `main`, dossier `/ (root)`.
2. Chez le gestionnaire DNS de `ibrahimly.com`, ajoutez un enregistrement **CNAME** : nom `kayan-aiki`, valeur `ibrahimly20.github.io`.
3. **Settings → Pages → Custom domain** : `kayan-aiki.itnetwork-solutions.com` (déjà déclaré par le fichier `CNAME` du dépôt), puis cochez **Enforce HTTPS** dès que possible.

Le site sera en ligne sur `https://kayan-aiki.itnetwork-solutions.com/`.

### Connexion avec Google et Apple (facultatif)
1. **Google :** Google Cloud Console, créez des identifiants « ID client OAuth » (application Web). Ajoutez en URI de redirection l'adresse de rappel affichée dans Supabase (Authentication, Providers, Google), puis collez l'ID client et le secret dans Supabase et activez le fournisseur.
2. **Apple (compte iCloud) :** exige un compte Apple Developer payant. Créez un identifiant « Services ID » et une clé « Sign in with Apple », puis renseignez-les dans Supabase (Authentication, Providers, Apple).
3. Dans Supabase, Authentication, URL Configuration : ajoutez `https://kayan-aiki.itnetwork-solutions.com/compte/` aux « Redirect URLs ».
4. Dans l'administration, Réglages : cochez « Afficher Continuer avec Google » ou « Apple ». Les boutons apparaissent alors sur les pages de connexion et d'inscription.

### 4. Devenir administrateur
Créez votre compte depuis `compte/`, puis exécutez dans le SQL Editor :

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'vous@exemple.com'
on conflict do nothing;
```

L'administration se trouve sur `admin/`. Elle regroupe les statistiques, les comptes, l'activation manuelle du Pro (pour les paiements directs), la suspension, les paiements en ligne et les réglages (prix, quota Facturo, instructions, WhatsApp).

## Développement local

```bash
python3 -m http.server 8000
# http://localhost:8000
```

Ajoutez `http://localhost:8000` aux Redirect URLs de Supabase pendant les tests.

## Structure

```
index.html              portail
shared/                 configuration, compte, quotas, fenêtre Pro, styles communs, paiement
facturo/                application de facturation
scanner/                scanner (imaging.js = traitement d'image pur, testable)
photo-identite/         photo d'identité (photo-core.js = calculs purs)
compresser/             compression PDF et vidéo (compress-core.js = calculs purs)
pdf/                    fusion, découpe et réorganisation de PDF
studio/                 éditeur de visuels et de photos (engine.js = calques et rendu, templates.js = modèles, store.js = projets locaux)
compte/  paiement/  admin/
supabase/schema.sql     tables, RLS, quotas, abonnements, paiements, fonctions d'admin
supabase/functions/ipay vérification des paiements iMoney (Edge Function Deno)
sw.js  manifest.json    installation sur téléphone (PWA)
docs/reste-a-faire.md   feuille de route
```

## Bibliothèques chargées à la demande (CDN jsDelivr)
- `@supabase/supabase-js@2` : comptes et données
- `pdf-lib@1.17.1` : création de PDF (scanner, compression)
- `pdfjs-dist@4.4.168` : lecture de PDF (compression)
- `@mediapipe/tasks-vision@0.10.14` et le modèle *selfie segmenter* : fond blanc automatique
- `https://i-pay.money/checkout.js` : bouton de paiement iMoney (page `paiement/` uniquement)

## Référencement

Chaque page publique a son titre, sa description, son adresse canonique, ses balises de partage et ses données structurées. `sitemap.xml` et `robots.txt` sont à la racine ; `admin/` et `compte/` sont exclus. Après publication, déclarez le site dans Google Search Console (propriété `https://kayan-aiki.itnetwork-solutions.com/`) et envoyez `sitemap.xml`. Quand vous ajoutez une page, ajoutez-la aussi dans `sitemap.xml`.

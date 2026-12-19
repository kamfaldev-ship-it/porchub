# Journal PorcHub

Une entrée par séance : décisions prises, patterns utilisés, erreurs corrigées, reste à faire.
Les entrées les plus récentes sont en haut. Aucun mot de passe ni numéro personnel ici (fichier versionné).

---

## 2026-12-03

### Décisions

- **Logo unique partout.** L'admin affichait le cochon sans chapeau de la maquette admin. Le logo officiel (`assets/images/icon.png`, le cochon cuisinier dans le cœur orange) est maintenant dans la barre latérale et sur la page de connexion de l'admin.
  - Reste à aligner : l'écran 01 (Commencer) de l'app montre encore la mascotte de la maquette.
- **Positionnement premium.** « Maquis » et « Vendeur de rue » sont supprimés. Les 5 catégories :

  | Clé | Libellé |
  |---|---|
  | `four` | Restaurant |
  | `grill` | Rôtisserie & grill (remplace « porc braisé ») |
  | `lounge` | Lounge & bar-grill |
  | `boucher` | Boucherie-charcuterie |
  | `traiteur` | Traiteur & événements |

  - Les vendeurs peuvent choisir les 5 (avant : 4 sans le braisé).
  - « Chez Kamfal » est passé en `lounge`, au choix des propriétaires.
  - Les spots d'essai sont renommés : Le Lounge d'Angré, Nanan Lounge, Maison Adjoua Traiteur…
  - Les filtres rapides de la carte sont : Ouvert maintenant, Grill, Lounge, Livraison.
- **Préparation des stores.**
  - `eas.json` a trois profils : development, preview (APK interne) et production (autoIncrement). Le numéro de version est géré par EAS (`appVersionSource: remote`).
  - Le compte Expo est « kamfal ».
  - `app.json` :
    - iOS : `supportsTablet: false` et `ITSAppUsesNonExemptEncryption: false`, pour ne pas avoir à remplir la question sur le chiffrement.
    - Android : les permissions sont listées explicitement, et `ACTIVITY_RECOGNITION` est bloquée.
- **Textes légaux.**
  - Éditeurs : les deux fondateurs (personnes physiques), Abidjan. Contact public : `kamfal.dev@gmail.com`.
  - Les conditions d'utilisation et la politique de confidentialité sont rédigées (premier jet, à faire relire par un juriste).
  - Le site public est https://porchub-legal.kamfal.workers.dev, avec les pages `/conditions`, `/confidentialite` et `/suppression-compte` (cette dernière est obligatoire chez Google).
  - Engagements pris dans les textes :
    - signalements traités sous 24 h (règle Apple 1.2) ;
    - suppression de compte demandée par e-mail faite sous 7 jours ;
    - réponse aux demandes sur les données sous 30 jours.
  - Réponses aux questionnaires App Privacy (Apple) et Data safety (Google) : `store/confidentialite-stores.md`.
- **Comptes de démonstration** pour les vérificateurs, créés sur le vrai projet avec l'accord explicite des propriétaires :
  - un client et un vendeur ;
  - le spot de démo est en attente, donc invisible sur la carte publique ;
  - les identifiants sont dans `store/comptes-demo.md`, exclu de git.
- L'admin est republiée avec les nouvelles catégories.

### Patterns

- **Une seule source pour les catégories.** `SPOT_TYPES` et `isSpotType` sont dans `src/data/spots.ts`. Ils servent aux filtres, à la légende, à la validation des données du serveur (`remote.ts`) et aux vignettes de l'admin.
  - Les libellés sont dans `TYPE_LABELS` (`src/data/logic.ts`).
  - Côté vendeur, ce sont les `VENDOR_TYPES` (`src/data/vendor.ts`).
- **Dessins propres au projet séparés des symboles générés.** `src/ui/accessories.ts` contient les accessoires de chaque catégorie. Lounge (haut-de-forme) et traiteur (cloche) ont été dessinés à la main. `symbols.generated.ts` reste extrait des maquettes et ne doit pas être modifié à la main.
- **Migration qui demande une décision au lieu de la prendre.**
  - Le script s'arrête et nomme les vrais spots concernés.
  - Le choix se fait par un paramètre en tête de script : `set_config('porchub.nouvelle_categorie', …)`.
  - Jamais de valeur par défaut imposée aux données des utilisateurs.
- **Modifier une fonction SQL sans la recopier.** On lit sa définition avec `pg_get_functiondef(...)`, on remplace le texte visé, puis on l'exécute. Le script s'arrête si le texte attendu est introuvable. Utilisé pour la liste des catégories dans `submit_spot`.
- **Migrations relançables.** Les tests exécutent toutes les migrations deux fois. Le script d'origine des spots d'essai utilise maintenant `insert … select … where not exists` au lieu de `on conflict do nothing`.
- **Spots d'essai.** Le test vérifie maintenant qu'après toutes les migrations, la base correspond à `src/data/spots.ts`. Avant, il comparait un fichier généré. `scripts/make-seed.mjs` est supprimé : il réécrivait une migration déjà exécutée.
- **Textes légaux depuis une seule source.**
  - Ils sont dans `src/data/legal.ts`.
  - L'app les affiche avec `TextPage`, qui accepte maintenant `footer` et `children`.
  - Le site public est généré par `scripts/deploy-legal.mjs` (`npm run deploy:legal`, ou `--build` pour seulement construire).
  - Le contact du support (`SUPPORT.email`) vient de `LEGAL`.
- **Sites statiques sur Cloudflare.** On utilise des Workers de fichiers statiques (`wrangler.admin.jsonc` et `wrangler.legal.jsonc`), avec un fichier `_headers` : X-Frame-Options DENY, CSP, no-referrer, nosniff.

### Erreurs corrigées

- **`on conflict do nothing` ne protège pas d'une contrainte CHECK.**
  - Symptôme : en relançant le script des spots d'essai après le changement de catégories, il échouait (`spots_type_check`).
  - Cause : la contrainte est vérifiée avant le conflit.
  - Correction : les lignes déjà présentes sont filtrées avant l'insertion.
- **Le test « premier administrateur » cassait** depuis que `supabase/admin-premier.sql` contient le vrai numéro. Le test remplace maintenant le numéro, quel qu'il soit, par une expression régulière.
- **Le robot attendait encore les filtres « Braisé » et « Maquis »** et s'arrêtait au bout de 30 s. Libellés mis à jour.
- **Un test Jest attendait le texte de remplacement « [EMAIL DE SUPPORT] ».** Il vérifie maintenant le vrai contact, et le parcours Conditions → Confidentialité est testé.
- **Le premier jet de la politique de confidentialité parlait de photos**, alors que les vendeurs n'envoient que des vidéos. Corrigé dans les textes et dans les réponses aux stores.
- **iPhone : « Could not connect to development server ».** Expo Go a essayé de charger avant que le serveur soit prêt, puis l'adresse du Mac a changé avec le Wi-Fi. Solution : recharger, ou scanner à nouveau le QR code sur le même Wi-Fi. Aucune modification du code.
- **Connu, non corrigé :** le test de base « vidéos : l'équipe… » échoue rarement lors d'un passage complet et passe toujours seul. Piste : l'ordre par `created_at` quand deux vidéos sont créées au même instant.

### Vidéo de présentation (HyperFrames)

- **Outil.** HyperFrames (HeyGen, open source, Apache 2.0) est installé avec FFmpeg (Homebrew). Le projet est dans `../video-presentation/`.
- **Décision.** Le scénario retenu par les propriétaires est le B, « Les 5 mascottes ». Les deux autres sont dans `STORYLINES.md`, le plan chiffré dans `SPEC.md`.
- **Format.** 31,5 s, vertical 1080×1920, 30 i/s. Le fichier rendu est `porchub-presentation.mp4`, avec une copie sur le Bureau. La version 1 est sans son.
- **Patterns.**
  - Uniquement de vrais éléments de l'app :
    - les mascottes sont générées depuis `symbols.generated.ts` et `accessories.ts` ;
    - les fiches sont découpées de l'app web (serveur Expo), sur le nom, le badge et la note ;
    - le logo et les polices Fredoka sont ceux de l'app.
  - La carte d'Abidjan est stylisée en SVG ; la caméra est une transformation GSAP du « monde ».
- **Erreurs corrigées.**
  - La mascotte précédente et des noms de commune chevauchaient les titres. Correction : la caméra remonte vers le nord, et seul le nom de la commune visitée s'affiche.
  - Des textes sortaient des zones sûres de TikTok et Reels.
  - L'orange était trop clair sur le crème. Il est remplacé par `#B2450B`.
  - Deux fiches s'affichaient « Fermé » à l'heure de la capture. Elles sont remplacées par des spots ouverts : Boucherie Koffi et Le Coin du Porc.

### Deuxième vidéo : scénario A, « Ce soir, on mange où ? »

- **Décision.** Les propriétaires ont aussi demandé le scénario A. Le projet est dans `../video-soir/`, le rendu est `porchub-ce-soir.mp4` (28,2 s, 1080×1920), avec une copie sur le Bureau. Il est muet pour l'instant.
- **Histoire.**
  - Un message de 19 h 02 : « On mange du porc ce soir ? ».
  - Le vrai parcours dans l'app : la carte de Cocody, puis un toucher sur « Grill », puis la carte de Chez Tantie Awa, la fiche, et un toucher sur « Itinéraire ».
  - La réponse « J'arrive ! », puis la fin.
- **Pattern.** On zoome sur l'élément touché en calculant le décalage pour garder ce point fixe : `t = Q − C − s·(P − C)`.
- **Erreur corrigée.** La fiche ouverte montrait la zone « vidéo du spot » vide et « [ADRESSE] ». Le panneau est recomposé avec les deux vrais morceaux découpés : nom, étoiles et horaires, puis prix, plats et boutons.

### Vidéos, version 2 (plus riches)

- **Décision.** Les propriétaires ont jugé les versions 1 trop simples (« deux ou trois informations par écran »). Les deux vidéos ont été réécrites avec beaucoup plus de contenu réel.
- **A, « Ce soir, on mange où ? »** (45,4 s) :
  - une discussion de groupe donne quatre exigences : pas loin, max 5 000 F, bien noté, encore ouvert ;
  - elles deviennent un « cahier des charges » affiché en haut pendant tout le parcours, coché critère par critère (0/4 → 4/4) ;
  - le parcours dans l'app : carte, filtres réglés un par un (le bouton passe de « Voir 13 spots » à 11, puis à 9), liste triée par distance, note 4,8 avec les 214 avis, réponse du spot, horaires du jour, menu (Porc braisé 3 500 F), Y aller ;
  - le spot est partagé dans la discussion et les amis répondent ;
  - un récapitulatif de 6 fonctions de l'app, puis le logo.
- **B, « Les 5 mascottes »** (51,4 s) :
  - une ouverture : « Envie de porc à Abidjan ? » et quatre questions ;
  - chaque arrêt de mascotte répond à une question avec une fonction différente : en un toucher (Appeler, WhatsApp, Itinéraire), horaires, prix, plats phares, livraison et équipements ;
  - un sous-titre qui nomme les 5 catégories ;
  - un nouveau passage vendeurs : « Tu tiens un spot ? », avec les vrais écrans Ma fiche, Menu et prix, Mes vidéos et Avis avec réponse.
- **Patterns.**
  - Les captures haute définition (×3) viennent toujours du **faux serveur**. Une copie temporaire du robot (`deviceScaleFactor: 3`) écrit dans `e2e/captures-hd/`, qui est ignoré par git. Un petit script jetable a capturé le parcours des filtres réglés.
  - Les scènes sont générées par script : `video-soir/gen-soir.py`, `video-presentation/gen-carte.mjs` et `gen-b.py`. On modifie le script, puis on régénère.
  - Les infos des bandeaux viennent de `src/data/spots.ts`. Aucun chiffre n'est inventé.
- **Erreurs corrigées.**
  - Des bulles de discussion se chevauchaient : l'espacement est maintenant fixe et chaque bulle tient sur une ligne.
  - Le compteur « 11 spots » cachait le filtre budget : il est déplacé sur la ligne « Ferme tard », qui n'est pas utilisée.
  - Le sous-titre des catégories était traversé par les mascottes : il a maintenant un fond crème.
  - Les étiquettes orange avec du texte blanc manquaient de contraste : le texte est passé en brun.
- **Son.**
  - Connexion HeyGen faite par les propriétaires.
  - Les bruitages viennent de la bibliothèque fournie avec HyperFrames : bulles, touchers, coches, glissements, logo. Ils sont placés par `video-presentation/sfx.py` (33 sons dans A, 35 dans B, chacun sur une piste libre).
  - Le CLI `heygen` v0.13.0 est installé dans `~/.local/bin`, avec le script officiel lu avant exécution (somme de contrôle vérifiée).
  - Musique tirée du catalogue HeyGen :
    - A : « upbeat smooth appetizing instrumental » ;
    - B : « African-inspired pop instrumental ».
  - Les morceaux font 30 et 35 s : ils sont bouclés avec un fondu enchaîné de 1,5 s, coupés à la durée de la vidéo, avec une fin en fondu de 2,5 s (`assets/music/musique.wav`). Volume 0,55, sous les bruitages.
  - `sfx.py` replace la musique et les bruitages à chaque génération, car `gen-soir.py` réécrit `index.html`.
- **Voix off (ElevenLabs).**
  - Scripts minutés dans `VOIX-OFF.json` de chaque projet : 11 répliques pour A, 10 pour B, environ 680 caractères chacun.
  - La voix ivoirienne de la bibliothèque (« David ») est refusée avec un compte gratuit (« Free users cannot use library voices via the API »). Les propriétaires ont d'abord choisi une voix gratuite, **Laura**, avec `eleven_multilingual_v2`. Ils l'ont trouvée « trop robotique ».
  - Voix retenue : **Jessica** (`cgSgspJ2msm6clMCkdW9`) avec le modèle **`eleven_v4`**, `language_code: fr`, sans réglages, choisie à l'écoute parmi 7 échantillons.
    - Leçon : toujours prendre le modèle ElevenLabs le plus récent (v4 ou v3) et ne pas accélérer la voix dans les réglages ; c'est ce qui rendait le résultat robotique.
    - `fit.py` coupe les silences et accélère au plus de 12 % les répliques qui débordent. Les fichiers bruts restent dans `assets/voix/brut/`.
    - Si une réplique déborde encore, on raccourcit le texte ou on décale son début.
  - ⚠️ Licence gratuite ElevenLabs : pas d'usage commercial, et ElevenLabs doit être crédité. Avant une diffusion publicitaire, il faudra passer en Starter et régénérer (même script, `vo.py --force`).
  - La clé est rangée hors du projet, dans `~/.config/porchub/elevenlabs.key` (droits 600). Elle a été collée dans la conversation : à régénérer.
  - Pattern : un fichier par réplique, placé à son temps. `vo.py` vérifie que chaque réplique se termine avant la suivante ; les répliques trop longues ont été raccourcies ou décalées.
  - La musique baisse à 40 % pendant la voix, grâce à une courbe de volume sur la piste musique générée par `sfx.py`.
- **iPhone.**
  - Demande des propriétaires : chaque téléphone montré doit être un iPhone.
  - Les cadres sont dessinés par `iphone.py` (copié dans les deux projets) : bande en titane, Dynamic Island avec caméra, barre d'état iOS (heure, réseau, Wi-Fi, batterie), boutons latéraux, barre d'accueil.
  - **Format exact, à la demande des propriétaires.** Les captures sont refaites au format iPhone 15/16 Pro, 393 × 852 points, en ×3 (1179 × 2556 pixels) :
    - le robot (copie temporaire, faux serveur) et le script du parcours capturent la zone utile, 393 × 764 points ;
    - on ajoute ensuite 54 points de barre d'état en haut et 34 points de zone d'accueil en bas, chacun de la couleur du bord de l'écran (`*-ip.png`) ;
    - les captures sont dans `e2e/captures-ip/`, ignoré par git.
  - Au passage, le robot complet a tourné à cette taille : « Aucun problème détecté ».
  - Les touchers en bas d'écran (« Voir 9 spots », « Y aller ») ont été recalés de 80 points vers le haut.
- **Avertissements restants, acceptés.** Quelques textes sont près du bas de l'écran, dans la zone des boutons TikTok et Reels.

### 5 décembre 2026 : vidéo v4, dans le style de la pub WhatsApp Events
- **Demande :** se rapprocher d'une pub WhatsApp Events envoyée par les propriétaires (42 s, musique seule, texte court, morceaux d'app agrandis, visages en ronds, polaroïds, moment vécu, logo). On reprend la façon de raconter, pas l'identité de WhatsApp.
- **Projet :** `../video-v4/` (42,0 s, musique seule, sans voix). Le fichier `gen-v4.py` écrit les 9 scènes et `index.html` : accroche, nouveau, trouve, ouvert, prix, partage, tout, vrai, fin.
- **Matière :**
  - morceaux d'interface découpés dans les vraies captures de l'app (`assets/ui/`) ;
  - visages et polaroïds tirés des vidéos de Docteur Porco ;
  - plan de fin : lui à table au Banquet des Rois, ralenti à 0,8×.
- **Règles suivies :**
  - Le texte orange sur fond crème passe en `#B2450B` (sinon le contraste est trop faible) ; le texte sur fond orange est en brun.
  - Rien d'écrit sous 1248 px.
  - Aucune note ni fiche n'est posée sur les vrais commerces.
- **Visages :** les amis du Docteur et une vendeuse du Banquet apparaissent en ronds. Il faut leur accord, comme pour les commerces.

### 5 décembre 2026 : vidéos version 3, scènes de vie avec Docteur Porco
- **Demande des propriétaires :** « pas uniquement l'app », des scènes de vie quotidienne avec du motion design par-dessus, comme les vidéos de WhatsApp.
- **Source des images :**
  - La génération par IA (HeyGen) a été refusée : il faut un abonnement HyperFrames Pro, qui n'a pas été pris.
  - Les propriétaires ont choisi les vidéos du créateur TikTok **@docteurporco**. Ils collaborent avec lui, et il est d'accord pour apparaître avec son nom.
  - Ses vidéos ont été récupérées avec yt-dlp dans `../rushes-docteur-porco/`. On n'y prend que ses vidéos à lui. Ne jamais reprendre les extraits d'autres créateurs sans leur autorisation.
- **Ce qui est utilisable :**
  - Ses vlogs de visites sont propres : Gabi Grill, Le Banquet des Rois, Yanka Food.
  - Ses vidéos face caméra ont toutes des sous-titres incrustés. On n'en garde que le visage, recadré dans un rond, et sa voix qui dit « Je suis Docteur Porco » (0 à 2,2 s).
- **Projets :** `../video-soir-v3/` (56,8 s) et `../video-presentation-v3/` (68,7 s), copiés depuis la v2, qui reste intacte.
  - `v3-scenes.py` écrit les scènes nouvelles :
    - `docteur` : son visage, son nom et sa voix ;
    - `sortie` : taxi, four, service, dégustation, sourire ;
    - `categories` : Restaurant, Rôtisserie & grill, Traiteur, puis lounge et boucherie en motion design ;
    - `equipe` : la patronne et les vendeuses.
  - `v3-root.py` décale les scènes, les voix et les bruitages de la v2, insère les scènes nouvelles et boucle la musique.
  - Pour refaire : `python3 v3-scenes.py`, puis recopier l'`index.html` de la v2 et lancer `python3 v3-root.py soir|mascottes`.
- **Règles suivies :**
  - Les trois commerces filmés ne sont pas dans PorcHub : aucune fiche ni note n'est posée sur leurs images.
  - Avant diffusion, il faut leur accord, demandé par Docteur Porco, qui peut aussi les inviter sur l'app.
- **Pièges :**
  - Zone sûre des vidéos verticales : le texte doit rester entre 288 et 1248 px en hauteur, et entre 120 et 888 px en largeur (780 px sous 840 px de hauteur). Les légendes sont donc centrées sur x = 450, pas sur 540.
  - Les vlogs TikTok ont des coupes toutes les 1 à 2 secondes. Il faut vérifier chaque clip au début, au milieu et à la fin.
  - La première image de sa vidéo de présentation est un zoom flou : le clip commence à 0,3 s, avec l'image figée au début.
- **Retours des propriétaires (même jour) :**
  - L'intro où le Docteur parle a été retirée des deux films.
  - De meilleurs plans ont été choisis pour les catégories :
    - Restaurant : la salle, puis l'assiette (Banquet des Rois) ;
    - Rôtisserie & grill : le chef au grill (Gabi Grill) ;
    - Lounge & bar-grill : le néon, le canapé et le bar (Banquet des Rois) ;
    - Traiteur : les barquettes (Yanka Food).
  - Boucherie-charcuterie reste en mascotte : aucune image dans ses vidéos.
  - Les 13 autres vidéos de son compte sont face caméra ou montrent des images d'autres personnes : à ne pas utiliser.
  - Durées : « Ce soir » 53,4 s, présentation 68,0 s. Une légende `None` dans `v3-scenes.py` fait passer plusieurs plans sous la même légende.
- **Présentation, dernière version (58,1 s) :**
  - La scène catégories séparée est supprimée.
  - Les plans réels passent par-dessus la carte (scène `vrai`, de 31,35 à 35,85 s), calés sur la voix b07 « Rôtisseries, lounges, boucheries, traiteurs ». Un plan par mot, plus le plat du restaurant juste après « le resto ».
  - La carte dure 1 s de plus, pour tenir « Tout le porc d'Abidjan ».
  - Les textes de la carte qui passent sous ces plans sont marqués `data-layout-allow-occlusion`.
  - On ne met pas les vrais commerces à côté des fiches inventées de la carte : ce serait trompeur.
- **Autre constat :** le dossier `app/node_modules` a disparu entre le 4 et le 5 décembre, sans action de notre part. Réinstaller avec `npm ci`.

### 4 décembre 2026 : connexion sans mot de passe : e-mail pour les clients, WhatsApp pour les vendeurs (choix final)
- **Décision des propriétaires :** à cause de la limite Meta (250 personnes différentes par 24 h sans vérification d'entreprise), WhatsApp est réservé aux **vendeurs** (et à l'équipe). Les **clients** se connectent avec leur **e-mail + un code** reçu par e-mail. Plus aucun mot de passe. Remplace l'entrée « WhatsApp pour tout le monde » ci-dessous.
- **Principe :** tout passe par les codes natifs de Supabase (`signInWithOtp` puis `verifyOtp`). Le compte se crée au premier code validé. Supabase tire, limite et vérifie les codes : plus de table de codes maison.
- **App :**
  - `src/auth/credentials.tsx` : `useLogin('email' | 'phone')` et `LoginField` remplacent `useCredentials` et `CredentialFields`.
  - `/connexion` (clients) : « Connecte-toi avec ton e-mail. », bouton « Recevoir mon code », lien « Tu tiens un spot ? Connexion vendeur ».
  - `/vendeur/compte` et la connexion admin : numéro WhatsApp + code. Un compte client (e-mail) qui ouvre l'espace vendeur doit se connecter avec un numéro.
  - Écran 17 (`CodeScreen`) : dit où le code est parti (« par e-mail à… » ou « sur WhatsApp au… »).
  - `me.session` peut être un e-mail ; profil et gestion l'affichent avec `accountLabel`.
  - Après un code WhatsApp, l'app appelle `mark_phone_verified()`.
- **Serveur :**
  - Migration `20261205000000_verif_numero.sql` réécrite (jamais lancée) : interrupteur `verif_numero`, `profiles.verified_phone`, `mark_phone_verified()` et le contrôle dans `submit_spot` (`NUMERO_A_VERIFIER`). `mark_phone_verified` refuse un compte avec e-mail et une session qui ne vient pas d'un code (`amr`).
  - `send-sms` (Send SMS Hook) envoie maintenant le code sur WhatsApp par Infobip si `INFOBIP_API_KEY` et `INFOBIP_WHATSAPP_FROM` sont définis, sinon par SMS. 5 codes par numéro et par 24 h (3 si SMS).
  - Supprimés : `verify-phone`, `_shared/otpcom.ts`, `my_phone_status`, les fonctions `phone_code_*` et le contrôle `guard_verified_review` (les avis ne demandent plus de numéro).
- **Robot :** le faux serveur gère `/auth/v1/otp` et `/auth/v1/verify` ; le bon code est toujours `123456`.
- **Vérifications :** types et lint sans avertissement ; Jest 216/216 ; base 46/46 ; robot complet « Aucun problème détecté ». Piège : le numéro affiché contient des espaces insécables, donc un contrôle du robot doit utiliser `\s` et pas une espace.
- **Essai Infobip (100 WhatsApp gratuits) :** utilisable pour tester, mais seulement vers les numéros validés dans le portail Infobip, et depuis l'expéditeur d'essai partagé `447860088970`. Un vendeur inconnu ne recevra rien avant la sortie de l'essai.
- **À faire côté propriétaires, dans cet ordre :**
  1. **E-mail :** créer un compte Resend (gratuit jusqu'à 3 000 e-mails par mois), vérifier un domaine d'envoi, puis dans Supabase › Authentication › SMTP, mettre les identifiants Resend. Le SMTP intégré de Supabase est limité à quelques e-mails par heure : inutilisable en vrai.
  2. Supabase › Authentication › Email Templates › « Magic Link » : mettre le code `{{ .Token }}` dans le message (sinon l'e-mail contient un lien et pas de code). Garder une durée de validité du code courte (10 minutes environ).
  3. **WhatsApp :** compte Meta Business « PorcHub » (en particulier), puce neuve jamais utilisée sur WhatsApp, branchée comme expéditeur dans Infobip ; quitter l'essai Infobip et ajouter du crédit ; **renouveler la clé Infobip** (elle est passée dans la conversation).
  4. Supabase › Authentication › Providers › Phone : activer, puis Hooks › Send SMS : pointer sur la fonction `send-sms`.
  5. Avec accord explicite : lancer les migrations `20261204000000_sms.sql` et `20261205000000_verif_numero.sql`, déployer `send-sms` avec ses secrets (`SMS_PROVIDER=infobip`, `INFOBIP_API_KEY`, `INFOBIP_BASE_URL`, `INFOBIP_WHATSAPP_FROM`, `SEND_SMS_HOOK_SECRET`), puis `npm run deploy:legal`.
  6. Comptes de démo des stores : les déclarer comme « numéros de test » dans Supabase (Phone › Test OTP), avec un code fixe. Rien n'est envoyé.
  7. Une fois tout testé : allumer `verif_numero`.
- **5 décembre 2026, fait sur le vrai projet (accord explicite du propriétaire) :** les migrations `20261204000000_sms.sql` et `20261205000000_verif_numero.sql` ont été lancées par l'API de gestion Supabase (jeton personnel rangé dans `~/.config/porchub/supabase.token`). Contrôlé : `sms_envois` avec RLS, `verif_numero` éteint, `mark_phone_verified` ouvert aux comptes connectés seulement, `sms_autorise` au rôle service seulement, contrôle présent dans `submit_spot`. La fonction `send-sms` est déployée (`--no-verify-jwt --use-api`) avec `SMS_PROVIDER`, `INFOBIP_API_KEY`, `INFOBIP_BASE_URL` et `INFOBIP_WHATSAPP_FROM` (expéditeur d'essai). Un appel sans signature reçoit 401. Il manque `SEND_SMS_HOOK_SECRET`, que Supabase génère au branchement du hook.
  - Piège : un `pbpaste` lancé juste après avoir copié la commande enregistre la commande elle-même. Pour ranger un secret, on passe par TextEdit (`open -e fichier`).
  - Piège : la CLI Supabase refuse tout déploiement lancé par un agent sans `--yes`, même avec un jeton valide.
- **Anciens comptes « numéro + mot de passe » :** ils se reconnectent par code WhatsApp sur leur numéro (même compte). Leur numéro n'est pas « prouvé » avant ce premier code.

### 4 décembre 2026 : code de vérification sur WhatsApp pour tout le monde (Infobip)
- **Décision des propriétaires :** chaque compte, client ou vendeur, confirme son **numéro WhatsApp** par un code. Il n'y a plus de séparation avec Google, Apple ou l'e-mail.
- **Essai réel :** un code envoyé par WhatsApp depuis l'expéditeur d'essai d'Infobip a été **reçu**. Un SMS d'essai, lui, a été refusé : le compte d'essai n'a pas accès aux SMS (`EC_ACCOUNT_NOT_PROVISIONED_FOR_CHANNEL`).
- **Prix :** Infobip affiche 0,006 $ par message d'authentification WhatsApp vers la Côte d'Ivoire. Le modèle `authentication` (`fr`) est déjà approuvé : il contient le texte, le code et le bouton « Copier le code ».
- **Serveur :**
  - `infobip.ts` gagne `whatsapp()`, qui envoie `POST /whatsapp/1/message/template` avec le code dans le corps et dans le bouton URL.
  - Dans `verify-phone`, WhatsApp est utilisé si `INFOBIP_WHATSAPP_FROM` est défini. `channel: 'sms'` force l'envoi par SMS.
  - La migration s'appelle désormais `20261205000000_verif_numero.sql` (renommée avant toute exécution). L'interrupteur devient `verif_numero`, et la migration ajoute `my_phone_status()` (pour l'app) et le contrôle `guard_verified_review` (nouvel avis).
- **App :**
  - Le champ s'appelle « Ton numéro WhatsApp ».
  - Après une connexion ou une inscription, si `phoneStatus()` vaut `a_verifier`, le code part et l'écran 17 s'affiche (« Code envoyé sur WhatsApp… », « Pas de WhatsApp ? Recevoir par SMS »).
  - La même chose se passe avant l'envoi d'un spot.
- **Pour la production :**
  - Il faut un compte Meta Business « PorcHub », créé comme particulier : pas besoin d'entreprise pour commencer.
  - Il faut une puce jamais utilisée sur WhatsApp, branchée comme expéditeur dans Infobip.
  - Sans vérification d'entreprise, la limite est de **250 personnes différentes par 24 h glissantes**, pour les messages envoyés en premier par l'entreprise.
  - Pour passer à la production, il faut quitter l'essai d'Infobip.
- **Tests :** une fois, un test de base (vidéos) a échoué au premier lancement puis est passé au suivant (48 sur 48). Même phénomène que pour les tests d'écran sous charge.

### 4 décembre 2026 : Infobip ajouté (SMS, environ 0,13 $), en attendant otp.com ou Orange
- `supabase/functions/_shared/infobip.ts` envoie par `POST /sms/2/text/advanced` (en-tête `App <clé>`). Un statut `REJECTED` compte comme un échec. Il lit aussi le crédit (`/account/1/balance`).
- Secrets à prévoir : `SMS_PROVIDER=infobip`, `INFOBIP_API_KEY`, `INFOBIP_BASE_URL` (adresse du compte) et `INFOBIP_SENDER` (facultatif). La fonction `verify-phone` passe par Infobip quand `OTP_API_KEY` est absent.
- Essai depuis l'ordinateur : `node scripts/infobip-sms.mjs solde | envoyer 07…`. La clé est dans `~/.config/porchub/infobip.key`, en 600, hors du projet. Elle a été collée dans la conversation : à renouveler.
- Le 4 décembre, la clé a été acceptée, avec 0 USD de crédit (compte d'essai).
- Tests Jest : sous forte charge, quelques tests d'écran échouent parfois par lenteur, puis passent tous au lancement suivant (222 sur 222).

### 4 décembre 2026 : otp.com (code par WhatsApp à environ 0,005 $) choisi, mais la Côte d'Ivoire est bloquée
- **Décision des propriétaires :** **tout le monde** confirmera son numéro par un code WhatsApp, envoyé par otp.com depuis son propre compte WhatsApp vérifié. Il n'y a donc pas besoin d'entreprise ni de vérification Meta. Ça remplace la séparation « vendeurs par SMS, clients par Google, Apple ou e-mail ».
- **Fait :**
  - `supabase/functions/_shared/otpcom.ts` (send, resend, verify) : otp.com tire et vérifie le code, on ne garde que son `otp_id`.
  - `verify-phone` passe par otp.com si le secret `OTP_API_KEY` existe, et sinon par notre propre code envoyé en SMS.
  - Dans la migration 20261205 (pas encore exécutée) : `phone_codes.otp_id`, `phone_code_get` et `phone_code_approve`.
- **Blocage constaté à l'inscription chez otp.com :** « Destination country is blocked: CI ». Il faut leur demander d'ouvrir la Côte d'Ivoire (info@otp.com) avant d'aller plus loin. En attendant, les écrans « numéro WhatsApp pour tous » ne sont pas faits.

### 4 décembre 2026 : numéro des vendeurs vérifié par SMS (Twilio), clients sans SMS
- **Décision des propriétaires :**
  - Orange exige un nom d'expéditeur approuvé avant tout achat ; demande envoyée, réponse attendue.
  - En attendant, **seuls les vendeurs reçoivent un SMS**, par Twilio : ils sont peu nombreux, donc le coût reste faible.
  - Les clients passeront plus tard à Google, Apple ou un code par e-mail. C'est l'étape suivante, pas encore faite.
- **Montage :** l'app appelle la fonction `supabase/functions/verify-phone/`, avec les actions `send` et `check`.
  - Le code est tiré par la fonction et gardé en base sous forme d'empreinte : 10 minutes, 5 essais, 3 SMS par jour et par numéro (`sms_autorise`).
  - Si le code est bon, le profil passe `phone_verified = true`, avec `verified_phone`.
  - Ça ne dépend pas de la confirmation par téléphone de Supabase Auth, qui reste coupée, ni du hook.
- **Fournisseur au choix** avec le secret `SMS_PROVIDER` (`twilio` par défaut, ou `orange`). Code commun dans `supabase/functions/_shared/` (`sms.ts`, `twilio.ts`, `orange.ts`). Passer à Orange plus tard ne demande ni nouvelle version de l'app ni changement de code.
- **Serveur :** la migration `20261205000000_verif_numero.sql` fait trois choses.
  - Elle crée l'interrupteur `server_flags.verif_numero`, **éteint** par défaut.
  - Elle crée les tables et fonctions des codes, réservées à la clé de service.
  - Elle modifie `submit_spot` : quand l'interrupteur est allumé, un compte non vérifié reçoit `NUMERO_A_VERIFIER`.
- **App :** sur « Envoyer mon spot », si le serveur répond `NUMERO_A_VERIFIER`, le SMS part, l'écran 17 s'affiche, puis le spot est renvoyé une fois le code bon. Tant que l'interrupteur est éteint, rien ne change.
- **Choix technique :** on ne s'appuie pas sur `phone_confirmed_at` de Supabase. La confirmation coupée le remplit dès l'inscription, et une connexion par code e-mail serait aussi « otp ».
- **`tsconfig` :** `allowImportingTsExtensions` est activé, parce que les fichiers Deno s'importent avec `.ts`. Les `index.ts` des fonctions sont exclus du contrôle de types (imports `https:` et `Deno`).
- **Mise en route sur le vrai projet** (avec l'accord des propriétaires) :
  1. Exécuter `20261204000000_sms.sql` puis `20261205000000_verif_numero.sql`.
  2. Créer les secrets `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` et `TWILIO_FROM`.
  3. Déployer avec `supabase functions deploy verify-phone`.
  4. Faire un essai réel.
  5. Marquer les deux comptes de démo vérifiés (`update public.profiles set phone_verified = true where id in (…)`, voir `store/comptes-demo.md`) : les vérificateurs d'Apple et de Google ne recevront pas de SMS.
  6. Allumer l'interrupteur.
- **Côté Twilio :** n'autoriser que la Côte d'Ivoire (Messaging › Geo permissions) contre la fraude aux SMS, et vérifier quel expéditeur Twilio accepte vers la Côte d'Ivoire (numéro ou nom).

### 4 décembre 2026 : codes SMS par Orange (au lieu de Twilio)
- **Décision des propriétaires :**
  - Twilio et Plivo coûtent environ 0,30 à 0,50 $ par SMS vers la Côte d'Ivoire : trop cher.
  - WhatsApp Business demande une entreprise vérifiée pour dépasser environ 250 envois par jour : pas d'entreprise pour l'instant.
  - Laaffic (revendeur basé à Singapour) a des avis douteux sur la livraison.
  - Retenu : **l'API « SMS Côte d'Ivoire » d'Orange**. Environ 7 à 16 FCFA le SMS, vers **tous les opérateurs**, payée en crédit ou en Orange Money, sans entreprise exigée.
- **Montage :** Supabase Auth → « Send SMS Hook » → fonction `supabase/functions/send-sms/` → Orange.
  - `orange.ts` est sans dépendance : il sert aussi à Jest et à `scripts/orange-sms.mjs`. Il gère le jeton d'une heure (réutilisé, redemandé une fois sur 401) et l'envoi depuis `tel:+2250000` (réponse 201 attendue).
  - `index.ts` (Deno) vérifie la signature du hook, applique le quota, puis envoie. Il est exclu de `tsc` (imports Deno).
- **Quota :** migration `20261204000000_sms.sql` (`sms_envois`, `sms_autorise`). Au plus **3 SMS par numéro et par 24 h**, comme l'exigent les conditions d'Orange (article 4.9). Réservé à la clé de service.
- **App :**
  - `signUp` sans session renvoie `needsCode` : l'écran 17 (code) remplace le formulaire.
  - `signIn` d'un compte jamais confirmé renvoie un nouveau code.
  - `verifyCode` et `resendCode` ont été ajoutés, et l'écran 17 affiche maintenant les erreurs.
  - Tant que la confirmation par téléphone est coupée dans Supabase, rien ne change pour l'utilisateur.
- **Secrets :**
  - L'en-tête « Basic » d'Orange est rangé dans `~/.config/porchub/orange-sms.auth` sur l'ordinateur, et ira dans les secrets de la fonction en ligne.
  - Il est apparu dans une capture d'écran de la conversation : à renouveler.
- **Points d'Orange à surveiller :**
  - La FAQ reconnaît des **problèmes de livraison vers MTN** : à tester avec un vrai numéro 05.
  - Le nom d'expéditeur « PorcHub » (11 caractères au plus) se demande dans « Request SN ». Il faut jusqu'à 5 jours ouvrés, et 15 pour MTN.
  - Pas de SMS entre 22 h et 6 h sauf à la demande du destinataire : un code demandé en fait partie.
- **Reste à faire, avec l'accord des propriétaires (vrai projet) :**
  - exécuter la migration ;
  - déployer la fonction et ses secrets ;
  - activer le hook et « Confirm phone » dans Supabase ;
  - faire un essai réel ;
  - mettre en ligne les nouveaux textes légaux (`npm run deploy:legal`).

### 4 décembre 2026 : fiches des stores
- `store/fiche-stores.md` contient les textes App Store et Google Play.
  - Longueurs vérifiées : sous-titre 28 sur 30, texte promotionnel 147 sur 170, mots-clés 95 sur 100, description courte Google 75 sur 80.
  - Rien n'est promis que l'app ne fasse pas encore. Les photos dans les avis ne sont pas encore actives, donc non annoncées.
- Visuels :
  - 6 captures Apple de 6,9 pouces (1320 × 2868) ;
  - 6 captures Google (1080 × 1920, au format 9:16 recommandé ; le 6,9 pouces d'Apple dépasse le rapport 2:1 que Google autorise) ;
  - la bannière Google (1024 × 500) et l'icône 512.
- Nouveau mode du robot : `ROBOT=store`. Il capture au format exact de l'iPhone avec des données présentables, puis `e2e/store-visuels.mjs` monte les images.
- Leçon : la fiche complète (`07-fiche`) lit les spots intégrés et garde « [ADRESSE] ». On ne l'utilise donc pas dans les visuels tant que les vraies adresses ne sont pas là.
- SMS : rappel de la décision du 28 novembre (méthode B, numéro et mot de passe sans SMS). Les SMS ne bloquent pas les stores, car les vérificateurs utilisent les comptes de démo.

### 4 décembre 2026 : animations et transitions (UI/UX)
- **Décision : uniquement l'API `Animated` de React Native**, avec le moteur natif hors web.
  - Pourquoi : elle fonctionne dans Expo Go et dans Jest sans réglage. Reanimated est installé mais pas utilisé.
  - Seul ajout : `expo-haptics`, inclus dans Expo Go, pour les petites vibrations.
- **Source unique : `src/ui/motion.tsx`.**
  - Durées `DUR` et courbes.
  - `useReducedMotion` : tout s'arrête si le téléphone demande moins d'animations.
  - `haptic` : `tap`, `light` et `success`.
  - `Press` : le bouton s'enfonce puis rebondit.
  - `Appear` : fondu avec une petite montée. `stagger(i)` décale de 45 ms chacun des 8 premiers éléments.
  - `Pop` : rebond quand une valeur change.
  - `Float` : la mascotte arrive puis flotte.
- **Ce qui bouge :**
  - Tous les `Btn`, `Chip`, `SpotItem` et les onglets s'enfoncent au toucher.
  - L'onglet actif rebondit et son point apparaît.
  - Les listes arrivent en cascade : liste, favoris, résultats.
  - L'interrupteur glisse et change de couleur en douceur.
  - Le cœur de la fiche et les étoiles « popent ».
  - Les toasts arrivent avec un petit ressort.
  - Les feuilles (`Sheet`) montent avec un ressort, puis redescendent plus vite quand on les ferme à la main.
  - Le chargement passe d'un clignotement à un reflet qui parcourt les squelettes.
  - Les mascottes `live` des écrans d'accueil et des états vides arrivent puis flottent.
  - Avis publié : vibration de réussite.
- **Navigation :**
  - Écrans poussés : `ios_from_right` sur les deux systèmes.
  - Onglets : fondu.
  - Filtres : montée par le bas.
  - Fondu partout si l'utilisateur a demandé moins d'animations.
- **Lancement :**
  - `LaunchSplash` prend le relais du splash natif, avec le même fond et le même logo de 200 px. Le logo « bat » une fois puis s'efface en moins d'une seconde, sans jamais bloquer le doigt ; il disparaît de toute façon au bout de 2 s.
  - L'entrée de l'écran 01 (halo, mascotte, nom, slogan, bouton) commence à ce moment-là. Le dessin de l'écran 01 ne change pas, car son alignement sur le logo officiel attend toujours l'accord.
- **Pièges :**
  - Avec le moteur natif, l'arbre de test de Jest ne voit pas l'opacité finale. Pour un élément qui arrive en fondu, on teste qu'il est présent (`toBeOnTheScreen`), pas qu'il est visible.
  - Une feuille fermée à la main disparaît après l'animation : il faut l'attendre avec `waitFor`.
  - Le robot utilisait `clock.setFixedTime`, qui fige le temps et donc toutes les animations JS du web. Il utilise maintenant `clock.install({ time })` : 19 h au départ, puis le temps avance.
  - `pgrep -f e2e/run.mjs` dans une boucle d'attente se trouve lui-même. Il faut attendre le processus par son numéro.

### Vérifications

- Types et lint sans avertissement.
- Jest : 202/202.
- Base : 44/44.
- Robot complet : « Aucun problème détecté ».
- Vraie base : 14 spots publiés, tous dans les 5 catégories.
- Le site légal et l'admin répondent 200.
- Les deux comptes de démo peuvent se reconnecter.

### Reste à faire

- [ ] Aligner l'écran 01 Splash sur le logo officiel (proposé, en attente d'accord).
- [ ] Relecture des textes par un juriste, et déclaration à l'ARTCI.
- [x] Captures d'écran et textes des fiches stores (`store/fiche-stores.md`, `store/visuels/`). À relire par les propriétaires.
- [ ] Comptes développeur Apple (99 $/an) et Google Play (25 $), puis premier build EAS et essai sur TestFlight.
- [ ] Clé Google Maps pour la carte Android en vraie version.
- [ ] Avant le lancement :
  - lancer `supabase/essais/videos-auto-desactiver.sql` ;
  - supprimer les spots `is_test` ;
  - mot de passe d'au moins 8 caractères côté serveur ;
  - SMS réels : par Orange (fonction prête, à activer) ;
  - vidéos sur Cloudflare R2.

## 2026-12-05 · Vidéos v5 : le style v4 appliqué aux deux films précédents
- Demande : « adapte ce nouveau style aux vidéos précédentes ». Même histoire que les v2/v3, forme de la v4 (pub WhatsApp) : titres courts à gauche avec point final, un morceau d'app agrandi par séquence, visages en ronds, cartes orange, moment vécu plein écran, logo animé centré, musique seule (pas de voix off).
- Base commune : `v5lib.py` à la racine (classe `Film` : `scene`, `visages`, `carte_orange`, `vrai`, `fin`, `ecrire`). Chaque film : `gen.py` dans `video-soir-v5/` et `video-presentation-v5/`.
- Rendus : `video-soir-v5/porchub-ce-soir-v5.mp4` (47,1 s) et `video-presentation-v5/porchub-presentation-v5.mp4` (46,4 s).
- Pièges : la capture d'avis vient du compte de test « Lounge du Robot » : le nom est recouvert par un encadré #FFE9DC (texte 24 px, avertissement accepté). Le logo de fin est centré sur 540, pas sur la colonne 120–780 des titres. Le premier écran affiche déjà son titre (vignette des réseaux).

## 2026-12-05 · Flyer A5 et page de téléchargement
- Page cible du QR code : https://porchub.kamfal.workers.dev (Worker statique « porchub », `npm run deploy:telecharger`, config `wrangler.telecharger.jsonc`, source `scripts/deploy-telecharger.mjs`). Elle annonce « Bientôt sur l'App Store et Google Play ».
- **À la sortie** : remplir `STORES.ios` / `STORES.android` dans `scripts/deploy-telecharger.mjs` puis republier ; la page envoie alors chaque téléphone vers son store, et les flyers déjà imprimés restent valables.
- Flyer : `flyer/flyer.html` (A5 + 3 mm de fond perdu), exports par `flyer/export.sh` : `porchub-flyer-A5-imprimeur.pdf` (154 x 216 mm) et `porchub-flyer-A5.png` (1748 x 2480, 300 dpi, format fini). QR généré avec la bibliothèque npm `qrcode` (correction H) ; relu par jsQR sur le flyer réduit de moitié.
- Photos du flyer choisies sans personne ni enseigne (plat, lounge, traiteur), tirées des rushes de Docteur Porco.
- Deux versions de plus avec de vrais écrans de l'app dans un cadre de téléphone : `flyer/flyer-carte.html` (un téléphone sur la carte + 3 points) et `flyer/flyer-ecrans.html` (liste, fiche, avis en éventail : « Trouve. Compare. Vas-y. »). Styles partagés : `flyer/commun.css`. `export.sh` exporte les trois ; les trois QR relus par jsQR.
- À savoir : l'écran Avis montre les avis d'exemple de l'app (mention « avis d'exemple » en petit).
- Retour de l'utilisateur : les versions « carte » et « écrans » faisaient trop « captures + trois mots », et il veut de vraies maquettes d'iPhone. Supprimées et remplacées par `flyer/gen.py`, qui écrit `flyer-affiche.html` et `flyer-deux-cotes.html` :
  - maquette d'iPhone 16 Pro dessinée en CSS : titane, Dynamic Island, barre d'état, boutons, reflet, épaisseur en 3D. Aucune image d'Apple. Captures `*-ip` (393 x 852 points) ;
  - **affiche** : typographie géante « On mange où ce soir ? Porc ? », iPhone incliné en 3D, morceaux d'interface qui sortent de l'écran, ticket détachable avec le QR ;
  - **deux côtés** : page coupée en diagonale (client en haut sur orange, vendeur en bas sur brun), ruban PorcHub, un iPhone de chaque côté, QR dans un macaron à texte circulaire.
- Piège : l'écran vendeur `v14-fiche` montre le spot de test « Lounge du Robot ». Il est recouvert par « Chez Tantie Awa » (paramètre `retouche` de `iphone()`, unités em = points iOS).
- Modifier `gen.py`, jamais les HTML générés ; puis `./export.sh`.

## 2026-12-05 · Compte obligatoire, connexion par numéro sans code envoyé
- Décision de l'utilisateur : pas de WhatsApp ni de SMS pour l'instant (il faut d'abord créer l'entreprise). Le compte est obligatoire dès l'installation : sans compte, on ne voit même pas la carte.
  - Client : prénom + numéro WhatsApp saisi deux fois, pas de mot de passe, on reste connecté.
  - Vendeur : pareil + un code à 4 chiffres « comme une appli bancaire ».
- Mise en œuvre (détails dans AGENTS.md) : migration `20261206000000_connexion_numero.sql`, fonction `compte`, `src/auth/{secret,backend,credentials,LoginGate}.ts(x)`, écrans `connexion`, `vendeur/compte`, `recuperation`, connexion admin, carte « Connexion » sur la fiche utilisateur de l'admin.
- Pourquoi un secret caché pour les clients : sans lui, n'importe qui pourrait se connecter avec le numéro d'un autre. Pourquoi le code vendeur ne sert pas de mot de passe : 4 chiffres = 10 000 essais, faisables d'un coup sans blocage côté Supabase.
- Limites connues :
  - le numéro n'est pas prouvé : quelqu'un peut prendre le numéro d'un autre avant lui (l'équipe règle ça avec un code de récupération, après vérification sur WhatsApp) ;
  - un client qui change de téléphone doit demander un code de récupération à l'équipe ;
  - Apple (règle 5.1.1 v) refuse souvent les apps qui exigent un compte pour consulter un contenu public. Si la revue bloque : rouvrir la carte sans compte (une ligne à changer dans `isPublicPath`).
- Tests : `__tests__/compte-fonction.test.ts` (fonction), `comptes-supabase.test.ts`, `compte.test.tsx`, `vendeur.test.tsx`. Par défaut, chaque test Jest démarre connecté (`jest.setup.js`) ; `global.mockGuest()` pour partir sans compte. Robot : inscription au démarrage, coupure réseau, nouveau téléphone + récupération, création vendeur avec code refusé (1234), code faux, code de récupération depuis l'admin.
- **À faire par l'utilisateur** (projet Supabase réel) : fournisseur « Phone » activé (sans envoi de SMS) ; secret `COMPTE_POIVRE` (32 caractères au moins) ; `supabase functions deploy compte --no-verify-jwt` ; lancer la migration ; donner un numéro WhatsApp de support (`src/data/support.ts`) ; pour la première connexion admin : `supabase/code-recuperation.sql`, puis « Première connexion ou code oublié ? » sur l'admin.

### Mise en ligne de la connexion par numéro (2026-12-06)
- Fait avec le CLI (`npx supabase@latest`, jeton lu dans `~/.config/porchub/supabase.token`, `--yes` car le CLI refuse de muter la prod en mode agent sans confirmation) : secret `COMPTE_POIVRE` (copie locale `~/.config/porchub/compte-poivre.secret`), `functions deploy compte --no-verify-jwt`, migration `20261206000000_connexion_numero.sql` via `db query --remote -f`.
- Le fournisseur Phone était déjà activé, `sms_autoconfirm` à vrai : rien à changer.
- Le jeton contenait des retours à la ligne : toujours `tr -d '[:space:]'` avant de l'exporter.
- Reste : numéro WhatsApp de support, première connexion admin (`supabase/code-recuperation.sql`).
- **Erreur (suite : `…000002` donne aussi `profiles` à service_role, écrite par `creer`)** : l’inscription échouait (« Ça n'a pas marché ») parce que la fonction `compte` recevait une erreur 500 : le rôle `service_role` n'avait aucun droit sur `compte_par_numero` ni sur `codes_pin`, `connexion_essais`, `codes_recuperation` (la migration `…000000` retire les droits aux autres rôles, mais Supabase ne les donnait pas non plus à `service_role` ici). **Correctif** : nouvelle migration `20261206000001_droits_fonction_compte.sql` (la précédente ne change pas, elle était déjà lancée), appliquée sur le projet réel. **À retenir** : après toute migration qui révoque des droits, vérifier `has_function_privilege('service_role', …)` et appeler la fonction déployée une fois, car les tests locaux ne voient pas ce piège.

## 2026-12-07 · Vidéos sur Cloudflare R2
- Demande : « go R2 avec le CLI de Cloudflare ». Fait avec `wrangler` (déjà connecté) et le CLI Supabase.
- **Architecture** : bucket privé `porchub-videos` + Worker `porchub-videos` (`https://porchub-videos.kamfal.workers.dev`). Pas de clés R2 dans l'app : le Worker accède au bucket par liaison, et reconnaît l'utilisateur par sa session Supabase. Lecture par adresses signées (2 h, Range pris en charge pour iOS).
- **Règles reprises à l'identique** : 20 Mo, MP4/MOV, dossier à son nom, 10 fichiers au plus, nom jamais réutilisable tant que la fiche existe (donc pas de remplacement après approbation), équipe : lire dès « lecteur », supprimer dès « modérateur ».
- **Migration `20261207000000_videos_r2.sql`** (lancée sur le vrai projet) : interrupteur `videos_r2` (allumé), colonnes `r2` et `size`, `video_equipe()`, `video_is_public`/`spot_media`/`vendor_add_video`/`admin_videos` qui ne dépendent plus de `storage.objects` pour les vidéos R2. La vidéo déjà approuvée (1) a été copiée dans R2 (1,7 Mo) et marquée `r2`. Son fichier reste dans Supabase Storage : à supprimer une fois R2 validé sur téléphone.
- **App** : `src/lib/videoStore.ts` (envoi, suppression, liste, adresses signées) utilisé par `remote.ts`, `backend.ts` (suppression de compte) et `admin/api.ts`. L'admin a été republié.
- **Tests** : `worker-videos.test.ts` (7), `video-store.test.ts` (4), un test de base pour le mode R2. La suite de base avait cassé la veille (rôle `service_role` absent du décor de test) : corrigé dans `rls.test.mjs`.
- **Vérifié sur le vrai Worker** : lecture signée 200 et 206 (Range), signature fausse ou absente 403, envoi et signature sans session 403/401.
- **Reste** : essai d'un envoi de vidéo réel depuis un téléphone (je n'ai pas de session vendeur à moi) ; redémarrer Expo pour prendre `EXPO_PUBLIC_VIDEOS_URL` ; supprimer l'ancien fichier Supabase ; plus tard, un domaine à nous pour le Worker (`videos.porchub…`) et un cache CDN.

### Décision : lancement iOS d'abord, Android la semaine suivante (7 décembre 2026)
- Les cartes prépayées du propriétaire sont refusées par Google Cloud (compte de facturation obligatoire pour la clé Google Maps). Le propriétaire utilisera la carte d'un ami.
- **iOS** : aucun blocage côté carte (Apple Plans, pas de clé). **Android** : après l'obtention de la clé. Étapes alors : activer « Maps SDK for Android » dans Google Cloud, créer la clé, la restreindre au paquet `com.porchub.app` et à l'empreinte SHA-1 du build EAS, la mettre dans `app.json` (`android.config.googleMaps.apiKey`, clé non secrète côté client mais restreinte), puis `eas build -p android`.
- Alternative écartée pour l'instant : MapLibre (OpenStreetMap, sans clé). Elle reste possible plus tard (iOS inchangé, Android seul, `SpotMap.android.tsx`).
- Pour iOS, le compte développeur Apple (99 $/an) demande aussi une carte : à anticiper.

## 2026-12-07 (suite) · Préparation de la soumission iOS
- **Base réelle nettoyée (accord du propriétaire)** : les 13 spots `is_test` supprimés (il reste « Chez Kamfal » et le spot de démo des vérificateurs, non publié) ; le déclencheur d'essai `essai_publier_video` supprimé. La dernière ligne du script `videos-auto-desactiver.sql` (remettre toutes les vidéos approuvées en attente) n'a **pas** été lancée : la vidéo de « Chez Kamfal » avait été publiée automatiquement par le déclencheur, à valider par son propriétaire dans l'admin.
- **Compte vendeur de démo** (`store/comptes-demo.md`, fichier privé) : code à 4 chiffres posé directement en base (même calcul que la fonction `compte`, avec le poivre) ; connexion et refus d'un mauvais code vérifiés sur la vraie fonction. Le client de démo n'existe plus : le vérificateur s'inscrit lui-même (libre, sans mot de passe).
- **Mises à jour sans passer par Apple** : `expo-updates` installé, projet EAS `@kamfal/porchub` créé (`eas init`), `eas update:configure` : canaux `development`, `preview`, `production` dans `eas.json`, `runtimeVersion` = version de l'app (`appVersion`). **À retenir** : une mise à jour sans Apple ne change que le JavaScript ; tout changement natif (nouvelle bibliothèque native, permission) exige un nouveau build **et** une nouvelle version dans `app.json`. Publier : `npx eas-cli update --channel production --message "…"`.
- **Piège** : `eas update:configure` a réécrit `app.json` (permissions Android dupliquées, `extra.router` ajouté). Restauré à la main : ne garder que `owner`, `runtimeVersion`, `updates.url` et `extra.eas.projectId`. À vérifier après chaque commande `eas` qui touche à la config.
- `npx expo install --fix` : 5 correctifs de version dans le SDK 58 (`expo-doctor` : 20/20).
- **Animations** (React Native `Animated`, coupées si « réduire les animations ») : point « ouvert » qui pulse (`PulseDot`), cœurs qui rebondissent aussi dans la liste et la feuille de la carte, confettis à l'écran « merci » (`src/ui/Confetti.tsx`), tirer pour rafraîchir sur la liste et « Mes avis » (`src/ui/usePull.ts`).
- **Partage d'un spot** : bouton sur la fiche, menu de partage iOS/Android, message + lien de la page de téléchargement (`src/data/share.ts`). Une vraie page par spot viendra plus tard.
- Décision Android : voir l'entrée précédente (clé Google après la sortie iOS).
- Tests : 245 Jest. Reste : premier `eas build -p ios` (nécessite le compte Apple lié à EAS), TestFlight.
- **Numéro de support** donné par le propriétaire : rangé dans `src/data/support.ts` (`SUPPORT.whatsapp`, format international). Le champ `phone` (bouton « Appeler ») reste vide tant que le propriétaire n'a pas dit que ce numéro prend les appels.
- **Les 13 communes d'Abidjan** : Anyama, Bingerville et Songon ajoutées aux 10 existantes (`COMMUNES` dans `src/state/preferences.tsx`, centres de carte dans `COMMUNE_CENTERS`, vérifiés sur OpenStreetMap). Côté serveur, la liste est codée en dur dans trois fonctions (`submit_spot`, `vendor_request_identity`, `admin_communes`) : migration `20261207000100_communes_abidjan.sql`, qui remplace la liste dans leur définition actuelle (même méthode que pour les catégories). Test de base : les 13 sont acceptées, « Paris » est refusée. **Piège** : toute nouvelle commune doit être ajoutée aux **trois** endroits (app, centres de carte, fonctions SQL).

### 7 décembre 2026 : app créée dans App Store Connect, variables EAS, premier build
- **App créée** dans App Store Connect (équipe d'un ami, qui a enregistré l'identifiant `com.porchub.app`) : nom PorcHub, français, UGS `porchub-ios-1`, accès complet. Identifiant d'app : 6843984889. Le compte du propriétaire du projet n'est pas inscrit au programme développeur ; il y accède comme membre de l'équipe.
- **Piège : un build EAS ne lit pas `.env.local`** (ignoré par git). Sans `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` et `EXPO_PUBLIC_VIDEOS_URL`, l'app publiée tourne avec les données locales, sans serveur. Les trois sont maintenant des variables EAS (`eas env:create`, environnements production et preview, visibilité « plaintext » : ce sont des valeurs publiques). À refaire si une adresse change.
- **Piège : `! npx eas-cli build` échoue** (« Credentials are not set up. Run this command again in interactive mode ») : `!` n'a pas de terminal interactif. Lancer le build dans un vrai Terminal.

### 7 décembre 2026 : plus jamais de mode test dans une vraie version
- **Constat :** le TestFlight affichait « Mode test : aucun serveur n'est relié » (Mon spot). Aucun build n'existait sur le compte EAS `kamfal` ; le build avait été fait sans les trois variables `EXPO_PUBLIC_*`. Les comptes créés dessus n'existaient que sur le téléphone.
- **Correctifs :**
  - `.env.production` (valeurs publiques : adresse Supabase, clé publiable, adresse des vidéos) : lu par tout build de production, en plus des variables EAS.
  - Garde-fou `releaseWithoutServer()` (`src/lib/config.ts`) : une vraie version (`!__DEV__`) sans serveur affiche « Version mal configurée » au lieu de tourner avec de fausses données. Le mode test reste permis en développement et dans Jest.
  - Le lancement entre directement dans l'accueil quand on est connecté et que la présentation a été vue (plus de bouton « Commencer »).
  - « Signaler le problème » (écran d'erreur) ouvre un e-mail avec le code ; « Appeler le support » est masqué tant qu'il n'y a pas de numéro d'appel.
- **À retenir :** un changement de variable `EXPO_PUBLIC_*` demande un NOUVEAU BUILD (valeurs figées dans le paquet), pas une mise à jour à distance.

### 7 décembre 2026 : photo de profil (client et vendeur) et numéro d'appel du support
- **Numéro d'appel du support** : le même que le WhatsApp (`src/data/support.ts`) ; le bouton « Appeler » revient dans l'aide vendeur.
- **Photo de profil** : on touche la pastille (profil client, compte vendeur) → feuille « Ma photo » : choisir, changer, retirer.
  - Stockage : dossier Supabase **privé** `avatars` (`<identifiant>/avatar.jpg`, 2 Mo, jpeg/png/webp), migration `20261207000200_photo_profil.sql`. Chacun voit, envoie, remplace et retire seulement la sienne (politiques sur `storage.objects`). La photo n'est montrée qu'à son propriétaire, pas dans les avis (décision de prudence : on pourra l'ouvrir plus tard).
  - Code : `src/lib/avatarStore.ts` (envoi avec remplacement, lecture signée 1 h), `src/state/avatar.ts` (`useAvatar`), `src/ui/ProfilePhoto.tsx`. Recadrage carré et qualité 0,5 par le sélecteur d'images (pas de nouvelle dépendance native). Sans serveur (développement), la photo reste sur le téléphone.
  - La suppression du compte retire aussi la photo (`deleteAccount`).
  - `app.json` : le texte d'autorisation « photos » parle maintenant aussi de la photo de profil (réglage natif : il prend effet au prochain BUILD).
  - **Migration à appliquer sur le vrai projet** (le contrôle de sécurité de l'outil a refusé de le faire à ma place) : `npx supabase@latest db query --remote=gljlqmjtzhpegqmoqzpj --yes -f supabase/migrations/20261207000200_photo_profil.sql`.
- Pièges : le robot e2e lancé en même temps que Jest fait échouer des tests au hasard (machine surchargée) ; relancer Jest seul.
- **Notifications bloquées** (7 décembre, capture d'un testeur) : iOS ne pose la question d'autorisation qu'une seule fois ; après un refus, il faut passer par les réglages du téléphone. Le message ne parle plus d'« Expo Go » (faux dans une vraie version) et un bouton « Ouvrir les réglages » mène directement à la bonne page (`src/ui/AlertsRow.tsx`, `BLOCKED` dans `src/state/alerts.tsx`).
- **Notifications push** (7 décembre) : migration `20261207000300_push.sql` (tables `push_tokens`, `push_outbox`, `push_settings` privées ; RPC `register_push_token`/`unregister_push_token` ; déclencheurs sur avis, réponse, vidéo, spot → file `push_outbox` → pg_net réveille la fonction Edge `push` → service Expo). Côté app : `src/lib/push.ts`, branché dans `src/state/alerts.tsx` (le sondage toutes les 60 s s'arrête quand le push est actif). Nécessite un nouveau build iOS (plugin `expo-notifications`, clé APNs gérée par EAS). Réglage unique après migration : `insert into push_settings values ('url','https://<ref>.supabase.co/functions/v1/push'),('secret','<PUSH_SECRET>')`, secret `PUSH_SECRET` dans les Edge Functions, `supabase functions deploy push --no-verify-jwt`, extension pg_net activée. Ne marche pas dans Expo Go (jeton push indisponible) : seulement dans le vrai build.
- **Règle de version** : chaque soumission Apple change la version (`app.json` + `package.json` : 1.0.0 → 1.0.1 → 1.0.2…). Le numéro de build est incrémenté tout seul par EAS (`autoIncrement` + `appVersionSource: remote` dans `eas.json`), rien à faire à la main. Version 1.0.1 = photo de profil, notifications push, plus de « Mode test ».
- **Push clients** (7 décembre) : migration `20261207000400_push_clients.sql`. Le téléphone enregistre sa commune et le réglage « Mes favoris » (`push_tokens.commune/favs`, activé par défaut). Trois événements : première mise en ligne d'un spot (→ téléphones de la commune), vidéo approuvée d'un spot en favori, favori suspendu. Les spots `is_test` n'envoient rien ; 500 destinataires max par événement. Toucher la notification ouvre la fiche du spot.
- **Vraies connexions** (7 décembre, demande : « pas de bouton de connexion côté utilisateur, côté vendeur ça ressemble à une inscription ») : l'écran client a deux onglets « Créer un compte / Me connecter » (`ModeSwitch` dans `src/auth/credentials.tsx`) ; la connexion client se fait par le **numéro seul** (`auth().clientConnexion`) et marche tant que ce téléphone tient le compte (secret du téléphone). Autre téléphone, compte vendeur ou numéro inconnu : même message neutre (pas de fuite sur les numéros) avec code de récupération, création de compte ou espace vendeur. Un numéro seul ne peut pas ouvrir un compte sur un autre téléphone : ce serait un vol de compte. Côté vendeur : onglets « Inscription / Connexion », la connexion n'a plus la barre « Étape 1 sur 6 » (`VendorStep` : `step` facultatif), titre « Connexion vendeur », et le bouton « J'ai déjà un compte vendeur » sur la présentation.
- **Recherche de repère pour placer le spot** (7 décembre) : sur l'écran « Sur la carte », un champ « Chercher un repère » (mairie, marché…) interroge Photon (OpenStreetMap, `src/lib/places.ts`) limité au grand Abidjan ; choisir un résultat centre la carte et place le spot, puis le vendeur affine au doigt. Seul le texte tapé part au service (recherche après 450 ms, 3 lettres minimum). Hors réseau : message clair, la carte reste utilisable. `src/lib/push.web.ts` : version vide pour le web (sinon `expo-notifications` ajoutait un avertissement dans la console du site admin).
- **Offres du jour** (7 décembre) : migration `20261207000500_offres.sql` (table `offers` privée ; RPC `vendor_offer_publish` — spot en ligne obligatoire, durées 3/6/12/24 h, une seule offre active par spot (la nouvelle remplace l'ancienne), 5 offres par 24 h —, `vendor_offer_stop`, `vendor_my_offer`, `active_offers` publique ; déclencheur push vers ceux qui ont le spot en favori, réglage « Mes favoris »). Côté vendeur : « Ma fiche » › « Offre du jour » (`src/app/vendeur/gestion/offre.tsx`). Côté clients : bandeau « Offres du jour » et étiquette sur la liste, bandeau sur la fiche (`src/ui/OfferBanner.tsx`, `src/state/useOffers.ts`). Pas de modération a priori (les offres expirent seules) ; l'équipe peut suspendre un spot, ce qui masque ses offres. Piste suivante : offres visibles sur la carte, statistiques « offre vue / appels pendant l'offre ».
- **Types de routes** : `.expo/types/router.d.ts` (ignoré par git) se régénère en lançant `npx expo start` quelques secondes ; sans cela, `tsc` refuse une nouvelle route.
- **Offres du jour en francs, pas en pourcentage** (7 décembre, retour de l'utilisateur : « -10 % ne représente rien ») : migration `20261207000600_offres_montants.sql`. Deux façons de dire l'avantage : **réduction en francs** (montants rapides -500 / -1 000 / -2 000 ou montant libre, 50 F au moins) ou **prix barré** (« Menu du soir : 5 000 F → 4 000 F », la réduction se calcule). Une offre doit annoncer l'un ou l'autre ; plus de pourcentage nulle part. Affichage : montant en gros dans le bandeau de la fiche, les cartes de la liste et l'étiquette des spots ; la notification dit « Braisé : -1 000 F » ou « Menu du soir : 5 000 F → 4 000 F ». Migration 000500 relançable (drop des deux fonctions dont le type de retour change).

- **Confidentialité mise à jour pour les notifications push** (7 décembre) : la politique (`src/data/legal.ts`, app + site) disait encore « nous ne recevons aucun identifiant de notification ». Elle décrit maintenant le jeton d'appareil, la commune et les favoris, leur transmission au service d'Expo, l'effacement à la coupure des alertes ou à la suppression du compte, et les offres du jour publiques. `store/confidentialite-stores.md` : ajout d'« Identifiant de l'appareil » (App Privacy). Piège : toute nouvelle donnée collectée doit être ajoutée à la politique, aux réponses d'App Privacy et au questionnaire Google.

## 2026-12-08 · Flyers A5, lot 2 (un récit par flyer)
- Demande : 5 nouveaux flyers A5, « trop basique » le QR seul, un propos et une fonctionnalité par flyer, design très propre, pas surchargé.
- Générateur : `flyer/lot2.py` (réutilise `iphone()` de `gen.py`), export `flyer/export2.sh [n]` vers `flyer/lot2/` (PDF imprimeur 154 x 216 mm avec fond perdu + PNG 1748 x 2480).
- Les 5 : (1) « Il est 22 h. Où c'est ouvert ? » filtre Ouvert maintenant, QR sur une pancarte de porte ; (2) « Regarde avant de goûter. » vidéos des spots, QR dans une barre de lecture ; (3) « Le prix, avant l'assiette. » ticket de caisse du menu + budget, total « 0 F », QR en bas du ticket ; (4) « Cinq étoiles ? Dis pourquoi. » note par critère (goût, portion, accueil, prix), QR dans l'écran « Merci, ton avis est publié » ; (5) vendeurs : « Une offre. Ils sont prévenus. » offre du jour + notification, QR d'inscription.
- Choix : écrans reconstruits en HTML plutôt que captures, car plusieurs captures de `e2e/captures-ip` sont périmées (code par SMS, abonnement payant) ou ont des champs vides ([ADRESSE], vidéo). Photos sans visage ni enseigne (plat, lounge). Textes d'exemple : « Chez Tantie Awa » est fictif (mention « exemple de menu » sur le flyer 3).
- Les 5 QR relus par jsQR sur le flyer réduit de moitié : tous mènent à porchub.kamfal.workers.dev.
- Piège : un titre en `position:absolute` sans `white-space:nowrap` passe à la ligne tout seul et recouvre le reste ; garder 2 lignes et vérifier au rendu.

## 2026-12-08 · Flyers A5, lot 3 : de vrais écrans de l'app
- Demande : 2 ou 3 vrais écrans de l'app par flyer + un petit message qui raconte quelque chose (un événement se prépare ; nom et date pas encore donnés, donc absents des flyers).
- Mode `ROBOT=flyer node e2e/run.mjs` (nouveau dans `e2e/run.mjs`) : captures 393 x 852 points x3 dans `e2e/captures-flyer/`, mêmes données présentables que le mode store, avec l'application décalée de 54 points vers le bas (la barre d'état de la maquette d'iPhone occupe cette bande). Il faut `npm i --no-save --no-package-lock playwright-core` (le dossier n'avait pas de `node_modules`), puis `node e2e/build.mjs` pour reconstruire `dist` avec le faux serveur.
- Pièges : (1) la version web ne lit pas la zone sûre (`Emulation.setSafeAreaInsetsOverride` est accepté mais sans effet sur la mise en page), d'où le décalage de `#root` ; (2) le script injecté doit attendre `<head>` (sinon « appendChild of null ») ; (3) dans le HTML des flyers, `em` et `line-height` en `em` sur un même élément se multiplient : mettre la police sur un enfant et une hauteur de ligne sans unité.
- Flyers : `flyer/lot3.py` puis `flyer/export3.sh [n]` -> `flyer/lot3/` (PDF imprimeur + PNG 300 dpi). (1) Il est 22 h : carte + liste ; (2) Regarde avant de goûter : fiche + horaires et menu ; (3) Cinq étoiles ? : note par critère + merci ; (4) Chaque casquette : légende + carte ; (5) vendeurs : statistiques, ma fiche, menu et prix.
- Retouches sur la fiche (la capture de test a une zone vidéo vide et « [ADRESSE] ») : photo d'un plat à la place de la vidéo, boutons ronds redessinés, adresse remplacée par « Cocody ». Les autres écrans sont tels quels (avis d'exemple, « Chez Tantie Awa » fictif).
- Les 5 QR relus par jsQR : tous mènent à porchub.kamfal.workers.dev.

## 2026-12-08 · Suspendre un vendeur retire ses fiches de la carte
- **Bug :** « Suspendre le compte » (admin) ne changeait que `profiles.suspended_at` ; les fiches du vendeur restaient `published`, donc visibles sur la carte et la liste, affichées « fermé ». Seul « Suspendre le restaurant » (`admin_suspend_spot`) les masquait.
- **Correctif :** migration `20261208000100_suspension_vendeur_retire_fiches.sql` : `admin_suspend_user` passe aussi ses fiches en `published = false` + `suspended_at`, et un rattrapage traite les vendeurs déjà suspendus. Réactiver le compte ne republie rien : l'équipe revalide chaque fiche (`admin_validate_spot`).
- **Appliquée** sur le projet réel avec `npx supabase db query --remote=… -f` (jeton dans `~/.config/porchub/supabase.token`, comme `deploy-push.sh`) : le Chrome de la session est connecté à un autre compte Supabase, ne pas passer par lui.
- **Vraie cause de « les spots suspendus restent sur la carte, fermés »** : en base, les 6 fiches étaient déjà suspendues et `list_spots()` renvoyait 0 ligne. C'est l'app qui ignorait une liste vide (`if (!list?.length) return` dans `SpotsProvider`) et gardait le cache du téléphone ou les spots d'essai intégrés (`SPOTS`). **Correctif** (`src/state/spots.tsx`) : avec un serveur, l'état de départ est vide (jamais les spots d'essai), une liste vide du serveur vide la carte et le cache, seule une absence de réponse (`undefined`) garde le cache. Tests ajoutés dans `en-ligne.test.tsx`. **Demande un nouveau build** (1.0.1) ; les téléphones avec l'ancien build gardent leur cache jusqu'à la mise à jour ou la réinstallation.
- **À retenir** : un correctif « côté base » ne suffit pas si l'app ignore la réponse vide ; toujours tester le cas « le serveur renvoie 0 spot ».

## 2026-12-08 · Notification « nouveau restaurant » (commune ou « pas loin de chez toi »)
- **Existant :** `push_sur_spot` envoyait déjà « Nouveau spot à {commune} » aux téléphones réglés sur la commune, à la première mise en ligne d'un vrai spot (pas `is_test`, pas une remise en ligne). Rien pour ceux sans commune ; et l'app envoyait « Cocody » (valeur par défaut) à tout le monde, même sans inscription terminée.
- **Fait :** migration `20261208000200_push_nouveau_spot.sql` (appliquée sur le projet réel avec `npx supabase db query --remote=… -f`) : `push_commune` a deux textes. Commune du téléphone = commune du spot → « Ça te dirait d’aller voir le nouveau restaurant qui est ouvert dans ta commune ? ». Téléphone sans commune → « Ça te dirait de découvrir ce nouveau restaurant qui est ouvert pas loin de chez toi ? ». Titre : « Nouveau : {nom du spot} ». Une seule notification par personne, jamais au vendeur ; communes différentes = rien. `src/state/alerts.tsx` : `commune` envoyée vide tant que `onboarded` est faux.
- **Limite connue :** « pas loin de chez toi » n'utilise pas la position GPS (le serveur ne la connaît pas) : tous les téléphones sans commune reçoivent la notification, où que soit le spot. Pour la filtrer par distance il faudrait que l'app envoie une position approximative (consentement + migration).
- **Test :** `supabase/tests/rls.test.mjs` (téléphone sans commune ajouté) ; le test « utilisateurs » attend maintenant « Spot pas encore en ligne » après suspension d'un vendeur (sa fiche est retirée, voir l'entrée précédente). Un test « vidéos » a échoué une fois sans raison, puis plus (2 relances) : à surveiller.
- **À savoir :** la partie app (commune vide tant que l'inscription n'est pas finie) part avec le prochain build ; le serveur est actif tout de suite, il suffit que des téléphones soient enregistrés (0 aujourd'hui sur la vraie base).

## 2026-12-09 · Commune obligatoire à l'inscription
- **Constat :** 4 téléchargements, personne n'avait choisi de commune : « Cocody » était présélectionnée (valeur par défaut) et « Passer » sur la présentation sautait tout, commune comprise.
- **Fait :** `Preferences` a un nouveau champ `communeChosen`. Écran commune : rien de présélectionné, « C'est parti » bloqué tant qu'aucune n'est touchée, message « Choisis ta commune pour continuer. ». « Passer » (présentation) mène maintenant au choix de la commune au lieu de l'accueil. Modifier la commune depuis le profil garde la commune actuelle présélectionnée.
- **Anciens comptes :** `parsePreferences` met `onboarded` à faux si `communeChosen` manque : ceux qui ont déjà passé la présentation la revoient une fois (3 écrans) et choisissent leur commune. Le champ `commune` envoyé pour les notifications est vide tant que `communeChosen` est faux (voir « Notification nouveau restaurant »).
- **Tests :** `demarrage.test.tsx` (bouton bloqué, « Passer », anciennes préférences) ; fixtures `carte.test.tsx` et `e2e/run.mjs` avec `communeChosen`. Piège : les anciens fixtures `{"commune":…,"onboarded":true}` ne suffisent plus.
- **À savoir :** changement dans l'app, donc dans le prochain build (version 1.0.1, pas encore envoyée à Apple).

## 2026-12-14 · Notifications proposées pendant la présentation, allumées d'office quand c'est possible
- **Demande :** que les notifications soient activées par défaut, ou proposées directement pendant la présentation.
- **Constat :** les alertes étaient éteintes tant que la personne n'allait pas dans le profil (`parseSettings` : `on: false` sans réglage enregistré). iOS, Android 13 et plus, et les navigateurs exigent une autorisation demandée par l'app : impossible de les allumer sans question.
- **Fait :**
  - Nouvel écran `src/app/onboarding/notifications.tsx` entre la position et la commune (« Activer les notifications » / « Pas maintenant »). « Activer » appelle `setOn(true)` : demande système, alertes allumées, téléphone enregistré pour le push. Un refus ne bloque pas le parcours (le profil permet de réessayer). « Passer » (présentation) mène maintenant à cet écran, puis à la commune. Points de progression : 4 étapes.
  - Allumées d'office (`alertsOnByDefault`, `src/state/alerts.tsx`) : si aucun réglage n'est enregistré pour le compte et que le téléphone autorise déjà (Android 12 et avant, autorisation déjà donnée), les alertes s'allument sans bruit. Un « éteint » choisi par la personne reste éteint. Jamais d'office sur le web (l'admin y passe). Dans ce cas l'écran de la présentation est sauté.
  - Politique de confidentialité (`src/data/legal.ts`) : dit que les alertes peuvent être activées pendant la présentation ou d'office. **À publier** avec `npm run deploy:legal` après la fusion.
- **Limite :** les comptes qui ont déjà passé la présentation ne voient pas le nouvel écran ; ils restent sur le profil (ou d'office si leur téléphone autorise déjà).
- **Tests :** `demarrage.test.tsx` (parcours, « Pas maintenant », refus, étape sautée) et `alertes.test.tsx` (allumé d'office, « éteint » respecté) ; robot `e2e/run.mjs` mis à jour (capture `03b-notifications`).
- **À savoir :** JavaScript seulement (`expo-notifications` est déjà dans le build) : peut partir par EAS Update ou avec le prochain build.

## 2026-12-15 · Nom d'expéditeur « PorcHub » dans le script d'essai Orange
- Orange a approuvé le nom d'expéditeur « PorcHub » pour la Côte d'Ivoire. Selon son mail, vers Moov et MTN le nom doit aussi être validé chez ces opérateurs.
- `scripts/orange-sms.mjs envoyer` n'envoyait aucun `senderName` : il envoie maintenant « PorcHub » par défaut. `ORANGE_SENDER_NAME=AutreNom` le remplace, `ORANGE_SENDER_NAME=` (vide) envoie sans nom. La sortie dit quel expéditeur est parti.
- Vérifié avec un faux réseau (aucun SMS envoyé) : le corps de la requête contient bien `senderName`.
- Rappel : l'app n'envoie toujours aucun code (connexion par numéro sans code, décision du 5 décembre) ; `send-sms` reste débranchée. Pour Orange dans la fonction en ligne : secrets `SMS_PROVIDER=orange`, `ORANGE_AUTH`, `ORANGE_SENDER_NAME=PorcHub`, sans `INFOBIP_WHATSAPP_FROM` (sinon WhatsApp passe avant).
- Orange : pas de SMS entre 22 h et 6 h, 3 SMS par numéro et par 24 h.

## 2026-12-17 · Nom d'expéditeur « PORCHUB » et page d'accueil avec téléphone
- **Nom d'expéditeur : majuscules.** « PorcHub » est refusé (400, `Forbidden senderName`) ; `PORCHUB` est accepté (201). Le défaut est maintenant `SENDER_NAME` dans `supabase/functions/_shared/orange.ts` (la fonction `send-sms` et le script d'essai en profitent) ; chaîne vide = sans nom. Tests mis à jour.
- **Moov (préfixe 01)** : Orange accepte (201) avec ou sans nom, mais le SMS n'arrive pas sur le téléphone Moov d'essai. Pistes : routage Orange → Moov, nom non validé chez Moov, ou limite de 3 SMS par numéro et par 24 h. Rien n'est décidé ; Infobip reste à essayer pour les numéros Moov. Prelude (prelude.so) a été regardé : SMS Côte d'Ivoire à 0,1085 €, Moov listé, livraison non confirmée.
- **Site public `porchub-site`** (https://porchub-site.kamfal.workers.dev) : 11 pages générées par `scripts/deploy-site.mjs` (`npm run deploy:site`, `--build` pour construire sans publier) : accueil, L'application, Pour les spots, Localisation, FAQ, Contact, Télécharger, Conditions, Confidentialité, Supprimer son compte, 404. Les textes légaux viennent de `src/data/legal.ts`. Images, police et logo : dossier `landing/`. Téléphone figé (aucune animation). App Store : lien actif (`STORES.ios` du script, trouvé via la recherche publique d'Apple) ; Google Play : « Bientôt » tant que `STORES.android` est vide. Le Worker `porchub` des flyers (QR code) n'a pas changé : son `STORES.ios` est encore vide.

## 2026-12-17 · Code WhatsApp (VerifyWay) dans l'inscription
- **Décision** : le numéro est prouvé par un code à 6 chiffres reçu sur WhatsApp, à la création d'un compte (client ou vendeur) et à la récupération sur un nouveau téléphone. Cela remplace, pour l'inscription, la décision du 5 décembre « sans code envoyé ». Choix de VerifyWay après essai réel (WhatsApp reçu sur un numéro Orange et un numéro Moov ; 0,014 $ le code en Côte d'Ivoire ; pas de SMS).
- **Serveur** : `_shared/verifyway.ts` ; fonction `compte` (actions `otp_statut`, `otp_envoyer`, champ `otp`) ; migration `20261217000100_otp_whatsapp.sql` (table `codes_otp`, interrupteur `otp_inscription` éteint, droits au rôle service). Le code n'est gardé qu'en empreinte ; le numéro vérifié est marqué dans `profiles`.
- **App** : étape « code » (6 chiffres, renvoi après 60 s, « Changer de numéro ») dans `connexion`, `vendeur/compte` et `recuperation` (WhatsApp d'abord quand c'est en service, code de l'équipe en secours). Textes légaux mis à jour (VerifyWay et WhatsApp reçoivent le numéro).
- **Faille trouvée par un test et corrigée** : effacer le code après 5 erreurs remettait à zéro les compteurs d'envoi (60 s, 5 par heure) ; on invalide maintenant le code sans effacer la ligne.
- **Piège** : le texte du message WhatsApp est fixe (modèle de VerifyWay, en français) ; « PorcHub » n'y figure pas. Pour le personnaliser : demander à VerifyWay, ou passer par Infobip avec un modèle approuvé par Meta.
- **Déployé sur le vrai projet le 17 décembre (accord du propriétaire)** avec le CLI et `~/.config/porchub/supabase.token` : migration `20261217000100_otp_whatsapp.sql` (`db query --remote -f`), secret `VERIFYWAY_API_KEY` (lu dans `~/.config/porchub/verifyway.key`), `functions deploy compte --no-verify-jwt`. Essais sans coût : `otp_statut` → `actif: false`, `otp_envoyer` → `envoye: false`. L'interrupteur `otp_inscription` est **éteint** : rien ne change pour les utilisateurs.
- **Reste à faire** : mise à jour de l'app (`npx eas-cli@latest update --channel production`, JavaScript seulement, version 1.0.1) — pas faite, l'envoi aux utilisateurs a demandé une autorisation explicite ; essai sur de vrais numéros ; puis `update public.server_flags set enabled = true where key = 'otp_inscription';` (via `npx supabase@latest db query --remote=gljlqmjtzhpegqmoqzpj --yes "…"`). Clé VerifyWay : celle des essais est toujours en service (à changer après les tests).
- Les anciennes versions de l'app (sans étape « code ») ne pourront pas créer de compte tant que l'interrupteur est allumé : elles recevront `OTP_REQUIS`. Publier la nouvelle version avant d'allumer.

## 2026-12-17 · Plusieurs spots par compte vendeur
- **Demande** : un restaurateur doit pouvoir créer et gérer plusieurs spots (stands, boutiques, adresses différentes) depuis le même compte, avec les mêmes fonctions (photos, vidéos, horaires, offres, avis).
- **Choix** : le serveur retient un « spot actif » par compte ; les fonctions du vendeur, qui cherchaient « le » spot par `owner_id`, passent par `current_spot_id()`. L'app change presque pas : elle ajoute l'écran « Mes spots » et un bouton « Changer de spot ». Limite : 5 spots par compte.
- **Migration** `20261217000200_plusieurs_spots.sql` : colonne `profiles.active_spot`, fin de l'index « un spot par compte », `current_spot_id`, `my_spots`, `vendor_switch_spot`, `my_spot`/`vendor_space`/`vendor_spot_id`/`vendor_add_video`/`vendor_videos` sur le spot actif, `submit_spot` (paramètre `new`), quota de fichiers vidéo 10 → 40, `admin_users`/`admin_user` (un sous-select scalaire plantait avec deux spots).
- **App** : `mon-spot` (« Mes spots (n) » / « Ajouter un autre spot »), `vendeur/spots.tsx` (liste, spot affiché, changement, ajout), tableau de bord (« Changer de spot ») et onglet Compte (« Mes spots »). Le brouillon retient s'il ajoute un spot.
- **Piège** : `submit_spot` avait été corrigée trois fois sur place ; ma première version de la migration la réécrivait depuis l'original et faisait revenir les anciennes catégories (30 tests cassés). La migration patche maintenant la définition en vigueur.
- **Limites connues** : les alertes dans l'application (cloche) ne couvrent que le spot affiché ; les notifications push, elles, couvrent tous les spots. Chaque spot est vérifié par l'équipe avant d'être en ligne, comme le premier.
- **Pas encore déployé** : migration à appliquer sur le vrai projet, puis mise à jour de l'app (une ancienne version de l'app continue de fonctionner : elle ne voit que le spot actif).

## 2026-12-18 · Menu complet (accompagnements, boissons, desserts)
- **Demande** : au-delà des plats principaux, pouvoir ajouter des accompagnements (alloco, frites, igname…), des boissons (Coca, Fanta, Vody, Beaufort, Desperados…) et des desserts, avec leurs prix, pour un menu complet. Les photos ont aussi été demandées.
- **Fait** : migration `20261218000000_menu_categories.sql` (`vendor_save_menu` : catégorie et précision par ligne, 60 lignes, étoile toujours sur un plat). Éditeur du restaurateur en quatre rubriques avec idées à toucher et précision (« Servi avec… », format), fiche client en rubriques. Anciens menus et anciennes versions de l'app inchangés.
- **Pas fait : les photos.** Elles demandent un stockage public et une vérification (sinon n'importe quelle image apparaît sur la fiche). Proposition : même circuit que les vidéos (envoi, vérification par l'équipe, puis publication) ; à valider avec le propriétaire.
- **Appliquée sur le vrai projet ?** Voir plus bas dans ce journal si la migration `20261217000200_plusieurs_spots.sql` et celle-ci l'ont été.
- **Migration `20261217000200_plusieurs_spots.sql` appliquée sur le vrai projet le 17 décembre** (accord du propriétaire, `db query --remote -f`) : fonctions `current_spot_id`, `my_spots`, `vendor_switch_spot` présentes, ancien index supprimé, 6 spots vendeurs inchangés.

## 2026-12-18 · Onboarding refait pour chaque nouveau compte ; fiche : l'essentiel d'abord
- **Bug signalé** : après le code WhatsApp, le nouveau compte arrivait directement sur la carte, sans commune ni notifications. **Cause** : « présentation vue » et « commune choisie » sont gardées **par téléphone** (`porchub.preferences.v1`), pas par compte ; le téléphone de test avait déjà fini l'onboarding avec un compte précédent. Rien à voir avec le code WhatsApp.
- **Correction** (`src/app/connexion/index.tsx`) : un compte qui vient d'être créé passe toujours par la présentation (position, notifications, commune) et remet `onboarded` à faux au départ, pour qu'un abandon en route reprenne la présentation. Se reconnecter à un compte existant sur un téléphone déjà présenté va toujours droit à la carte. Test : `compte.test.tsx` (reproduit le « reçu : /accueil » sans la correction). Non touché : la récupération sur un nouveau téléphone et le compte vendeur.
- **Fiche d'un spot** (demande : voir l'essentiel sans toucher un bouton) : nouveau bloc `src/ui/SpotEssentials.tsx` juste sous le nom et l'adresse : « L'essentiel » (catégorie, fourchette de prix, **prix moyen d'un plat** arrondi à 50 F, livraison / à emporter / équipements), **plat phare**, **menu complet par rubriques**, **horaires de la semaine** (jour courant en vert). La note et les avis viennent après. La page « infos » ne garde que l'adresse, le téléphone, le signalement et les boutons Appeler / WhatsApp / Y aller ; le bouton du bas s'appelle maintenant « Appeler, itinéraire et infos ».
- **Reste possible** : mettre les boutons Appeler / WhatsApp / Y aller en bas de la fiche elle-même, et les photos des plats (voir plus haut).

- **Deuxième cause du même symptôme (18 décembre)** : le garde de connexion (`LoginGate`) mémorise la page ouverte (`suite`) quand il envoie quelqu'un à `/connexion`, par exemple quand Expo Go rouvre l'application sur un autre onglet. Après l'inscription, `done()` retournait à cette page **avant** de regarder la présentation. Un nouveau compte ignore maintenant cette page, sauf un lien vers un spot (`/spot/…`). Tests : `compte.test.tsx` (lancement par « Commencer », réouverture sur `/liste`).
- **Étape « notifications » toujours visible (18 décembre)** : elle était sautée sans rien dire quand les alertes étaient déjà actives (autorisation déjà donnée à Expo Go, ou réglage déjà enregistré pour ce numéro). Elle s'affiche maintenant toujours ; si c'est déjà activé, elle le dit (« déjà activées sur ce téléphone ») et ne propose que « Continuer ». Elle reste sautée seulement si l'appareil ne peut pas recevoir d'alertes.

## 2026-12-18 · Version 1.0.3 pour l'envoi à Apple
- **Constat** : l'App Store a déjà la **1.0.2** (publiée le 10 décembre) ; le dépôt disait encore 1.0.1. Apple refuse une version qui n'est pas plus grande que celle en ligne. `app.json`, `package.json` et `package-lock.json` passent donc à **1.0.3** (le numéro de build, lui, est géré par EAS : dernier connu 7).
- **Contenu de la 1.0.3** : code WhatsApp à l'inscription et à la récupération (interrupteur `otp_inscription`, éteint), plusieurs spots par compte vendeur, menu complet, fiche d'un spot « l'essentiel d'abord », onboarding refait pour chaque nouveau compte avec l'étape notifications, pages légales mises à jour.
- **Avant d'allumer le code WhatsApp** : attendre que la 1.0.3 soit installée chez les testeurs (les anciennes versions ne savent pas saisir le code). La runtime des mises à jour EAS suit la version (`policy: appVersion`) : une mise à jour JavaScript n'atteint pas les anciennes versions.

## 2026-12-19 · Le menu dès l'inscription du restaurateur
- **Demande** (propriétaire, 18 décembre) : le menu ne doit pas être caché plus tard dans la gestion. À l'inscription : le plat principal avec son prix, obligatoire ; accompagnements, boissons, plats secondaires… facultatifs, avec la possibilité de passer.
- **Avant** : l'inscription ne demandait qu'un « plat phare » facultatif (étape « Tes prix ») ; le menu complet n'était possible qu'une fois le spot en ligne (`vendor_save_menu` exige un spot publié).
- **Fait** :
  - Deux nouveaux écrans après « Ton spot » : `vendeur/menu` (« Ton plat principal », nom + prix obligatoires) et `vendeur/menu-suite` (« Complète ton menu » : accompagnements, boissons, autres plats, desserts ; le bouton dit « Passer » tant que rien n'est ajouté, « Suivant » ensuite). Le parcours passe de 6 à 8 étapes. « Tes prix » ne garde que la fourchette.
  - La fenêtre de saisie d'une ligne (idées à toucher, précision) est sortie de la gestion dans `src/ui/MenuItemSheet.tsx`, partagée par les deux écrans.
  - Migration `20261219000000_menu_inscription.sql` : `menu_propre` (mêmes règles que `vendor_save_menu`), `my_spot_menu()`, et `submit_spot` patchée sur place : `menu` enregistré avec le spot (correction ou nouveau spot). Sans `menu`, le menu en place reste (anciennes versions de l'app).
  - Brouillon : champ `menu` (le reste du menu, sans le plat principal) ; `null` si le menu n'a pas pu être relu (serveur pas à jour) : il n'est alors pas envoyé, donc pas écrasé.
- **Tests** : `vendeur.test.tsx` (règles, parcours, écran du reste du menu, relecture), `rls.test.mjs` (menu à l'inscription, correction avec et sans menu, lignes refusées), robot `e2e/run.mjs` (captures `v04b-plat`, `v04c-menu`).
- **Limites** : les spots déjà inscrits ne repassent pas par ces écrans (leur menu se gère dans la gestion, une fois en ligne). Un spot inscrit avec un ancien téléphone peut ne pas avoir de plat principal.
- **À faire pour que ça marche en vrai** : appliquer la migration sur le vrai projet (`db query --remote -f`) **avant** de livrer l'app ; sinon le plat principal part quand même (fiche rapide) mais le reste du menu est ignoré par le serveur. Puis mise à jour de l'app (JavaScript seulement : EAS Update ou prochain build).

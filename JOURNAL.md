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
  - SMS réels ;
  - vidéos sur Cloudflare R2.

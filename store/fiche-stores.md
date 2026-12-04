# PorcHub · Textes des fiches App Store et Google Play

À copier-coller dans App Store Connect et dans la Google Play Console. Les longueurs sont vérifiées (limites entre parenthèses). Les visuels sont produits par le robot (voir la fin).

Ces textes ne promettent rien que l'app ne fasse pas aujourd'hui (4 décembre 2026) : pas de commande en ligne, pas de paiement, pas de réservation.

---

## App Store (Apple)

**Nom** (30) : PorcHub

**Sous-titre** (30) : Le bon spot à porc à Abidjan

**Texte promotionnel** (170, modifiable sans nouvelle version) :
Ce soir, on mange où ? Trouve en quelques secondes un spot à porc ouvert, bien noté et dans ton budget, près de chez toi à Abidjan. C'est gratuit !

**Mots-clés** (100, séparés par des virgules, sans espace) :
porc,braisé,abidjan,maquis,restaurant,grill,kedjenou,boucherie,traiteur,lounge,resto,carte,avis

**Catégorie principale** : Cuisine et boissons · **Catégorie secondaire** : Style de vie

**Description** (4 000) :

PorcHub, c'est l'app pour trouver le bon spot à porc à Abidjan.

Porc braisé, kédjenou, côtes grillées, brochettes… Tu as envie de porc, mais tu ne sais pas où aller ? Qui est ouvert maintenant ? C'est combien ? Et c'est bon, au moins ? PorcHub répond à tout ça avant même que tu te déplaces.

TROUVE LE BON SPOT
• Tous les spots sur une carte d'Abidjan, avec leur mascotte selon le type : restaurant, rôtisserie & grill, lounge & bar-grill, boucherie-charcuterie, traiteur & événements.
• Ou en liste, triés par distance, par note ou ouverts d'abord.
• Des filtres simples : ouvert maintenant, bien noté, ton budget, ta commune, tes plats préférés, les équipements (clim, parking, terrasse, wifi…).
• Une recherche par spot, par plat ou par commune.

TOUT SAVOIR AVANT D'Y ALLER
• Les horaires du jour et de la semaine, et si c'est ouvert en ce moment.
• Le menu avec les prix.
• Les vidéos du spot, filmées par le vendeur.
• Les avis des clients, avec la note, et les réponses du spot.
• Un toucher pour appeler, écrire sur WhatsApp ou lancer l'itinéraire.

GARDE TES ADRESSES
• Range tes spots dans des listes : « À tester », « Mes préférés »… pas besoin de compte.
• Donne ton avis : une note globale et une note par critère (compte gratuit, avec ton numéro).

TU TIENS UN SPOT ?
• Inscris ton spot gratuitement. Il est vérifié par l'équipe avant d'apparaître.
• Ouvre ou ferme en un geste, mets à jour tes horaires, ton menu et tes prix.
• Publie des vidéos de tes plats et réponds aux avis de tes clients.
• Suis combien de clients voient ta fiche, t'appellent ou demandent l'itinéraire.

PorcHub est gratuit, sans publicité.

Une question ? Écris-nous : kamfal.dev@gmail.com

**Nouveautés de cette version** : Première version de PorcHub. Bon appétit !

**Liens** :
- Assistance : https://porchub-legal.kamfal.workers.dev/
- Confidentialité : https://porchub-legal.kamfal.workers.dev/confidentialite

**Copyright** : 2026 Falikou Kamagaté et Marc Assaré

**Classification par âge** (questionnaire d'Apple, réponses proposées) :
- Violence, contenu sexuel, jeux d'argent, horreur : aucun.
- Alcool, tabac ou drogues (références) : rare ou léger, car la catégorie « Lounge & bar-grill » existe.
- Contenu créé par les utilisateurs : oui. Les avis et les vidéos sont modérés, et on peut signaler un contenu et bloquer un utilisateur.
- Accès web libre : non. Messagerie entre utilisateurs : non.
- Résultat attendu : 12+ (à confirmer selon le calcul d'Apple).

**Informations pour la vérification** : voir `store/comptes-demo.md` (fichier privé, hors de git).

---

## Google Play

**Nom de l'application** (30) : PorcHub : le porc à Abidjan

**Description courte** (80) :
Trouve un spot à porc ouvert, bien noté et pas cher, près de toi à Abidjan.

**Description complète** (4 000) : reprendre la description de l'App Store ci-dessus, telle quelle.

**Catégorie** : Cuisine et boissons · **Tags** : Restaurants, Recettes et cuisine locale (selon la liste de Google)

**Coordonnées** : kamfal.dev@gmail.com · site : https://porchub-legal.kamfal.workers.dev/

**Public cible** : 18 ans et plus (recommandé). L'app n'est pas pensée pour les enfants. Avec un public adulte, on évite les règles « Familles » de Google.

**Annonces** : non, l'app ne contient pas de publicité.

**Accès à l'application** : connexion nécessaire pour certaines fonctions. Donner les deux comptes de `store/comptes-demo.md`.

**Questionnaire de classification (IARC)** : mêmes réponses que pour Apple. Les utilisateurs peuvent échanger du contenu (avis, vidéos), qui est modéré, avec signalement et blocage.

**Sécurité des données et suppression de compte** : voir `store/confidentialite-stores.md`.

---

## Visuels

Pour tout refaire (après un changement d'écran) :

```bash
node e2e/build.mjs                 # version web
ROBOT=store node e2e/run.mjs       # captures au format exact de l'iPhone, x3, avec le faux serveur (environ 15 min)
node e2e/store-visuels.mjs         # cadre d'iPhone et accroches
```

En mode `store`, les adresses provisoires deviennent des rues présentables et le spot du robot s'appelle « Chez Mama Adjoua ». C'est valable pour ces captures seulement, jamais dans l'app. Les six écrans et leurs accroches sont listés en haut de `e2e/store-visuels.mjs`. Les fichiers vont dans `store/visuels/` (hors de git) :

| Fichier | Store | Taille | Obligatoire |
|---|---|---|---|
| `apple-6.9-*.png` (6) | App Store, iPhone 6,9 pouces | 1320 × 2868 | oui, de 3 à 10 |
| `google-telephone-*.png` (6) | Google Play, téléphone | 1080 × 1920 | oui, de 2 à 8 |
| `google-banniere.png` | Google Play, image de présentation | 1024 × 500 | oui |
| `google-icone.png` | Google Play, icône | 512 × 512 | oui |

L'icône de l'App Store vient directement du build (`assets/images/icon.png`, 1024 × 1024, sans transparence).

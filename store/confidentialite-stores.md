# PorcHub · Réponses aux questionnaires de confidentialité des stores

Ces réponses correspondent au code actuel (5 décembre 2026 : compte obligatoire, connexion par numéro sans code envoyé, plus d'e-mail). Supabase et Cloudflare agissent pour notre compte : pour Apple et Google, ce n'est ni du « suivi » ni un « partage » de données. Mise à jour du 7 décembre 2026 : les notifications push sont ajoutées (jeton d'appareil + commune + favoris, transmis à Expo). Si une fonction change (publicité, statistiques, connexion par SMS…), il faut les revoir.

## Liens à donner

| Champ | Adresse |
|---|---|
| Politique de confidentialité (Apple et Google) | https://porchub-legal.kamfal.workers.dev/confidentialite |
| Conditions d'utilisation | https://porchub-legal.kamfal.workers.dev/conditions |
| Page d'assistance / Support URL (Apple) | https://porchub-legal.kamfal.workers.dev/ |
| Suppression de compte (Google, obligatoire) | https://porchub-legal.kamfal.workers.dev/suppression-compte |
| E-mail de contact | kamfal.dev@gmail.com |

---

## Apple · App Store Connect › App Privacy

**Collectez-vous des données ?** Oui.

**Suivi (« tracking ») :** Non. Aucune donnée n'est utilisée pour suivre l'utilisateur entre applications ou sites, aucune publicité, aucun SDK de mesure.

| Catégorie Apple | Type | Liée à l'utilisateur | Suivi | Finalité |
|---|---|---|---|---|
| Contact Info | Phone Number (tous les comptes) | Oui | Non | App Functionality |
| Contact Info | Name (prénom affiché) | Oui | Non | App Functionality |
| User Content | Photos or Videos (vendeurs) | Oui | Non | App Functionality |
| User Content | Other User Content (avis, réponses, signalements) | Oui | Non | App Functionality |
| Identifiers | User ID | Oui | Non | App Functionality |
| Identifiers | Device ID (jeton de notification push, commune, favoris) | Oui | Non | App Functionality |
| Location | Precise Location (position de l'établissement, vendeurs seulement) | Oui | Non | App Functionality |
| Usage Data | Product Interaction (compteurs anonymes vues/appels/itinéraires/favoris par établissement) | **Non** | Non | App Functionality |

À **ne pas** cocher : Health, Financial Info, Contacts, Browsing/Search History, Diagnostics, Sensitive Info, Purchases, Emails or Text Messages, Audio Data, Advertising Data.

> La position du client n'est **pas** collectée : elle reste sur le téléphone (calcul des distances). Seule la position que le vendeur enregistre pour son établissement est envoyée.

---

## Google Play Console › Sécurité des données (Data safety)

**L'application collecte-t-elle ou partage-t-elle des données ?** Oui.
**Toutes les données sont-elles chiffrées en transit ?** Oui (HTTPS).
**Les utilisateurs peuvent-ils demander la suppression de leurs données ?** Oui : dans l'application (Profil › Supprimer mon compte) et via https://porchub-legal.kamfal.workers.dev/suppression-compte

**Partage avec des tiers :** Non (Supabase et Cloudflare sont des prestataires qui agissent pour notre compte : ce n'est pas un « partage » au sens de Google).

| Catégorie Google | Type | Collectée | Facultative | Finalité |
|---|---|---|---|---|
| Informations personnelles | Nom | Oui | Non | Fonctionnement de l'appli, Gestion du compte |
| Informations personnelles | Numéro de téléphone | Oui | Non (compte obligatoire) | Gestion du compte |
| Informations personnelles | ID utilisateur | Oui | Non | Gestion du compte |
| Position | Position exacte (établissement du vendeur) | Oui | Oui | Fonctionnement de l'appli |
| Photos et vidéos | Vidéos (vendeurs) | Oui | Oui | Fonctionnement de l'appli |
| Activité dans l'appli | Autre contenu généré par l'utilisateur (avis, réponses) | Oui | Oui | Fonctionnement de l'appli |
| Activité dans l'appli | Interactions avec l'appli (compteurs anonymes) | Oui | Non | Fonctionnement de l'appli (statistiques montrées au vendeur) |

Rien d'éphémère à déclarer. Aucune donnée financière, de santé, de contacts, de messages, d'audio, d'historique web ni d'identifiant publicitaire.

---

## Classification par âge

- **Apple :** cocher « Alcohol, Tobacco, or Drug Use or References » → *Infrequent/Mild* (lounges et bars-grills). Contenu généré par les utilisateurs : oui, modéré. Résultat attendu : **12+** (ou 13+ selon la grille 2026).
- **Google (questionnaire IARC) :** catégorie *Référence / Restauration* ; références à l'alcool : oui ; interaction entre utilisateurs : oui (avis publics) ; partage de la position : non ; achats : non.

## Note pour la vérification Apple (App Review Notes)

> PorcHub lists pork restaurants in Abidjan. An account is required: customers only type their first name and their phone number twice (no password, no code: the account is tied to the device and stays signed in); vendors also choose a 4-digit PIN.
> ⚠ Guideline 5.1.1(v) : Apple refuse souvent une app qui exige un compte pour consulter un contenu public. Si la revue bloque, rouvrir la consultation sans compte (`isPublicPath` dans `src/auth/LoginGate.tsx`) et mettre à jour cette note.
> User-generated content safeguards (Guideline 1.2): Terms with zero tolerance for objectionable content (shown at sign-up and in Profile), report button on every review and venue, block user, every venue and video is approved by our team before publication, reports handled within 24 hours.
> Account deletion: Profile › « Supprimer mon compte ».
> Demo accounts: customer — type any first name and 0700000101 twice. Vendor — tap « Tu tiens un spot ? Espace vendeur », « Déjà un compte vendeur ? Me connecter », number 0700000102 and the 4-digit PIN given in the Sign-in information fields (à créer avant l'envoi, sans le mettre dans ce fichier).

## Encore à faire côté légal

- [ ] Faire relire les conditions et la politique par un juriste.
- [ ] Déclarer le traitement de données à l'**ARTCI** (loi ivoirienne n° 2013-450) avant le lancement public.
- [ ] Tenir l'engagement « signalements traités sous 24 h » (vérifier l'onglet Contenus de l'admin chaque jour).

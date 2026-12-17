/**
 * Conditions d'utilisation et politique de confidentialité : une seule source,
 * affichée dans l'application et publiée sur la page web publique (scripts/deploy-legal.mjs).
 * Premier jet à faire relire par un juriste avant le lancement.
 */
export type LegalSection = { heading: string; body: string };

export const LEGAL = {
  editors: 'Falikou Kamagaté et Marc Assaré',
  place: 'Abidjan, Côte d’Ivoire',
  email: 'kamfal.dev@gmail.com',
  updated: '17 décembre 2026',
  site: 'https://porchub-legal.kamfal.workers.dev',
};

export const CONDITIONS: LegalSection[] = [
  {
    heading: 'Qui sommes-nous',
    body: `PorcHub est une application gratuite qui aide à trouver les restaurants, rôtisseries, lounges, boucheries-charcuteries et traiteurs spécialisés dans le porc à Abidjan. Elle est éditée par ${LEGAL.editors}, personnes physiques, ${LEGAL.place}. Contact : ${LEGAL.email}.`,
  },
  {
    heading: 'Accepter ces conditions',
    body: 'En utilisant PorcHub, tu acceptes ces conditions. Il faut un compte pour utiliser l’application : ton prénom et ton numéro WhatsApp suffisent, sans mot de passe, et tu restes connecté sur ton téléphone. À l’inscription, nous vérifions ton numéro avec un code reçu sur WhatsApp. Pour gérer un établissement, tu choisis en plus un code à 4 chiffres. Si tu as moins de 18 ans, utilise PorcHub avec l’accord d’un parent.',
  },
  {
    heading: 'Ton compte',
    body: 'Inscris-toi uniquement avec ton propre numéro. Tu es responsable de ce qui est publié depuis ton compte. Ne donne jamais ton code vendeur ni un code de récupération à quelqu’un : l’équipe PorcHub ne te demandera jamais ton code vendeur. Un compte par personne ; un établissement par compte vendeur. Tu peux supprimer ton compte à tout moment depuis le profil (« Supprimer mon compte ») ou en nous écrivant.',
  },
  {
    heading: 'Ce que tu publies',
    body: 'Les avis, réponses, vidéos et informations que tu publies doivent être vrais, respectueux et t’appartenir. Tu nous autorises à les afficher dans PorcHub, gratuitement et tant qu’ils sont en ligne. Tu peux les modifier ou les supprimer à tout moment.',
  },
  {
    heading: 'Tolérance zéro',
    body: 'Sont interdits : insultes, harcèlement, propos haineux ou discriminatoires, contenus sexuels ou violents, faux avis, publicité ou spam, informations trompeuses sur un établissement, et tout contenu illégal. Nous retirons ces contenus et pouvons suspendre ou supprimer le compte de leur auteur, sans préavis.',
  },
  {
    heading: 'Signaler et bloquer',
    body: 'Chaque avis et chaque établissement peuvent être signalés depuis l’application, et tu peux bloquer l’auteur d’un avis. L’équipe examine les signalements et retire les contenus contraires à ces conditions dans les 24 heures.',
  },
  {
    heading: 'Établissements',
    body: 'Chaque établissement est vérifié par l’équipe avant d’apparaître, ainsi que chaque vidéo. Le vendeur reste seul responsable de ses informations (adresse, horaires, prix, plats) et de ce qu’il sert. Les prix affichés sont indicatifs ; PorcHub ne vend rien et ne prend aucune commande ni aucun paiement.',
  },
  {
    heading: 'Alcool',
    body: 'Certains établissements (lounges, bars-grills) servent de l’alcool. Sa vente est réservée aux personnes majeures. L’abus d’alcool est dangereux pour la santé.',
  },
  {
    heading: 'Notre responsabilité',
    body: 'Nous faisons de notre mieux pour que les informations soient justes et que l’application fonctionne, sans pouvoir le garantir à tout moment. Les avis reflètent l’opinion de leurs auteurs. PorcHub n’est pas responsable des relations entre un client et un établissement.',
  },
  {
    heading: 'Changements',
    body: 'Nous pouvons faire évoluer PorcHub et ces conditions. En cas de changement important, nous te prévenons dans l’application. Ces conditions sont régies par le droit ivoirien.',
  },
];

export const CONFIDENTIALITE: LegalSection[] = [
  {
    heading: 'Responsables',
    body: `Les données sont traitées par ${LEGAL.editors}, éditeurs de PorcHub, ${LEGAL.place}, conformément à la loi ivoirienne n° 2013-450 relative à la protection des données à caractère personnel. Contact : ${LEGAL.email}.`,
  },
  {
    heading: 'Sans compte',
    body: 'Tu peux consulter les spots sans rien nous donner. Tes favoris et tes réglages restent alors sur ton téléphone.',
  },
  {
    heading: 'Ton compte',
    body: 'Pour créer un compte, nous gardons ton numéro WhatsApp, le prénom que tu choisis, la date de création et la date de ta dernière connexion. Ton téléphone garde une clé secrète qui le relie à ton compte. Le code à 4 chiffres des vendeurs et les codes de récupération sont gardés sous une forme brouillée que personne, même nous, ne peut relire. Ton numéro n’est jamais montré aux autres utilisateurs.',
  },
  {
    heading: 'Code de vérification WhatsApp',
    body: 'Pour vérifier ton numéro quand tu crées un compte ou que tu retrouves ton compte sur un nouveau téléphone, nous t’envoyons un code à 6 chiffres sur WhatsApp. Pour l’envoyer, ton numéro et le code sont transmis à VerifyWay, notre prestataire d’envoi, puis à WhatsApp (Meta). Le code ne sert qu’une fois et n’est valable que 10 minutes : nous n’en gardons qu’une forme brouillée, effacée après usage. Nous gardons aussi la date du dernier envoi, pour limiter le nombre de codes demandés.',
  },
  {
    heading: 'Ce que tu publies',
    body: 'Tes avis (note, critères, texte, commune) et ton prénom sont visibles par tous. Nous gardons aussi tes listes de favoris, les personnes que tu as bloquées et les signalements que tu envoies.',
  },
  {
    heading: 'Si tu es vendeur',
    body: 'Les informations de ton établissement, ou de chacun de tes établissements si tu en as plusieurs (nom, adresse, position sur la carte, horaires, prix, plats, vidéos et le numéro « pour les clients ») sont publiques une fois validées. Les offres du jour que tu publies (titre, montant, durée) sont publiques. Les vues, appels, itinéraires et favoris de ton établissement sont comptés de façon anonyme, sans savoir qui les a faits.',
  },
  {
    heading: 'Ta position',
    body: 'Si tu l’autorises, ta position sert à afficher les spots proches et les distances. Elle reste sur ton téléphone : elle n’est jamais envoyée ni enregistrée sur nos serveurs. Tu peux retirer l’autorisation dans les réglages du téléphone.',
  },
  {
    heading: 'Caméra, micro et galerie',
    body: 'Ils servent seulement aux vendeurs, pour filmer ou choisir la vidéo de leur établissement, et seulement quand ils le demandent.',
  },
  {
    heading: 'Notifications',
    body: 'Quand les alertes sont activées (pendant la présentation, dans le profil, ou d’office sur un téléphone qui autorise déjà les notifications), nous enregistrons un jeton propre à ton téléphone (fourni par Apple ou Google), ta commune et, si tu choisis « Mes favoris », la liste de tes spots favoris. Ils servent uniquement à t’envoyer les alertes demandées : nouveau spot dans ta commune, nouvelle vidéo ou offre d’un spot favori, réponse à ton avis. Le jeton est relié à ton compte. Pour livrer les alertes, il est transmis au service de notifications d’Expo, qui agit pour notre compte, puis à Apple ou Google. Tu peux les couper dans le profil (le jeton est alors effacé) ou dans les réglages du téléphone. Il est aussi effacé à la suppression de ton compte.',
  },
  {
    heading: 'Pas de publicité, pas de revente',
    body: 'PorcHub n’affiche aucune publicité, n’utilise aucun outil de pistage et ne vend ni ne loue tes données. Elles servent uniquement à faire fonctionner l’application, à modérer les contenus et à assurer la sécurité.',
  },
  {
    heading: 'Où sont tes données',
    body: 'Elles sont hébergées par nos prestataires techniques, Supabase (base de données, comptes), Cloudflare (site, vidéos et fichiers), Expo (envoi des notifications), VerifyWay (envoi du code de vérification par WhatsApp), dont les serveurs peuvent être situés hors de Côte d’Ivoire. Ils agissent pour notre compte et ne peuvent pas les utiliser pour eux-mêmes. Seuls les éditeurs et les membres de l’équipe de modération y ont accès, selon leur rôle.',
  },
  {
    heading: 'Combien de temps',
    body: 'Tant que ton compte existe. Quand tu le supprimes, ton compte, ton profil, tes avis, tes listes, tes blocages, tes établissements et leurs vidéos sont effacés tout de suite ; tes signalements restent, mais sans lien avec toi.',
  },
  {
    heading: 'Tes droits',
    body: `Tu peux consulter, corriger ou effacer tes données, et t’opposer à leur traitement. Le plus simple : modifier ton profil, tes avis ou supprimer ton compte dans l’application. Sinon, écris à ${LEGAL.email} depuis ton numéro ou en l’indiquant : nous répondons sous 30 jours. Tu peux aussi saisir l’ARTCI (Autorité de Régulation des Télécommunications/TIC de Côte d’Ivoire).`,
  },
  {
    heading: 'Supprimer ton compte',
    body: `Dans l’application : Profil, puis « Supprimer mon compte ». Sans l’application : écris à ${LEGAL.email} avec le numéro de ton compte, en objet « Suppression de compte » ; c’est fait sous 7 jours.`,
  },
  {
    heading: 'Changements',
    body: `Cette politique peut évoluer ; la date de mise à jour est indiquée en bas. Dernière mise à jour : ${LEGAL.updated}.`,
  },
];

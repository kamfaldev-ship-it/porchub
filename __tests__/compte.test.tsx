import AsyncStorage from '@react-native-async-storage/async-storage';
import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { auth } from '@/auth';
import { ErrorScreen } from '@/states/ErrorScreen';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));

const mockNetwork = (global as any).mockNetwork as { state: object; set: (online: boolean) => void };
const PHONE = '0700000001';
const press = async (name: string | RegExp, role: 'button' | 'tab' | 'checkbox' = 'button') => { await fireEvent.press(await screen.findByRole(role, { name })); };
const type = async (label: string, value: string) => { await fireEvent.changeText(screen.getByLabelText(label), value); };
const wait = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;
const saved = async () => JSON.parse((await AsyncStorage.getItem('porchub.moi.v1')) ?? '{}');

const connected = { session: PHONE, names: { [PHONE]: 'Aya Test' } };
const guest = { session: null, names: {} };
const review = { spotId: 'tantie-awa', owner: PHONE, stars: 4, criteria: {}, text: 'Mon test', updatedAt: Date.parse('2026-11-26T10:00:00Z') };
const start = async (url: string, me?: object) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await AsyncStorage.clear();
  // Compte obligatoire : connecté par défaut ; `{ session: null }` pour partir sans compte.
  if (me) await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify({ ...connected, ...me }));
  await renderRouter('src/app', { initialUrl: url });
  await wait(0);
};

beforeEach(() => mockNetwork.set(true));

const signInFlow = async (phone = PHONE) => {
  await type('Ton prénom', 'Aya');
  await type('Ton numéro WhatsApp', phone);
  await type('Confirme ton numéro WhatsApp', phone);
  await press('C’est parti');
  await wait(0);
};
afterEach(() => jest.restoreAllMocks());

test('16 : sans compte, l’app ouvre la connexion ; prénom et numéro saisi deux fois, sans mot de passe', async () => {
  const client = jest.spyOn(auth(), 'client');
  await start('/accueil', guest);
  expect(screen).toHavePathname('/connexion');
  expect(screen.getByRole('header', { name: 'Bienvenue sur PorcHub.' })).toBeTruthy();
  expect(sees('Mode test : rien ne part au serveur.')).toBe(true);
  expect(screen.queryByRole('button', { name: 'Plus tard' })).toBeNull();
  await press('C’est parti');
  expect(sees('Écris ton prénom.')).toBe(true);
  await type('Ton prénom', '  Aya  ');
  await type('Ton numéro WhatsApp', '07 00 00 00 01');
  await type('Confirme ton numéro WhatsApp', '0700000010');
  await press('C’est parti');
  expect(sees('Les deux numéros ne sont pas pareils. Vérifie-les.')).toBe(true);
  expect(client).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Ton numéro WhatsApp').props.keyboardType).toBe('number-pad');
  await type('Confirme ton numéro WhatsApp', PHONE);
  await press('C’est parti');
  await wait(0);
  expect(client).toHaveBeenCalledWith(PHONE, 'Aya');
  expect(screen).toHavePathname('/onboarding/valeur');
  expect(await saved()).toMatchObject({ session: PHONE, names: { [PHONE]: 'Aya' } });
});

test('16 : le numéro d’un compte vendeur renvoie vers la connexion avec le code', async () => {
  jest.spyOn(auth(), 'client').mockResolvedValueOnce({ ok: false, message: 'Ce numéro a un compte vendeur. Connecte-toi avec ton code à 4 chiffres.', raison: 'vendeur' });
  await start('/connexion', guest);
  await signInFlow();
  expect(sees(/compte vendeur/)).toBe(true);
  expect(screen).toHavePathname('/connexion');
  await press('Me connecter avec mon code');
  expect(screen).toHavePathname('/vendeur/compte');
  expect(screen.getByLabelText('Ton numéro WhatsApp').props.value).toBe('07 00 00 00 01');
  expect(screen.getByLabelText('Ton code à 4 chiffres')).toBeTruthy();
});

test('16 → récupération : un numéro déjà utilisé sur un autre téléphone', async () => {
  jest.spyOn(auth(), 'client').mockResolvedValueOnce({ ok: false, message: 'Ce numéro a déjà un compte, sur un autre téléphone.', raison: 'autre-telephone' });
  const recuperer = jest.spyOn(auth(), 'recuperer');
  await start('/connexion', guest);
  await signInFlow();
  await press('J’ai un code de récupération');
  expect(screen).toHavePathname('/recuperation');
  await press('Récupérer mon compte');
  expect(sees('Le code de récupération a 6 chiffres.')).toBe(true);
  await type('Code de récupération', '48 29 13');
  await press('Récupérer mon compte');
  await wait(0);
  expect(recuperer).toHaveBeenCalledWith(PHONE, '482913', undefined);
  expect((await saved()).session).toBe(PHONE);
});

test('récupération d’un compte vendeur : le serveur demande le nouveau code à 4 chiffres', async () => {
  const recuperer = jest.spyOn(auth(), 'recuperer').mockResolvedValueOnce({ ok: false, message: 'C’est un compte vendeur : choisis aussi ton nouveau code à 4 chiffres.', raison: 'code-requis' }).mockResolvedValueOnce({ ok: true });
  await start(`/recuperation?numero=${PHONE}`, guest);
  await type('Code de récupération', '482913');
  await press('Récupérer mon compte');
  await wait(0);
  await type('Nouveau code vendeur à 4 chiffres', '4827');
  await type('Confirme ton nouveau code', '4828');
  await press('Récupérer mon compte');
  expect(sees('Les deux codes ne sont pas pareils.')).toBe(true);
  await type('Confirme ton nouveau code', '4827');
  await press('Récupérer mon compte');
  await wait(0);
  expect(recuperer).toHaveBeenLastCalledWith(PHONE, '482913', '4827');
  expect(screen).toHavePathname('/vendeur/mon-spot');
});

test('16 : pendant l’attente, le bouton est bloqué', async () => {
  const client = jest.spyOn(auth(), 'client').mockImplementation(() => new Promise(() => {}));
  await start('/connexion', guest);
  await signInFlow();
  expect(screen.getByRole('button', { name: 'Un instant…' })).toBeDisabled();
  await press('Un instant…');
  expect(client).toHaveBeenCalledTimes(1);
});

test('16 : « Espace vendeur » mène à la création du compte vendeur', async () => {
  await start('/connexion', guest);
  await press('Tu tiens un spot ? Espace vendeur');
  expect(screen).toHavePathname('/vendeur/compte');
  expect(screen.getByLabelText('Choisis ton code à 4 chiffres')).toBeTruthy();
});

test('18 : si le serveur refuse la suppression, rien n’est effacé', async () => {
  jest.spyOn(auth(), 'deleteAccount').mockResolvedValueOnce({ ok: false, message: 'Pas de réponse du serveur.' });
  await start('/profil', { ...connected, reviews: [review] });
  await press('Supprimer mon compte');
  await press('Supprimer définitivement');
  await wait(0);
  expect(sees('Pas de réponse du serveur.')).toBe(true);
  expect((await saved()).session).toBe(PHONE);
  expect((await saved()).reviews).toHaveLength(1);
});

test('18 : si le prénom ne peut pas être enregistré, il ne change pas', async () => {
  jest.spyOn(auth(), 'saveName').mockResolvedValueOnce({ ok: false, message: 'Ça n’a pas marché.' });
  await start('/profil', connected);
  await press('Modifier mon nom');
  await type('Ton prénom', 'Autre');
  await press('Enregistrer');
  await wait(0);
  expect(sees('Ça n’a pas marché.')).toBe(true);
  expect((await saved()).names[PHONE]).toBe('Aya Test');
});

test('13 → 14 : écrire un avis, puis le publier', async () => {
  await start('/spot/tantie-awa');
  await press('Écrire un avis');
  expect(screen).toHavePathname('/spot/tantie-awa/avis');
  await press('Publier mon avis');
  expect(sees('Choisis d’abord ta note globale.')).toBe(true);
  await press('Note globale : 4 sur 5');
  expect(sees('Très bien !')).toBe(true);
  await press('Goût : 5 sur 5');
  await type('Ton commentaire', 'Très bon porc');
  expect(sees('13 / 500')).toBe(true);
  await press('Ajouter une photo');
  expect(sees('Les photos et vidéos arriveront avec le stockage en ligne.')).toBe(true);
  await press('Publier mon avis');
  expect(screen).toHavePathname('/spot/tantie-awa/merci');
  expect(sees("Merci Aya, c'est publié !")).toBe(true);
  await press('Retour au spot');
  expect(screen).toHavePathname('/spot/tantie-awa');
  expect(sees('Très bon porc')).toBe(true);
  expect(screen.getByRole('button', { name: 'Modifier mon avis' })).toBeTruthy();
  expect((await saved()).reviews[0]).toMatchObject({ stars: 4, criteria: { Goût: 5, Prix: 0 }, text: 'Très bon porc' });
  // Le retour suivant ne repasse pas par la connexion.
  await press('Retour');
  expect(screen).toHavePathname('/accueil');
});

test('16 : un nouveau compte refait la présentation, même sur un téléphone qui l’a déjà vue', async () => {
  await start('/connexion', guest);
  // Le téléphone a déjà fini la présentation (autre compte, essai précédent).
  await AsyncStorage.setItem('porchub.preferences.v1', JSON.stringify({ commune: 'Marcory', communeChosen: true, onboarded: true }));
  await act(async () => { await renderRouter('src/app', { initialUrl: '/connexion' }); });
  await signInFlow();
  expect(screen).toHavePathname('/onboarding/valeur');
  // Si on quitte en route, l'application reprend la présentation au lieu d'entrer directement.
  expect(JSON.parse((await AsyncStorage.getItem('porchub.preferences.v1'))!)).toMatchObject({ onboarded: false, communeChosen: true });
});

test('16 : depuis l’écran de lancement, un nouveau compte ne saute pas la présentation', async () => {
  await start('/', guest);
  await AsyncStorage.setItem('porchub.preferences.v1', JSON.stringify({ commune: 'Marcory', communeChosen: true, onboarded: true }));
  await act(async () => { await renderRouter('src/app', { initialUrl: '/' }); });
  await wait(2000);
  await press('Commencer');
  expect(screen).toHavePathname('/connexion');
  await signInFlow();
  await wait(500);
  expect(screen).toHavePathname('/onboarding/valeur');
});

test('16 : rouvrir l’application sur une autre page ne fait pas sauter la présentation à un nouveau compte', async () => {
  await start('/liste', guest);
  await AsyncStorage.setItem('porchub.preferences.v1', JSON.stringify({ commune: 'Marcory', communeChosen: true, onboarded: true }));
  await act(async () => { await renderRouter('src/app', { initialUrl: '/liste' }); });
  await wait(500);
  expect(screen).toHavePathname('/connexion'); // le garde de connexion a retenu « /liste » comme suite
  await signInFlow();
  await wait(500);
  expect(screen).toHavePathname('/onboarding/valeur');
});

test('16 : se reconnecter à un compte existant va droit à la carte quand la présentation est vue', async () => {
  await start('/connexion?mode=connexion', guest);
  await AsyncStorage.setItem('porchub.preferences.v1', JSON.stringify({ commune: 'Marcory', communeChosen: true, onboarded: true }));
  await act(async () => { await renderRouter('src/app', { initialUrl: '/connexion?mode=connexion' }); });
  await type('Ton numéro WhatsApp', PHONE);
  await press('Me connecter');
  await wait(0);
  expect(screen).toHavePathname('/accueil');
});

test('13 : l’adresse directe de l’avis exige aussi un compte', async () => {
  await start('/spot/tantie-awa/avis', guest);
  expect(screen).toHavePathname('/connexion');
  await signInFlow();
  expect(screen).toHavePathname('/spot/tantie-awa/avis');
});

test('19 : modifier puis supprimer un avis', async () => {
  await start('/mes-avis', { ...connected, reviews: [review] });
  expect(sees('Mes avis · 1')).toBe(true);
  expect(sees("Aujourd'hui · Cocody")).toBe(true);
  await press('Modifier');
  expect(screen.getByLabelText('Ton commentaire').props.value).toBe('Mon test');
  await type('Ton commentaire', 'Corrigé');
  await press('Enregistrer mon avis');
  expect(sees("Merci Aya, c'est publié !")).toBe(true);
  await press('Voir mes avis');
  expect(screen).toHavePathname('/mes-avis');
  expect(sees('Corrigé')).toBe(true);
  await press('Supprimer');
  await press('Garder mon avis');
  expect(sees('Corrigé')).toBe(true);
  await press('Supprimer');
  await press('Supprimer l’avis');
  expect(sees('Pas encore d’avis.')).toBe(true);
  expect((await saved()).reviews).toEqual([]);
});

test('21 → 15 : favoris vide, puis ajout, retrait et listes', async () => {
  await start('/favoris');
  expect(sees('Rien ici pour l’instant.')).toBe(true);
  await press('Explorer la carte');
  expect(screen).toHavePathname('/accueil');
  await press('Voir Chez Tantie Awa');
  await press('Ajouter aux favoris');
  await press('Nouvelle liste');
  await press('Créer et ajouter');
  expect(sees('Donne un nom à ta liste.')).toBe(true);
  await type('Nom de la liste', 'Samedi');
  await press('Créer et ajouter');
  expect(screen.getByRole('checkbox', { name: 'Samedi' })).toBeChecked();
  await press('Terminé');
  await press('Fermer');
  await press('Onglet Favoris', 'tab');
  expect(screen.getByRole('button', { name: 'Liste Samedi, 1 spot' })).toBeSelected();
  await press('Modifier');
  await press('Retirer Chez Tantie Awa');
  expect(sees(/Cette liste est vide/)).toBe(true);
  await press('Supprimer cette liste');
  expect(sees('Rien ici pour l’instant.')).toBe(true);
});

test('15 : créer une liste, refus d’un nom en double, listes de base protégées', async () => {
  await start('/favoris', { lists: [{ id: 'a-tester', name: 'À tester', spotIds: ['tantie-awa', 'disparu'] }] });
  expect(screen.getByRole('button', { name: 'Liste À tester, 1 spot' })).toBeSelected();
  await press('Modifier');
  expect(screen.queryByRole('button', { name: 'Supprimer cette liste' })).toBeNull();
  await press('Créer une liste');
  await type('Nom de la liste', 'a tester');
  await press('Créer la liste');
  expect(sees('Tu as déjà une liste avec ce nom.')).toBe(true);
  await type('Nom de la liste', 'Dimanche');
  await press('Créer la liste');
  expect(screen.getByRole('button', { name: 'Liste Dimanche, 0 spot' })).toBeSelected();
});

test('07 : le cœur de la fiche enregistre le spot', async () => {
  await start('/spot/tantie-awa');
  await press('Ajouter aux favoris');
  await press('Mes préférés', 'checkbox');
  await press('Terminé');
  expect(screen.getByRole('button', { name: 'Modifier les favoris' })).toBeTruthy();
  expect((await saved()).lists[1].spotIds).toEqual(['tantie-awa']);
});

test('18 : sans compte, seules la connexion et les conditions sont ouvertes', async () => {
  await start('/profil', guest);
  expect(screen).toHavePathname('/connexion');
  await press('Lire les conditions');
  expect(screen).toHavePathname('/conditions');
  expect(sees('Tolérance zéro')).toBe(true);
});

test('18 : aide, conditions, confidentialité et commune', async () => {
  await start('/profil');
  await press('Aide');
  expect(sees('Écris-nous à kamfal.dev@gmail.com. On te répond en français.')).toBe(true);
  await press('Retour');
  await press('Conditions d’utilisation');
  expect(sees('Tolérance zéro')).toBe(true);
  await press('Politique de confidentialité');
  expect(sees('Ta position')).toBe(true);
  expect(sees('Contact : kamfal.dev@gmail.com')).toBe(true);
  await press('Retour');
  await press('Retour');
  await press('Confidentialité');
  expect(sees('Supprimer ton compte')).toBe(true);
  await press('Retour');
  await press('Ma commune : Cocody');
  await press('Marcory');
  await press("C'est parti");
  expect(screen).toHavePathname('/accueil');
  expect(screen.getByRole('button', { name: 'Voir Nanan Lounge' })).toBeTruthy();
});

test('18 : prénom, mode léger et déconnexion', async () => {
  await start('/profil', { session: PHONE, names: {} });
  await press('Modifier mon nom');
  await press('Enregistrer');
  expect(sees('Écris ton prénom.')).toBe(true);
  await type('Ton prénom', 'Aya Koné');
  await press('Enregistrer');
  expect(sees('Aya Koné')).toBe(true);
  expect(sees('AK')).toBe(true);
  await fireEvent(screen.getByLabelText('Mode léger'), 'valueChange', true);
  expect((await saved()).lite).toBe(true);
  await press('Se déconnecter');
  await wait(0);
  expect(screen).toHavePathname('/connexion');
  expect((await saved()).session ?? null).toBeNull();
});

test('18 : suppression du compte, avec confirmation', async () => {
  await start('/profil', { ...connected, reviews: [review], lists: [{ id: 'preferes', name: 'Mes préférés', spotIds: ['tantie-awa'] }] });
  expect(screen.getByRole('button', { name: '1 avis' })).toBeTruthy();
  await press('Supprimer mon compte');
  await press('Annuler');
  expect((await saved()).session).toBe(PHONE);
  await press('Supprimer mon compte');
  await press('Supprimer définitivement');
  await wait(0);
  expect(screen).toHavePathname('/connexion');
  expect(await saved()).toMatchObject({ session: null, reviews: [], names: {} });
});

test('avis des autres : signaler, bloquer, puis débloquer', async () => {
  await start('/spot/tantie-awa');
  await press('Signaler ou bloquer Moussa T.');
  await press('Signaler cet avis');
  await press('Faux avis');
  await press('Envoyer le signalement');
  expect(sees(/n’a pas été envoyé/)).toBe(true);
  await press('Compris');
  await press('Signaler ou bloquer Moussa T.');
  await press('Bloquer Moussa T.');
  expect(sees('Moussa T.')).toBe(false);
  await press('Retour');
  await press('Onglet Profil', 'tab');
  await press('Personnes bloquées : 1');
  await press('Débloquer Moussa T.');
  expect(sees('Plus personne n’est bloqué.')).toBe(true);
  expect((await saved()).blocked).toEqual([]);
});

test('22 : la coupure affiche l’écran hors connexion avec les derniers spots vus', async () => {
  await start('/accueil', { seen: ['tantie-awa'] });
  await act(async () => mockNetwork.set(false));
  expect(sees('Tu es hors connexion.')).toBe(true);
  await press('Réessayer');
  expect(sees('Toujours pas de réseau.')).toBe(true);
  // Le numéro et l'itinéraire restent accessibles, pas la fiche complète.
  const items = screen.getAllByRole('button', { name: 'Voir Chez Tantie Awa' });
  await fireEvent.press(items[items.length - 1]);
  expect(screen.getByRole('button', { name: 'Appeler' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Voir la fiche complète' })).toBeNull();
  await press('Fermer');
  await act(async () => mockNetwork.set(true));
  expect(sees('Tu es hors connexion.')).toBe(false);
  expect(screen).toHavePathname('/accueil');
});

test('22 : « Réessayer » relit le réseau même sans notification', async () => {
  await start('/accueil');
  await act(async () => mockNetwork.set(false));
  expect(sees('Aucun spot consulté pour le moment.')).toBe(true);
  mockNetwork.state = { isConnected: true, isInternetReachable: true };
  await press('Réessayer');
  expect(sees('Tu es hors connexion.')).toBe(false);
});

test('23 : réglages du téléphone ou choix de la commune', async () => {
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await start('/localisation-refusee');
  await press('Ouvrir les réglages');
  expect(settings).toHaveBeenCalled();
  await press('Choisir ma commune');
  expect(screen).toHavePathname('/onboarding/commune');
});

test('24 : l’aperçu du chargement s’ouvre et se ferme ; 22 et 25 aussi', async () => {
  await start('/etats');
  await press('24 · Chargement');
  expect(sees('Ça chauffe…')).toBe(true);
  await press('Fermer l’aperçu');
  await press('25 · Erreur');
  expect(sees('Oups, ça a brûlé.')).toBe(true);
  await press('Réessayer');
  await press('22 · Hors connexion');
  await press('Réessayer');
  expect(screen.getByRole('button', { name: '25 · Erreur' })).toBeTruthy();
});

test('25 : erreur : réessayer relance, signaler ouvre un e-mail avec le code', async () => {
  const retry = jest.fn();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await render(<ErrorScreen code="E-123456" onRetry={retry} />);
  expect(sees('Code : E-123456')).toBe(true);
  await press('Signaler le problème');
  expect(open).toHaveBeenCalledTimes(1);
  expect(String(open.mock.calls[0][0])).toMatch(/^mailto:.+E-123456/);
  open.mockRestore();
  await press('Réessayer');
  expect(retry).toHaveBeenCalledTimes(1);
});

test('16 : onglet « Me connecter » : le numéro seul suffit, sans prénom ni confirmation', async () => {
  const connexion = jest.spyOn(auth(), 'clientConnexion');
  const create = jest.spyOn(auth(), 'client');
  await start('/connexion', guest);
  await press('Me connecter', 'tab');
  expect(screen.getByRole('header', { name: 'Content de te revoir.' })).toBeTruthy();
  expect(screen.queryByLabelText('Ton prénom')).toBeNull();
  expect(screen.queryByLabelText('Confirme ton numéro WhatsApp')).toBeNull();
  await press('Me connecter');
  expect(sees('Entre un numéro à 10 chiffres qui commence par 0.')).toBe(true);
  await type('Ton numéro WhatsApp', PHONE);
  await press('Me connecter');
  await wait(0);
  expect(connexion).toHaveBeenCalledWith(PHONE);
  expect(create).not.toHaveBeenCalled();
  expect(screen).toHavePathname('/onboarding/valeur');
  expect(await saved()).toMatchObject({ session: PHONE });
});

test('16 : connexion refusée (autre téléphone) : récupération, création et espace vendeur proposés', async () => {
  jest.spyOn(auth(), 'clientConnexion').mockResolvedValueOnce({ ok: false, message: 'Ce numéro n’est pas reconnu sur ce téléphone.', raison: 'autre-telephone' });
  await start('/connexion', guest);
  await press('Me connecter', 'tab');
  await type('Ton numéro WhatsApp', PHONE);
  await press('Me connecter');
  await wait(0);
  expect(sees('Ce numéro n’est pas reconnu sur ce téléphone.')).toBe(true);
  expect(screen.getByRole('button', { name: 'J’ai un code de récupération' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Je suis vendeur : me connecter avec mon code' })).toBeTruthy();
  await press('Créer mon compte');
  expect(screen.getByLabelText('Ton prénom')).toBeTruthy();
});

/* ---------- Code reçu sur WhatsApp (VerifyWay) ---------- */

const NEED_CODE = { ok: false, message: 'Entre le code reçu sur WhatsApp.', raison: 'code-whatsapp' } as const;

test('16 : création de compte avec le code WhatsApp : étape « code », renvoi après 60 s, puis connexion', async () => {
  const client = jest.spyOn(auth(), 'client').mockResolvedValueOnce(NEED_CODE).mockResolvedValueOnce({ ok: true });
  const demander = jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: true, envoye: true });
  await start('/connexion', guest);
  await signInFlow();
  expect(demander).toHaveBeenCalledWith(PHONE, 'creation');
  expect(screen.getByRole('header', { name: 'Vérifie ton numéro.' })).toBeTruthy();
  expect(sees(/envoyé sur WhatsApp au \+225 07 00 00 00 01/)).toBe(true);
  expect(screen.queryByText('Entre le code reçu sur WhatsApp.')).toBeNull(); // pas une erreur
  expect(screen.queryByLabelText('Ton prénom')).toBeNull();
  expect(screen).toHavePathname('/connexion');

  await press('Valider le code');
  expect(sees('Le code a 6 chiffres.')).toBe(true);
  await type('Code reçu sur WhatsApp', '48 29 1x3');
  expect(screen.getByLabelText('Code reçu sur WhatsApp').props.value).toBe('482913'); // seuls les chiffres restent

  // Renvoi : bloqué pendant 60 secondes.
  expect(screen.getByRole('button', { name: 'Renvoyer le code (60 s)' }).props.accessibilityState?.disabled ?? screen.getByRole('button', { name: 'Renvoyer le code (60 s)' }).props.disabled).toBeTruthy();
  await wait(61_000);
  await press('Renvoyer le code');
  await wait(0);
  expect(demander).toHaveBeenCalledTimes(2);

  await type('Code reçu sur WhatsApp', '482913');
  await press('Valider le code');
  await wait(0);
  expect(client).toHaveBeenLastCalledWith(PHONE, 'Aya', '482913');
  expect(screen).toHavePathname('/onboarding/valeur');
  expect(await saved()).toMatchObject({ session: PHONE, names: { [PHONE]: 'Aya' } });
});

test('16 : code WhatsApp faux ou expiré : message clair, et « Changer de numéro » revient au formulaire', async () => {
  jest.spyOn(auth(), 'client')
    .mockResolvedValueOnce(NEED_CODE)
    .mockResolvedValueOnce({ ok: false, message: 'Code incorrect. Encore 4 essais.' })
    .mockResolvedValueOnce({ ok: false, message: 'Ce code a expiré. Demande-en un nouveau.', raison: 'code-expire' });
  jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: true, envoye: true });
  await start('/connexion', guest);
  await signInFlow();
  await type('Code reçu sur WhatsApp', '000000');
  await press('Valider le code');
  await wait(0);
  expect(sees('Code incorrect. Encore 4 essais.')).toBe(true);
  await type('Code reçu sur WhatsApp', '111111');
  await press('Valider le code');
  await wait(0);
  expect(sees('Ce code a expiré. Demande-en un nouveau.')).toBe(true);
  expect(screen).toHavePathname('/connexion');
  await press('Changer de numéro');
  expect(screen.getByLabelText('Ton prénom')).toBeTruthy();
  expect(screen.queryByLabelText('Code reçu sur WhatsApp')).toBeNull();
});

test('16 : si le serveur ne peut pas envoyer le code, la personne le voit et reste sur le formulaire', async () => {
  jest.spyOn(auth(), 'client').mockResolvedValueOnce(NEED_CODE);
  jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: false, message: 'Le code n’a pas pu partir sur WhatsApp. Vérifie ton numéro et réessaie dans un instant.' });
  await start('/connexion', guest);
  await signInFlow();
  expect(sees(/n’a pas pu partir sur WhatsApp/)).toBe(true);
  expect(screen.getByLabelText('Ton prénom')).toBeTruthy();
});

test('vendeur : inscription avec le code à 4 chiffres, puis le code WhatsApp', async () => {
  const creer = jest.spyOn(auth(), 'vendeurCreer').mockResolvedValueOnce(NEED_CODE).mockResolvedValueOnce({ ok: true });
  jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: true, envoye: true });
  await start('/vendeur/compte', guest);
  await type('Ton prénom', 'Koffi');
  await type('Ton numéro WhatsApp', PHONE);
  await type('Confirme ton numéro WhatsApp', PHONE);
  await type('Choisis ton code à 4 chiffres', '4827');
  await type('Confirme ton code', '4827');
  await press('Créer mon compte');
  await wait(0);
  expect(creer).toHaveBeenCalledWith(PHONE, 'Koffi', '4827');
  expect(screen.getByRole('header', { name: 'Vérifie ton numéro.' })).toBeTruthy();
  await type('Code reçu sur WhatsApp', '482913');
  await press('Valider le code');
  await wait(0);
  expect(creer).toHaveBeenLastCalledWith(PHONE, 'Koffi', '4827', '482913');
  expect(screen).toHavePathname('/vendeur/spot');
});

test('récupération : code reçu sur WhatsApp quand il est en service, secours par le code de l’équipe', async () => {
  jest.spyOn(auth(), 'codeWhatsappActif').mockResolvedValue(true);
  const demander = jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: true, envoye: true });
  const recuperer = jest.spyOn(auth(), 'recuperer').mockResolvedValue({ ok: true });
  await start(`/recuperation?numero=${PHONE}`, guest);
  await wait(0);
  expect(sees(/On t’envoie tout de suite un code/)).toBe(true);
  expect(screen.queryByLabelText('Code de récupération')).toBeNull();
  await press('Recevoir le code sur WhatsApp');
  await wait(0);
  expect(demander).toHaveBeenCalledWith(PHONE, 'recuperation');
  await type('Code reçu sur WhatsApp', '482913');
  await press('Récupérer mon compte');
  await wait(0);
  expect(recuperer).toHaveBeenCalledWith(PHONE, '482913', undefined, 'whatsapp');
  expect(screen).toHavePathname('/onboarding/valeur');
});

test('récupération : « J’ai un code de l’équipe » et code WhatsApp indisponible → formulaire de l’équipe', async () => {
  jest.spyOn(auth(), 'codeWhatsappActif').mockResolvedValue(true);
  jest.spyOn(auth(), 'demanderCode').mockResolvedValue({ ok: true, envoye: false });
  await start(`/recuperation?numero=${PHONE}`, guest);
  await wait(0);
  await press('Recevoir le code sur WhatsApp');
  await wait(0);
  expect(sees(/Le code WhatsApp n’est pas disponible/)).toBe(true);
  expect(screen.getByLabelText('Code de récupération')).toBeTruthy(); // retour au code de l'équipe
  expect(screen.queryByRole('button', { name: 'Recevoir un code sur WhatsApp' })).toBeNull();
});

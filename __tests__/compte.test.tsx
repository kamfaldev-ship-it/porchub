import AsyncStorage from '@react-native-async-storage/async-storage';
import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { auth } from '@/auth';
import { CodeScreen } from '@/auth/CodeScreen';
import { ErrorScreen } from '@/states/ErrorScreen';

jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));

const mockNetwork = (global as any).mockNetwork as { state: object; set: (online: boolean) => void };
const PHONE = '0700000001';
const press = async (name: string | RegExp, role: 'button' | 'tab' | 'checkbox' = 'button') => { await fireEvent.press(await screen.findByRole(role, { name })); };
const type = async (label: string, value: string) => { await fireEvent.changeText(screen.getByLabelText(label), value); };
const wait = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const sees = (t: string | RegExp) => screen.queryAllByText(t).length > 0;
const saved = async () => JSON.parse((await AsyncStorage.getItem('porchub.moi.v1')) ?? '{}');

const review = { spotId: 'tantie-awa', owner: PHONE, stars: 4, criteria: {}, text: 'Mon test', updatedAt: Date.parse('2026-11-26T10:00:00Z') };
const start = async (url: string, me?: object) => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-26T19:00:00Z'));
  await AsyncStorage.clear();
  if (me) await AsyncStorage.setItem('porchub.moi.v1', JSON.stringify(me));
  await renderRouter('src/app', { initialUrl: url });
  await wait(0);
};
const connected = { session: PHONE, names: { [PHONE]: 'Aya Test' } };

beforeEach(() => mockNetwork.set(true));

const PASSWORD = 'motdepasse1';
const signInFlow = async () => {
  await type('Ton numéro de téléphone', PHONE);
  await type('Mot de passe', PASSWORD);
  await press('Se connecter');
  await wait(0);
};
const fillSignUp = async (password = PASSWORD, again = password) => {
  await type('Ton numéro de téléphone', PHONE);
  await type('Mot de passe', password);
  await type('Répète le mot de passe', again);
};
afterEach(() => jest.restoreAllMocks());

test('16 → 18 : connexion depuis le profil, champs vérifiés, mode test annoncé', async () => {
  await start('/profil');
  await press('Se connecter');
  expect(sees('Mode test : le compte reste sur ce téléphone, le mot de passe n’est pas vérifié.')).toBe(true);
  await type('Ton numéro de téléphone', '12345');
  await press('Se connecter');
  expect(sees('Entre un numéro à 10 chiffres qui commence par 0.')).toBe(true);
  await type('Ton numéro de téléphone', PHONE);
  await press('Se connecter');
  expect(sees('Entre ton mot de passe.')).toBe(true);
  await signInFlow();
  expect(screen).toHavePathname('/profil');
  expect(sees('+225 07 00 00 00 01')).toBe(true);
  expect((await saved()).session).toBe(PHONE);
  expect(JSON.stringify(await saved())).not.toContain(PASSWORD);
});

test('16 : inscription : longueur, répétition, avertissement et mot de passe masqué', async () => {
  const signUp = jest.spyOn(auth(), 'signUp');
  await start('/connexion');
  await press('Créer un compte');
  expect(screen.getByRole('header', { name: 'Crée ton compte.' })).toBeTruthy();
  expect(sees(/on ne peut pas le récupérer par SMS/)).toBe(true);
  await fillSignUp('court');
  await press('Créer mon compte');
  expect(sees('Choisis un mot de passe d’au moins 8 caractères.')).toBe(true);
  await fillSignUp(PASSWORD, 'autrechose1');
  await press('Créer mon compte');
  expect(sees('Les deux mots de passe sont différents.')).toBe(true);
  expect(signUp).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(true);
  await press('Afficher le mot de passe');
  expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(false);
  await fillSignUp();
  await press('Créer mon compte');
  await wait(0);
  expect(signUp).toHaveBeenCalledWith(PHONE, PASSWORD);
  expect(screen).toHavePathname('/profil');
});

test('16 : changer de mode efface le mot de passe saisi', async () => {
  await start('/connexion');
  await type('Mot de passe', PASSWORD);
  await press('Créer un compte');
  expect(screen.getByLabelText('Mot de passe').props.value).toBe('');
  await press('J’ai déjà un compte');
  expect(screen.getByRole('button', { name: 'Se connecter' })).toBeTruthy();
});

test('16 : un refus du serveur s’affiche, sans connecter, et on peut réessayer', async () => {
  jest.spyOn(auth(), 'signIn').mockResolvedValueOnce({ ok: false, message: 'Numéro ou mot de passe incorrect.' });
  await start('/connexion');
  await signInFlow();
  expect(screen).toHavePathname('/connexion');
  expect(sees('Numéro ou mot de passe incorrect.')).toBe(true);
  expect((await saved()).session ?? null).toBeNull();
  await signInFlow();
  expect(screen).toHavePathname('/profil');
});

test('16 : pendant l’attente, le bouton est bloqué ; quitter l’écran ne fait pas sauter ailleurs', async () => {
  let finish: (r: { ok: true }) => void = () => {};
  const signIn = jest.spyOn(auth(), 'signIn').mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  await start('/accueil');
  await act(async () => { router.push('/connexion'); });
  await signInFlow();
  expect(screen.getByRole('button', { name: 'Un instant…' })).toBeDisabled();
  expect(signIn).toHaveBeenCalledTimes(1);
  await press('Plus tard');
  expect(screen).toHavePathname('/accueil');
  await act(async () => finish({ ok: true }));
  expect(screen).toHavePathname('/accueil');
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

test('17 (mis de côté) : le code attend 6 chiffres et le compte à rebours fonctionne', async () => {
  jest.useFakeTimers();
  const onValidate = jest.fn();
  const onResend = jest.fn();
  await render(<CodeScreen phone={PHONE} onBack={() => {}} onValidate={onValidate} onResend={onResend} />);
  expect(sees('Renvoyer le code dans 1:00')).toBe(true);
  await type('Code à 6 chiffres', '12ab34');
  expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
  await type('Code à 6 chiffres', '123456');
  await press('Valider');
  expect(onValidate).toHaveBeenCalledWith('123456');
  for (let i = 0; i < 60; i++) await wait(1000);
  await press('Renvoyer le code');
  expect(onResend).toHaveBeenCalled();
  expect(sees('Renvoyer le code dans 1:00')).toBe(true);
});

test('13 → 14 : écrire un avis demande la connexion, puis le publie', async () => {
  await start('/spot/tantie-awa');
  await press('Écrire un avis');
  expect(screen).toHavePathname('/connexion');
  await signInFlow();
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
  expect(sees("Merci, c'est publié !")).toBe(true);
  await press('Retour au spot');
  expect(screen).toHavePathname('/spot/tantie-awa');
  expect(sees('Très bon porc')).toBe(true);
  expect(screen.getByRole('button', { name: 'Modifier mon avis' })).toBeTruthy();
  expect((await saved()).reviews[0]).toMatchObject({ stars: 4, criteria: { Goût: 5, Prix: 0 }, text: 'Très bon porc' });
  // Le retour suivant ne repasse pas par la connexion.
  await press('Retour');
  expect(screen).toHavePathname('/accueil');
});

test('13 : l’adresse directe de l’avis exige aussi un compte', async () => {
  await start('/spot/tantie-awa/avis');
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

test('18 : sans compte, ni avis ni déconnexion, mais la commune et l’aide', async () => {
  await start('/profil');
  for (const name of ['Se déconnecter', 'Supprimer mon compte', 'Mes avis']) expect(screen.queryByRole('button', { name })).toBeNull();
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
  await start('/profil', { session: PHONE });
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
  expect(screen).toHavePathname('/connexion');
  await press('Plus tard');
  expect(screen).toHavePathname('/profil');
  expect(screen.getByRole('button', { name: 'Se connecter' })).toBeTruthy();
});

test('18 : suppression du compte, avec confirmation', async () => {
  await start('/profil', { ...connected, reviews: [review], lists: [{ id: 'preferes', name: 'Mes préférés', spotIds: ['tantie-awa'] }] });
  expect(screen.getByRole('button', { name: '1 avis' })).toBeTruthy();
  await press('Supprimer mon compte');
  await press('Annuler');
  expect((await saved()).session).toBe(PHONE);
  await press('Supprimer mon compte');
  await press('Supprimer définitivement');
  expect(screen.getByRole('button', { name: 'Se connecter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '0 favoris' })).toBeTruthy();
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

test('25 : erreur : réessayer relance, signaler ne prétend rien envoyer', async () => {
  const retry = jest.fn();
  await render(<ErrorScreen code="E-123456" onRetry={retry} />);
  expect(sees('Code : E-123456')).toBe(true);
  await press('Signaler le problème');
  expect(sees(/rien n’est envoyé/)).toBe(true);
  await press('Réessayer');
  expect(retry).toHaveBeenCalledTimes(1);
});

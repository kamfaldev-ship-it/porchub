/** Alertes affichées par le téléphone lui-même (notifications locales : elles marchent dans Expo Go). */
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'porchub';

// Sans cela, une alerte qui arrive pendant qu'on utilise l'application ne s'affiche pas.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const granted = (p: Notifications.NotificationPermissionsStatus) => p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL;

export const alertsSupported = () => true;

export const alertsAllowed = async () => granted(await Notifications.getPermissionsAsync());

/** Sans choix de la personne, les alertes s'allument d'office quand le téléphone les autorise déjà (Android 12 et avant, autorisation déjà donnée). */
export const alertsOnByDefault = alertsAllowed;

export async function askAlerts() {
  // Android 13 n'affiche la demande d'autorisation qu'une fois un canal créé.
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Alertes', importance: AndroidImportance.HIGH });
  return (await alertsAllowed()) || granted(await Notifications.requestPermissionsAsync());
}

export async function showAlert(title: string, body: string, data: Record<string, string>) {
  await Notifications.scheduleNotificationAsync({ content: { title, body, data, sound: true }, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null });
}

/** Prévient quand une alerte est touchée, y compris celle qui a ouvert l'application. */
export function onAlertOpened(open: (data: unknown) => void) {
  const handle = (response: Notifications.NotificationResponse) => {
    open(response.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
  };
  const first = Notifications.getLastNotificationResponse();
  if (first) handle(first);
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}

/** Version navigateur : les notifications du navigateur, quand il les propose. */
const listeners = new Set<(data: unknown) => void>();

export const alertsSupported = () => typeof Notification !== 'undefined';

export const alertsAllowed = async () => alertsSupported() && Notification.permission === 'granted';

/** Sur le web (surtout l'administration), rien ne s'allume sans un geste de la personne. */
export const alertsOnByDefault = async () => false;

export async function askAlerts() {
  if (!alertsSupported()) return false;
  return Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted';
}

export async function showAlert(title: string, body: string, data: Record<string, string>) {
  const shown = new Notification(title, { body });
  shown.onclick = () => listeners.forEach((open) => open(data));
}

export function onAlertOpened(open: (data: unknown) => void) {
  listeners.add(open);
  return () => {
    listeners.delete(open);
  };
}

/** Version navigateur : pas de notifications push d'appareil (les alertes passent par le navigateur, voir alerts.web.ts). */
export async function registerPush(_options: { commune?: string; favs?: boolean } = {}): Promise<boolean> {
  return false;
}

export async function unregisterPush(): Promise<void> {}

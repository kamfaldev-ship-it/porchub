/** La vidéo en cours de préparation passe d'un écran à l'autre ; elle n'est pas gardée après fermeture. */
import type { LocalVideo } from './videos';

let current: LocalVideo | null = null;
export const setPendingVideo = (video: LocalVideo | null) => { current = video; };
export const pendingVideo = () => current;

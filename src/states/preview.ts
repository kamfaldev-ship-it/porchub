/** Aperçu des écrans d'état : en développement, ou dans la version construite pour le robot. */
export const PREVIEW = __DEV__ || process.env.EXPO_PUBLIC_APERCU === '1';

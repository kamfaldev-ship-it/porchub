// Déclare pour TypeScript les vérifications de navigation fournies par expo-router/testing-library.
declare namespace jest {
  interface Matchers<R> {
    toHavePathname(pathname: string): R;
  }
}

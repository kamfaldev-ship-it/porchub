import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthSync } from '@/auth';
import { LoginGate } from '@/auth/LoginGate';
import { AccountSync } from '@/state/AccountSync';
import { AlertsProvider } from '@/state/alerts';
import { MeProvider } from '@/state/me';
import { PreferencesProvider } from '@/state/preferences';
import { SearchProvider } from '@/state/search';
import { SpotsProvider } from '@/state/spots';
import { TeamNotices } from '@/state/TeamNotices';
import { VendorProvider } from '@/state/vendor';
import { errorCode, ErrorScreen } from '@/states/ErrorScreen';
import { OfflineGate } from '@/states/Offline';
import { LaunchSplash } from '@/ui/LaunchSplash';
import { useReducedMotion } from '@/ui/motion';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** 25 · Affiché à la place de l'application si un écran plante. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  return (
    <SafeAreaProvider>
      <ErrorScreen code={errorCode(error.message)} onRetry={retry} />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const still = useReducedMotion();
  const [loaded, error] = useFonts({ Fredoka_500Medium, Fredoka_600SemiBold, Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <PreferencesProvider>
      <MeProvider>
        <AuthSync />
        <AccountSync />
        <VendorProvider>
          <SpotsProvider>
            <AlertsProvider>
              <SearchProvider>
                <StatusBar style="auto" />
                <Stack screenOptions={{ headerShown: false, animation: still ? 'fade' : 'ios_from_right', animationDuration: 320 }}>
                  {/* Onglets principaux : fondu (pas de sens « avant / arrière » entre eux). */}
                  {['index', 'accueil', 'liste', 'favoris', 'profil'].map((name) => (
                    <Stack.Screen key={name} name={name} options={{ animation: 'fade', animationDuration: 220 }} />
                  ))}
                  {/* Filtres : panneau qui monte du bas, comme une feuille. */}
                  <Stack.Screen name="filtres" options={{ animation: 'slide_from_bottom' }} />
                </Stack>
                <LoginGate />
                <TeamNotices />
                <OfflineGate />
                <LaunchSplash />
              </SearchProvider>
            </AlertsProvider>
          </SpotsProvider>
        </VendorProvider>
      </MeProvider>
    </PreferencesProvider>
  );
}

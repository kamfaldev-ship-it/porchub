import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthSync } from '@/auth';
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
                <Stack screenOptions={{ headerShown: false }} />
                <TeamNotices />
                <OfflineGate />
              </SearchProvider>
            </AlertsProvider>
          </SpotsProvider>
        </VendorProvider>
      </MeProvider>
    </PreferencesProvider>
  );
}

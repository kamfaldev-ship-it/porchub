/** Les écrans vidéo demandent un compte. Le serveur vérifie qu'il a un spot. */
import { Redirect } from 'expo-router';
import { ReactNode } from 'react';
import { View } from 'react-native';
import { useMe } from '@/state/me';
import { colors } from './theme';

export function VideoGate({ children }: { children: ReactNode }) {
  const { me, ready } = useMe();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.creme }} />;
  if (!me.session) return <Redirect href={{ pathname: '/vendeur/compte', params: { mode: 'connexion' } }} />;
  return <>{children}</>;
}

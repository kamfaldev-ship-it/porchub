import { Stack } from 'expo-router';
import { SpaceProvider } from '@/state/space';

export default function GestionLayout() {
  return (
    <SpaceProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SpaceProvider>
  );
}

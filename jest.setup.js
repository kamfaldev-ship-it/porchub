/* Remplacements communs : modules natifs indisponibles pendant les tests. */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
global.mockAnimate = jest.fn();
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { Pressable, View } = require('react-native');
  const MapView = React.forwardRef(({ children }, ref) => {
    React.useImperativeHandle(ref, () => ({ animateToRegion: global.mockAnimate }));
    return React.createElement(View, null, children);
  });
  const Marker = ({ children, onPress, accessibilityLabel }) =>
    React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel, onPress }, children);
  return { __esModule: true, default: MapView, Marker };
});

// Réseau simulé : `global.mockNetwork.set(false)` coupe la connexion.
global.mockNetwork = {
  state: { isConnected: true, isInternetReachable: true },
  listeners: new Set(),
  set(online) {
    this.state = { isConnected: online, isInternetReachable: online };
    this.listeners.forEach((l) => l(this.state));
  },
};
jest.mock('expo-network', () => ({
  getNetworkStateAsync: () => Promise.resolve(global.mockNetwork.state),
  addNetworkStateListener: (listener) => {
    global.mockNetwork.listeners.add(listener);
    return { remove: () => global.mockNetwork.listeners.delete(listener) };
  },
}));

// Les tests ne doivent jamais toucher le vrai projet Supabase, même si .env.local existe.
jest.mock('@/lib/config', () => ({ ...jest.requireActual('@/lib/config'), readConfig: () => null }));

// Caméra, lecteur et choix de vidéo : modules natifs remplacés ; chaque test règle leurs réponses.
global.mockVideo = { camera: { granted: true, canAskAgain: true }, record: () => Promise.resolve({ uri: 'file:///film.mp4' }), stop: jest.fn(), pick: () => Promise.resolve({ canceled: true, assets: null }), players: [] };
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  const CameraView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ recordAsync: (o) => global.mockVideo.record(o), stopRecording: () => global.mockVideo.stop() }));
    React.useEffect(() => props.onCameraReady?.(), []);
    return React.createElement(View, { testID: 'camera' });
  });
  const hook = () => [global.mockVideo.camera, () => Promise.resolve(global.mockVideo.camera)];
  return { CameraView, useCameraPermissions: hook, useMicrophonePermissions: hook };
});
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: (o) => global.mockVideo.pick(o), VideoExportPreset: { MediumQuality: 2 } }));
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: () => React.createElement(View),
    useVideoPlayer: (source, setup) => React.useState(() => {
      const player = { source, playing: false, play() { this.playing = true; }, addListener: () => ({ remove() {} }) };
      setup?.(player);
      global.mockVideo.players.push(player);
      return player;
    })[0],
  };
});

// Notifications du téléphone : `global.mockAlerts` garde ce qui a été affiché.
global.mockAlerts = { permission: { granted: false }, answer: { granted: true }, shown: [], channels: [], listeners: new Set(), last: null };
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  setNotificationHandler: (h) => { global.mockAlerts.handler = h; },
  getPermissionsAsync: async () => global.mockAlerts.permission,
  requestPermissionsAsync: async () => (global.mockAlerts.permission = global.mockAlerts.answer),
  setNotificationChannelAsync: async (id) => { global.mockAlerts.channels.push(id); },
  scheduleNotificationAsync: async ({ content }) => { global.mockAlerts.shown.push(content); },
  getLastNotificationResponse: () => global.mockAlerts.last,
  clearLastNotificationResponse: () => { global.mockAlerts.last = null; },
  addNotificationResponseReceivedListener: (listener) => {
    global.mockAlerts.listeners.add(listener);
    return { remove: () => global.mockAlerts.listeners.delete(listener) };
  },
}));

// expo-crypto (secret du téléphone des clients) : octets prévisibles pendant les tests.
jest.mock('expo-crypto', () => ({ getRandomBytes: (n) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256) }));

// Compte obligatoire depuis le 5 décembre 2026 : par défaut, chaque test commence connecté (client « Aya »).
// Un test qui veut partir sans compte appelle `global.mockGuest()` après avoir vidé le stockage.
global.MOCK_ACCOUNT = '0700000001';
const mockStorage = require('@react-native-async-storage/async-storage');
const mockClear = mockStorage.clear.bind(mockStorage);
global.mockGuest = () => mockStorage.removeItem('porchub.moi.v1');
mockStorage.clear = async (...args) => {
  await mockClear(...args);
  await mockStorage.setItem('porchub.moi.v1', JSON.stringify({ session: global.MOCK_ACCOUNT, names: { [global.MOCK_ACCOUNT]: 'Aya' } }));
};
mockStorage.setItem('porchub.moi.v1', JSON.stringify({ session: global.MOCK_ACCOUNT, names: { [global.MOCK_ACCOUNT]: 'Aya' } }));

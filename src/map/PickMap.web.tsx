/** Version web, réservée aux tests automatiques : toucher le fond amène ce point au centre. */
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { PickMapProps } from './PickMap';

export function PickMap({ camera, onMove }: PickMapProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <Pressable
      testID="carte-placement"
      accessibilityLabel="Carte"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onPress={(e) => {
        const { locationX, locationY } = e.nativeEvent as unknown as { locationX: number; locationY: number };
        if (!size.width) return;
        onMove({
          latitude: camera.latitude - (locationY / size.height - 0.5) * camera.latitudeDelta,
          longitude: camera.longitude + (locationX / size.width - 0.5) * camera.longitudeDelta,
        });
      }}>
      <Svg width="100%" height="100%" viewBox="0 0 390 420" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
        <Rect width="390" height="420" fill="#F3EAD8" />
        <Path d="M0 290C60 260 110 290 170 275S300 260 390 282v40C330 330 300 300 230 312S60 330 0 345Z" fill="#CFE6EE" />
        <Path d="M-10 120C80 140 160 110 260 140s100 30 140 20M180-10c-10 110 20 210 10 440M80 0c40 100 10 210 40 420M300 0c-10 100 20 180 0 420" stroke="#fff" strokeWidth="6" fill="none" />
      </Svg>
    </Pressable>
  );
}

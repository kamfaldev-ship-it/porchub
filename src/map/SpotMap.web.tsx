/**
 * Version web, réservée aux tests automatiques : fond dessiné, mêmes marqueurs et mêmes réactions.
 * Elle ne se déplace pas au doigt.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { ClusterBubble, SpotMarker } from '@/ui/Marker';
import { markerLabel, SpotMapProps } from './types';

export function SpotMap({ camera, items, isOpen, onRegionChange, onSpotPress, onClusterPress }: SpotMapProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => onRegionChange(camera), [camera, onRegionChange]);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <Rect width="390" height="844" fill="#F3EAD8" />
        <Path d="M0 470 C60 440 110 470 170 455 C230 440 250 420 300 440 C340 455 370 470 390 462 L390 520 C350 530 320 500 280 505 C230 512 200 540 150 530 C90 520 40 515 0 530Z" fill="#CFE6EE" />
        <Path d="M0 700 C80 690 140 720 220 712 C300 704 350 690 390 700 L390 844 L0 844Z" fill="#B9DCE8" />
        <Path d="M-10 250 C80 270 160 240 260 270 S360 300 400 290M180 90 C170 200 200 300 190 440M80 120 C120 220 90 330 120 440M300 100 C290 200 320 280 300 440" stroke="#fff" strokeWidth="6" fill="none" />
      </Svg>
      {items.map((item) => {
        const x = size.width * (0.5 + (item.longitude - camera.longitude) / camera.longitudeDelta);
        const y = size.height * (0.5 - (item.latitude - camera.latitude) / camera.latitudeDelta);
        if (x < 24 || x > size.width - 24 || y < 24 || y > size.height - 24) return null;
        const open = item.kind === 'spot' && isOpen(item.spot);
        return (
          <Pressable
            key={item.id}
            testID="marqueur"
            accessibilityRole="button"
            accessibilityLabel={markerLabel(item, open)}
            onPress={() => (item.kind === 'spot' ? onSpotPress(item.spot) : onClusterPress(item))}
            style={{ position: 'absolute', left: x - 25, top: y - 25, width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}>
            {item.kind === 'spot' ? <SpotMarker type={item.spot.type} closed={!open} star={item.spot.topRated} /> : <ClusterBubble count={item.count} />}
          </Pressable>
        );
      })}
    </View>
  );
}

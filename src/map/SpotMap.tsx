/** Carte réelle iOS / Android. La version web (tests) est dans SpotMap.web.tsx. */
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { ClusterBubble, SpotMarker } from '@/ui/Marker';
import { mapStyle } from './mapStyle';
import { markerLabel, SpotMapProps } from './types';

function Pin({ coordinate, label, version, onPress, children }: { coordinate: { latitude: number; longitude: number }; label: string; version: string; onPress: () => void; children: React.ReactNode }) {
  // Android fige le dessin du marqueur : on le suit brièvement à chaque changement, puis on arrête (fluidité).
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSettled(version), 600);
    return () => clearTimeout(t);
  }, [version]);
  return (
    <Marker coordinate={coordinate} onPress={onPress} accessibilityLabel={label} tracksViewChanges={settled !== version} anchor={{ x: 0.5, y: 0.5 }}>
      <View style={styles.pin}>{children}</View>
    </Marker>
  );
}

export function SpotMap({ camera, items, isOpen, onRegionChange, onSpotPress, onClusterPress }: SpotMapProps) {
  const ref = useRef<MapView>(null);
  const [initial] = useState(camera);

  useEffect(() => {
    ref.current?.animateToRegion(camera, 350);
  }, [camera]);

  return (
    <MapView
      ref={ref}
      style={StyleSheet.absoluteFill}
      initialRegion={initial}
      onRegionChangeComplete={onRegionChange}
      mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
      customMapStyle={mapStyle}
      showsUserLocation
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}>
      {items.map((item) => {
        const open = item.kind === 'spot' && isOpen(item.spot);
        return (
          <Pin
            key={item.id}
            coordinate={{ latitude: item.latitude, longitude: item.longitude }}
            label={markerLabel(item, open)}
            version={`${item.id}-${open}`}
            onPress={() => (item.kind === 'spot' ? onSpotPress(item.spot) : onClusterPress(item))}>
            {item.kind === 'spot' ? <SpotMarker type={item.spot.type} closed={!open} star={item.spot.topRated} /> : <ClusterBubble count={item.count} />}
          </Pin>
        );
      })}
    </MapView>
  );
}

const styles = StyleSheet.create({ pin: { padding: 6 } });

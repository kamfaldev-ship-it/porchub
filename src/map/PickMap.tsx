/** Carte de placement iOS / Android : le repère reste au centre, c'est la carte qui bouge. */
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import MapView from 'react-native-maps';
import type { LatLng, Region } from '@/data/logic';
import { mapStyle } from './mapStyle';

export type PickMapProps = {
  /** Vue demandée : la carte s'y déplace à chaque nouvel objet. */
  camera: Region;
  onMove: (center: LatLng) => void;
};

export function PickMap({ camera, onMove }: PickMapProps) {
  const ref = useRef<MapView>(null);
  const [initial] = useState(camera);

  useEffect(() => {
    ref.current?.animateToRegion(camera, 350);
  }, [camera]);

  return (
    <MapView
      ref={ref}
      testID="carte-placement"
      style={StyleSheet.absoluteFill}
      initialRegion={initial}
      onRegionChangeComplete={(r) => onMove({ latitude: r.latitude, longitude: r.longitude })}
      mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
      customMapStyle={mapStyle}
      showsUserLocation
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
    />
  );
}

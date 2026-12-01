import type { MapItem, Region } from '@/data/logic';
import type { Spot } from '@/data/spots';

export type SpotMapProps = {
  /** Vue demandée : la carte s'y déplace à chaque nouvel objet. */
  camera: Region;
  items: MapItem[];
  isOpen: (spot: Spot) => boolean;
  onRegionChange: (region: Region) => void;
  onSpotPress: (spot: Spot) => void;
  onClusterPress: (item: MapItem) => void;
};

export const markerLabel = (item: MapItem, open: boolean) =>
  item.kind === 'cluster' ? `${item.count} spots regroupés, zoomer` : `${item.spot.name}, ${open ? 'ouvert' : 'fermé'}`;

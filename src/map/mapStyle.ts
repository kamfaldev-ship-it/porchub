/** Habillage Google Maps (Android) aux couleurs de la maquette. Apple Plans ne le permet pas. */
const paint = (featureType: string, color: string, elementType = 'geometry') => ({ featureType, elementType, stylers: [{ color }] });
export const mapStyle = [
  paint('landscape', '#F3EAD8'),
  paint('water', '#B9DCE8'),
  paint('road', '#FFFFFF'),
  paint('poi.park', '#E6E8CF'),
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

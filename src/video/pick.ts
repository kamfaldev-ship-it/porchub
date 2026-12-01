import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { MAX_SECONDS, mimeOf, LocalVideo } from '@/data/videos';

/**
 * Choisit une vidéo du téléphone. Sur iPhone, le système propose de la raccourcir et la compresse ;
 * Android l'envoie telle quelle. `null` : choix annulé.
 */
export async function pickVideo(): Promise<LocalVideo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsEditing: true,
    videoMaxDuration: MAX_SECONDS,
    videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality,
  });
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    mime: mimeOf(asset.fileName ?? asset.uri, asset.mimeType),
    // Durée absente ou illisible : le lecteur la donnera à l'écran suivant.
    seconds: asset.duration && Number.isFinite(asset.duration) ? Math.round(Platform.OS === 'web' ? asset.duration : asset.duration / 1000) : null,
    size: asset.fileSize ?? null,
    source: 'import',
  };
}

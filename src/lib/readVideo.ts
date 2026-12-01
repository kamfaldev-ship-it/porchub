import { File } from 'expo-file-system';

export const readVideo = async (uri: string): Promise<ArrayBuffer> => new File(uri).arrayBuffer();

export const readVideo = async (uri: string): Promise<ArrayBuffer> => (await fetch(uri)).arrayBuffer();

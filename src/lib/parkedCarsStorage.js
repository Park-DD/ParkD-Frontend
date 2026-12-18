import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { createLocationCache } from './locationCache.mjs';

export const locationCache = createLocationCache({
  get: key => SecureStore.getItemAsync(key),
  set: (key,value) => SecureStore.setItemAsync(key,value,{
    keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  }),
  remove: key => SecureStore.deleteItemAsync(key),
  async cleanup() {
    await SecureStore.deleteItemAsync('parkd.mapViewport.v1');
    for (const file of Paths.document.list()) {
      if (file instanceof File && file.name.startsWith('parkd-parked-cars-v1-')) file.delete();
    }
  },
});

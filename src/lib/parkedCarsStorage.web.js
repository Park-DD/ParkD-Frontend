import { createLocationCache } from './locationCache.mjs';

const storage = () => process.env.EXPO_PUBLIC_PERSIST_LOCATION === '1'
  ? window.localStorage : window.sessionStorage;

export const locationCache = createLocationCache({
  get: key => storage().getItem(key),
  set: (key,value) => storage().setItem(key,value),
  remove: key => storage().removeItem(key),
  cleanup() {
    for (const area of [window.localStorage,window.sessionStorage]) {
      for (const key of Object.keys(area)) {
        if (key === 'parkd.mapViewport.v1' || key.startsWith('parkd-parked-cars-v1-') ||
            (area !== storage() && key.startsWith('parkd.v2.'))) area.removeItem(key);
      }
    }
  },
});
